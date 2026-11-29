use crate::config::{detect_local_lan_ips, LocalConfig, PrinterConfig, TerminalMode};
use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::lan::client::RemoteHttpClient;
use crate::lan::{pair_certificate, server::spawn_lan_server, tls::LanTlsIdentity};
use crate::models::{
    ApproveStockAdjustmentRequest, AuditLog, AuthSession, BackupPreview, CashMovement,
    CashMovementRequest, CashierShift, CloseShiftRequest, CommitOpnameSessionRequest,
    CreateHeldBillRequest, CreateOpnameSessionRequest, CreateSaleRequest,
    CreateStockAdjustmentRequest, CsvImportResult, FinancialReport, HealthCheckResponse, HeldBill,
    ImportProductsResult, LoginRequest, OpenShiftRequest, OpnameSessionDetail, Product,
    ProductFilter, ProductImportRow, ProductPriceTier, ProfitReport, RecalledHeldBill, ReceiptData,
    RecordOpnameScanRequest, RejectStockAdjustmentRequest, SaleWithItems, SalesReport,
    SalesReportFilter, SetPriceTiersRequest, SetupClientRequest, SetupServerRequest,
    ShiftReportData, StockAdjustment, StockAdjustmentRequest, StockAdjustmentResult,
    StockOpnameItem, StockOpnameSession, StockReport, StoreSettings, TerminalStatus,
    UpdateOpnameItemQtyRequest, UpdateStoreSettingsRequest, UpsertProductRequest,
    UpsertUserRequest, User, VoidSaleRequest,
};
use crate::services::auth_service::{now_unix_ts, SESSION_TTL_SECONDS};
use crate::services::core_service::CoreService;
use crate::services::permissions::{Permission, require_permission};
use serde::{Deserialize, Serialize};
use std::fs;
use std::net::{Ipv4Addr, SocketAddr};
use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};
use tokio::sync::Mutex as AsyncMutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PersistedLocalSession {
    session: AuthSession,
    expires_at: i64,
}

pub struct BackendDispatcher {
    app_data_dir: PathBuf,
    config: RwLock<LocalConfig>,
    core: Arc<CoreService>,
    active_session: RwLock<Option<PersistedLocalSession>>,
    lan_server_handle: AsyncMutex<Option<tokio::task::JoinHandle<()>>>,
    lan_bind_error: RwLock<Option<String>>,
    remote_client_cache: RwLock<Option<(LocalConfig, RemoteHttpClient)>>,
}

impl BackendDispatcher {
    pub fn new(app_data_dir: PathBuf) -> AppResult<Self> {
        let config = LocalConfig::load_or_default(&app_data_dir)?;
        let db_path = app_data_dir.join("muditamart.db");
        let db = Arc::new(Database::open_file(&db_path)?);
        let core = Arc::new(CoreService::new(db));
        let initial_session = Self::load_persisted_session(&app_data_dir);

        Ok(Self {
            app_data_dir,
            config: RwLock::new(config),
            core,
            active_session: RwLock::new(initial_session),
            lan_server_handle: AsyncMutex::new(None),
            lan_bind_error: RwLock::new(None),
            remote_client_cache: RwLock::new(None),
        })
    }

    fn session_file_path(app_data_dir: &Path) -> PathBuf {
        app_data_dir.join("local_session.json")
    }

    fn load_persisted_session(app_data_dir: &Path) -> Option<PersistedLocalSession> {
        let path = Self::session_file_path(app_data_dir);
        let raw = fs::read_to_string(&path).ok()?;
        let persisted: PersistedLocalSession = serde_json::from_str(&raw).ok()?;
        if persisted.expires_at > now_unix_ts() {
            Some(persisted)
        } else {
            let _ = fs::remove_file(&path);
            None
        }
    }

    fn persist_local_session(&self, session: AuthSession, expires_at: i64) {
        let entry = PersistedLocalSession {
            session,
            expires_at,
        };
        if let Ok(mut guard) = self.active_session.write() {
            *guard = Some(entry.clone());
        }
        let _ = fs::create_dir_all(&self.app_data_dir);
        if let Ok(serialized) = serde_json::to_string_pretty(&entry) {
            let _ = fs::write(Self::session_file_path(&self.app_data_dir), serialized);
        }
    }

    fn clear_local_session(&self) {
        if let Ok(mut guard) = self.active_session.write() {
            *guard = None;
        }
        let _ = fs::remove_file(Self::session_file_path(&self.app_data_dir));
    }

    pub fn app_data_dir(&self) -> &Path {
        &self.app_data_dir
    }

    pub fn get_config(&self) -> LocalConfig {
        self.config
            .read()
            .map(|c| c.clone())
            .unwrap_or_default()
    }

    pub fn is_server_mode(&self) -> bool {
        self.get_config().terminal_mode == TerminalMode::SERVER
    }

    fn save_config(&self, new_cfg: LocalConfig) -> AppResult<LocalConfig> {
        new_cfg.save(&self.app_data_dir)?;
        if let Ok(mut guard) = self.config.write() {
            *guard = new_cfg.clone();
        }
        if let Ok(mut cache) = self.remote_client_cache.write() {
            *cache = None;
        }
        Ok(new_cfg)
    }

    pub async fn ensure_lan_server_running(&self) -> AppResult<()> {
        let cfg = self.get_config();
        if cfg.terminal_mode != TerminalMode::SERVER {
            return Ok(());
        }
        let mut guard = self.lan_server_handle.lock().await;
        if let Some(handle) = guard.as_ref() {
            if !handle.is_finished() {
                return Ok(());
            }
        }

        let bind_addr = format!("0.0.0.0:{}", cfg.server_bind_port);
        let server = async {
            let identity = LanTlsIdentity::load_or_create(&self.app_data_dir)?;
            spawn_lan_server(
                self.core.clone(),
                cfg.terminal_name.clone(),
                &bind_addr,
                &identity,
            )
            .await
        };
        match server.await {
            Ok((_addr, handle)) => {
                *guard = Some(handle);
                if let Ok(mut err_guard) = self.lan_bind_error.write() {
                    *err_guard = None;
                }
                Ok(())
            }
            Err(e) => {
                // Jangan menggagalkan startup aplikasi jika port sudah dipakai oleh instance lain,
                // namun simpan status error agar indikator LAN di Server melaporkan kondisi sebenarnya.
                let err_msg = e.to_string();
                eprintln!("Peringatan bind server LAN ({bind_addr}): {err_msg}");
                if let Ok(mut err_guard) = self.lan_bind_error.write() {
                    *err_guard = Some(err_msg);
                }
                Ok(())
            }
        }
    }

    fn remote_client(&self, cfg: &LocalConfig) -> AppResult<RemoteHttpClient> {
        if let Ok(guard) = self.remote_client_cache.read() {
            if let Some((cached_cfg, client)) = guard.as_ref() {
                if cached_cfg.client_target_ip == cfg.client_target_ip
                    && cached_cfg.client_target_port == cfg.client_target_port
                    && cached_cfg.pairing_code == cfg.pairing_code
                    && cached_cfg.lan_certificate == cfg.lan_certificate
                    && cached_cfg.terminal_name == cfg.terminal_name
                {
                    return Ok(client.clone());
                }
            }
        }

        let new_client = RemoteHttpClient::new(
            &cfg.client_target_ip,
            cfg.client_target_port,
            &cfg.pairing_code,
            &cfg.terminal_name,
            &cfg.lan_certificate,
        )?;

        if let Ok(mut guard) = self.remote_client_cache.write() {
            *guard = Some((cfg.clone(), new_client.clone()));
        }

        Ok(new_client)
    }

    fn read_local_session(&self) -> AppResult<AuthSession> {
        let entry = {
            let guard = self
                .active_session
                .read()
                .map_err(|_| AppError::Database("Gagal membaca sesi aktif.".to_string()))?;
            guard.clone()
        };

        let Some(persisted) = entry else {
            return Err(AppError::Unauthorized(
                "Silakan login terlebih dahulu.".to_string(),
            ));
        };

        let now_ts = now_unix_ts();
        if persisted.expires_at <= now_ts {
            self.clear_local_session();
            return Err(AppError::Unauthorized(
                "Sesi tidak valid atau telah berakhir. Silakan login kembali.".to_string(),
            ));
        }

        let new_expires_at = now_ts + SESSION_TTL_SECONDS;
        let mut session = persisted.session;

        // Di Server Terminal, validasi sekaligus perpanjang sesi di tabel SQLite user_sessions
        if self.is_server_mode() {
            match self.core.validate_session(&session.session_token) {
                Ok(fresh_user) => {
                    session.user = fresh_user;
                }
                Err(e) => {
                    self.clear_local_session();
                    return Err(e);
                }
            }
        }

        // Perpanjang masa berlaku sesi lokal otomatis selama aktif (Sliding Window 1 Jam)
        if new_expires_at - persisted.expires_at >= 15 {
            self.persist_local_session(session.clone(), new_expires_at);
        } else if let Ok(mut guard) = self.active_session.write() {
            *guard = Some(PersistedLocalSession {
                session: session.clone(),
                expires_at: new_expires_at,
            });
        }

        Ok(session)
    }

    fn require_local_session(
        &self,
    ) -> AppResult<(tokio::sync::RwLockReadGuard<'_, ()>, AuthSession)> {
        let operation = self.core.begin_operation()?;
        Ok((operation, self.read_local_session()?))
    }

    pub fn get_active_session(&self) -> Option<AuthSession> {
        self.require_local_session()
            .ok()
            .map(|(_, session)| session)
    }

    pub async fn resolve_active_session(&self) -> Option<AuthSession> {
        let (_operation, sess) = self.require_local_session().ok()?;
        let cfg = self.get_config();
        if cfg.terminal_mode == TerminalMode::CLIENT {
            let client = self.remote_client(&cfg).ok()?;
            match client.get_me(&sess.session_token).await {
                Ok(fresh_user) => {
                    let updated = AuthSession {
                        session_token: sess.session_token,
                        user: fresh_user,
                    };
                    self.persist_local_session(updated.clone(), now_unix_ts() + SESSION_TTL_SECONDS);
                    return Some(updated);
                }
                Err(AppError::Unauthorized(_)) | Err(AppError::Forbidden(_)) => {
                    self.clear_local_session();
                    return None;
                }
                Err(_) => {
                    // Jika gagal karena jaringan LAN sedang terputus sementara, pertahankan sesi lokal
                    // selama belum melewati masa berlaku 1 jam agar kasir tidak dipaksa login ulang.
                    return Some(sess);
                }
            }
        }
        Some(sess)
    }

    // ========================================================================
    // 1. Setup Terminal, Status Koneksi LAN, & Pengaturan Printer Lokal
    // ========================================================================

    pub async fn get_terminal_status(&self) -> AppResult<TerminalStatus> {
        let mut cfg = self.get_config();
        // Jika local_config mengklaim SERVER tapi database belum diinisialisasi, kembalikan ke UNCONFIGURED
        if cfg.terminal_mode == TerminalMode::SERVER && !self.core.is_initialized()? {
            cfg.terminal_mode = TerminalMode::UNCONFIGURED;
        }

        let local_lan_ips = detect_local_lan_ips();

        match cfg.terminal_mode {
            TerminalMode::UNCONFIGURED => Ok(TerminalStatus {
                restore_generation: None,
                config: cfg,
                local_lan_ips,
                lan_connected: false,
                store_name: None,
                server_error: None,
            }),
            TerminalMode::SERVER => {
                let _ = self.ensure_lan_server_running().await;
                let bind_err = self
                    .lan_bind_error
                    .read()
                    .ok()
                    .and_then(|g| g.clone());
                match self.core.get_store_settings() {
                    Ok(settings) => {
                        if cfg.pairing_code != settings.pairing_code {
                            cfg.pairing_code = settings.pairing_code.clone();
                            let _ = self.save_config(cfg.clone());
                        }
                        Ok(TerminalStatus {
                            restore_generation: Some(self.core.checkout_generation()?),
                            config: cfg,
                            local_lan_ips,
                            lan_connected: bind_err.is_none(),
                            store_name: Some(settings.store_name),
                            server_error: bind_err,
                        })
                    }
                    Err(e) => Ok(TerminalStatus {
                        restore_generation: None,
                        config: cfg,
                        local_lan_ips,
                        lan_connected: false,
                        store_name: None,
                        server_error: Some(e.to_string()),
                    }),
                }
            }
            TerminalMode::CLIENT => {
                let health = match self.remote_client(&cfg) {
                    Ok(client) => client.health_check().await,
                    Err(err) => Err(err),
                };
                match health {
                    Ok(health) => Ok(TerminalStatus {
                        restore_generation: health.restore_generation,
                        config: cfg,
                        local_lan_ips,
                        lan_connected: true,
                        store_name: Some(health.store_name),
                        server_error: None,
                    }),
                    Err(e) => Ok(TerminalStatus {
                        restore_generation: None,
                        config: cfg,
                        local_lan_ips,
                        lan_connected: false,
                        store_name: None,
                        server_error: Some(e.to_string()),
                    }),
                }
            }
        }
    }

    pub async fn test_client_connection(
        &self,
        req: &SetupClientRequest,
    ) -> AppResult<HealthCheckResponse> {
        self.pair_and_check_client(req).await.map(|(health, _)| health)
    }

    async fn pair_and_check_client(
        &self,
        req: &SetupClientRequest,
    ) -> AppResult<(HealthCheckResponse, String)> {
        let (clean_ip, clean_port) =
            crate::lan::client::sanitize_server_ip_and_port(&req.server_ip, req.server_port);
        let ip: Ipv4Addr = clean_ip.parse()
            .map_err(|_| AppError::Validation("Masukkan alamat IPv4 Server Terminal.".into()))?;
        if clean_port == 0 {
            return Err(AppError::Validation("Port Server harus antara 1 dan 65535.".into()));
        }
        let code = req.pairing_code.trim();
        if code.len() != 6 || !code.bytes().all(|byte| byte.is_ascii_alphanumeric()) {
            return Err(AppError::Validation(
                "Pairing Code harus berisi 6 karakter huruf atau angka.".into(),
            ));
        }
        let certificate = pair_certificate(SocketAddr::from((ip, clean_port)), code).await?;
        let client = RemoteHttpClient::new(
            &clean_ip,
            clean_port,
            &code.to_ascii_uppercase(),
            &req.terminal_name,
            &certificate,
        )?;
        Ok((client.health_check().await?, certificate))
    }

    pub async fn setup_server_terminal(
        &self,
        req: &SetupServerRequest,
    ) -> AppResult<TerminalStatus> {
        let settings = self.core.setup_server(req)?;
        let mut cfg = self.get_config();
        cfg.terminal_mode = TerminalMode::SERVER;
        cfg.terminal_name = if req.terminal_name.trim().is_empty() {
            "Kasir Utama (Server)".to_string()
        } else {
            req.terminal_name.trim().to_string()
        };
        cfg.pairing_code = settings.pairing_code;
        self.save_config(cfg)?;
        self.ensure_lan_server_running().await?;
        self.get_terminal_status().await
    }

    pub async fn setup_client_terminal(
        &self,
        req: &SetupClientRequest,
    ) -> AppResult<TerminalStatus> {
        let (clean_ip, clean_port) =
            crate::lan::client::sanitize_server_ip_and_port(&req.server_ip, req.server_port);
        let terminal_name = if req.terminal_name.trim().is_empty() {
            "Kasir Client".to_string()
        } else {
            req.terminal_name.trim().to_string()
        };
        let sanitized_req = SetupClientRequest {
            server_ip: clean_ip.clone(),
            server_port: clean_port,
            pairing_code: req.pairing_code.trim().to_uppercase(),
            terminal_name: terminal_name.clone(),
        };
        let (_, certificate) = self.pair_and_check_client(&sanitized_req).await?;

        let mut cfg = self.get_config();
        cfg.terminal_mode = TerminalMode::CLIENT;
        cfg.terminal_name = terminal_name;
        cfg.client_target_ip = clean_ip;
        cfg.client_target_port = clean_port;
        cfg.pairing_code = sanitized_req.pairing_code;
        cfg.lan_certificate = certificate;
        self.save_config(cfg)?;
        self.clear_local_session();
        self.get_terminal_status().await
    }

    pub fn update_printer_config(&self, printer: PrinterConfig) -> AppResult<LocalConfig> {
        let mut cfg = self.get_config();
        cfg.printer = printer;
        self.save_config(cfg)
    }

    // ========================================================================
    // 2. Operasi Domain Terdistribusi (Server Lokal vs Client LAN HTTP)
    // ========================================================================

    pub async fn login(&self, req: &LoginRequest) -> AppResult<AuthSession> {
        let _operation = self.core.begin_operation()?;
        let cfg = self.get_config();
        let session = match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.login(req)?,
            TerminalMode::CLIENT => self.remote_client(&cfg)?.login(req).await?,
            TerminalMode::UNCONFIGURED => return Err(AppError::Validation(
                "Terminal belum dikonfigurasi. Silakan selesaikan Setup Wizard terlebih dahulu."
                    .to_string(),
            )),
        };

        self.persist_local_session(session.clone(), now_unix_ts() + SESSION_TTL_SECONDS);
        Ok(session)
    }

    pub async fn logout(&self, force: bool) -> AppResult<()> {
        let _operation = self.core.begin_operation()?;
        let current = self
            .active_session
            .read()
            .ok()
            .and_then(|g| g.as_ref().map(|p| p.session.clone()));

        if force {
            self.clear_local_session();
            if let Some(sess) = current {
                let cfg = self.get_config();
                match cfg.terminal_mode {
                    TerminalMode::SERVER => {
                        let _ = self
                            .core
                            .logout(&sess.session_token, Some(&cfg.terminal_name), true);
                    }
                    TerminalMode::CLIENT => {
                        if let Ok(client) = self.remote_client(&cfg) {
                            let _ = client.logout(&sess.session_token, true).await;
                        }
                    }
                    TerminalMode::UNCONFIGURED => {}
                }
            }
            return Ok(());
        }

        if let Some(sess) = current {
            let cfg = self.get_config();
            match cfg.terminal_mode {
                TerminalMode::SERVER => {
                    self.core
                        .logout(&sess.session_token, Some(&cfg.terminal_name), false)?;
                }
                TerminalMode::CLIENT => {
                    if let Ok(client) = self.remote_client(&cfg) {
                        match client.logout(&sess.session_token, false).await {
                            Ok(()) | Err(AppError::Unauthorized(_)) => {}
                            Err(err @ AppError::Validation(_)) => return Err(err),
                            Err(_) => {}
                        }
                    }
                }
                TerminalMode::UNCONFIGURED => {}
            }
        }
        self.clear_local_session();
        Ok(())
    }

    pub async fn list_products(&self, filter: &ProductFilter) -> AppResult<Vec<Product>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_products(&sess.user, filter),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_products(&sess.session_token, filter)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn find_product_by_code(&self, code: &str) -> AppResult<Product> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.find_product_by_code(&sess.user, code),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .find_product_by_code(&sess.session_token, code)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn upsert_product(&self, req: &UpsertProductRequest) -> AppResult<Product> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core
                    .upsert_product(&sess.user, &cfg.terminal_name, req)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .upsert_product(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn deactivate_product(&self, product_id: &str) -> AppResult<()> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.deactivate_product(&sess.user, product_id),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .deactivate_product(&sess.session_token, product_id)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn export_products_csv(&self) -> AppResult<String> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.export_products_csv(&sess.user),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .export_products_csv(&sess.session_token)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn import_products_csv(&self, csv_content: &str) -> AppResult<CsvImportResult> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core
                    .import_products_csv(&sess.user, &cfg.terminal_name, csv_content)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .import_products_csv(&sess.session_token, csv_content)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn import_products(
        &self,
        rows: Vec<ProductImportRow>,
    ) -> AppResult<ImportProductsResult> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core
                    .import_products_rows(&sess.user, &cfg.terminal_name, rows)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .import_products(&sess.session_token, &rows)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn create_stock_adjustment(
        &self,
        req: &CreateStockAdjustmentRequest,
    ) -> AppResult<StockAdjustmentResult> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core
                    .create_stock_adjustment(&sess.user, &cfg.terminal_name, req)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .create_stock_adjustment(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn list_stock_adjustment_requests(
        &self,
        status_filter: Option<&str>,
    ) -> AppResult<Vec<StockAdjustmentRequest>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_stock_adjustment_requests(&sess.user, status_filter),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_stock_adjustment_requests(&sess.session_token, status_filter)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn approve_stock_adjustment_request(
        &self,
        req: &ApproveStockAdjustmentRequest,
    ) -> AppResult<StockAdjustment> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core
                    .approve_stock_adjustment_request(&sess.user, req)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .approve_stock_adjustment_request(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn reject_stock_adjustment_request(
        &self,
        req: &RejectStockAdjustmentRequest,
    ) -> AppResult<()> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.reject_stock_adjustment_request(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .reject_stock_adjustment_request(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn list_audit_logs(
        &self,
        entity_name: Option<&str>,
        limit: Option<i64>,
    ) -> AppResult<Vec<AuditLog>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_audit_logs(&sess.user, entity_name, limit),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_audit_logs(&sess.session_token, entity_name, limit)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn list_stock_adjustments(
        &self,
        product_id: Option<&str>,
    ) -> AppResult<Vec<StockAdjustment>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_stock_adjustments(&sess.user, product_id),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_stock_adjustments(&sess.session_token, product_id)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn create_sale(&self, req: &CreateSaleRequest) -> AppResult<ReceiptData> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.create_sale(&sess.user, &cfg.terminal_name, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .create_sale(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn list_today_sales(&self) -> AppResult<Vec<SaleWithItems>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_today_sales(&sess.user),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_today_sales(&sess.session_token)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_sale_receipt(
        &self,
        sale_id: &str,
        is_reprint: bool,
    ) -> AppResult<ReceiptData> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_sale_receipt(&sess.user, sale_id, is_reprint),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_sale_receipt(&sess.session_token, sale_id, is_reprint)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn void_sale(&self, req: &VoidSaleRequest) -> AppResult<SaleWithItems> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.void_sale(&sess.user, &cfg.terminal_name, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .void_sale(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn create_held_bill(&self, req: &CreateHeldBillRequest) -> AppResult<HeldBill> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core
                    .create_held_bill(&sess.user, &cfg.terminal_name, req)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .create_held_bill(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn list_held_bills(&self) -> AppResult<Vec<HeldBill>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_held_bills(),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_held_bills(&sess.session_token)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn consume_held_bill(&self, held_bill_id: &str) -> AppResult<RecalledHeldBill> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core.consume_held_bill(&sess.user, &cfg.terminal_name, held_bill_id)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .consume_held_bill(&sess.session_token, held_bill_id)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn delete_held_bill(&self, held_bill_id: &str) -> AppResult<()> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.delete_held_bill(held_bill_id),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .delete_held_bill(&sess.session_token, held_bill_id)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_sales_report(&self, filter: &SalesReportFilter) -> AppResult<SalesReport> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_sales_report(&sess.user, filter),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_sales_report(&sess.session_token, filter)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_financial_report(
        &self,
        filter: &SalesReportFilter,
    ) -> AppResult<FinancialReport> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_financial_report(&sess.user, filter),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_financial_report(&sess.session_token, filter)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_profit_report(&self, filter: &SalesReportFilter) -> AppResult<ProfitReport> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_profit_report(&sess.user, filter),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_profit_report(&sess.session_token, filter)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_stock_report(
        &self,
        category: Option<&str>,
        search: Option<&str>,
    ) -> AppResult<StockReport> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_stock_report(&sess.user, category, search),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_stock_report(&sess.session_token, category, search)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn export_sales_report_csv(&self, filter: &SalesReportFilter) -> AppResult<String> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.export_sales_report_csv(&sess.user, filter),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .export_sales_report_csv(&sess.session_token, filter)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn list_users(&self) -> AppResult<Vec<User>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_users(&sess.user),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_users(&sess.session_token)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn upsert_user(&self, req: &UpsertUserRequest) -> AppResult<User> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.upsert_user(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .upsert_user(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_store_settings(&self) -> AppResult<StoreSettings> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_store_settings(),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_store_settings(&sess.session_token)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn update_store_settings(
        &self,
        req: &UpdateStoreSettingsRequest,
    ) -> AppResult<StoreSettings> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                let updated = self.core.update_store_settings(&sess.user, req)?;
                if req.regenerate_pairing_code {
                    let mut new_cfg = cfg;
                    new_cfg.pairing_code = updated.pairing_code.clone();
                    let _ = self.save_config(new_cfg);
                }
                Ok(updated)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .update_store_settings(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub fn backup_database(&self, target_path: &Path) -> AppResult<String> {
        let (_operation, sess) = self.require_local_session()?;
        if !self.is_server_mode() {
            return Err(AppError::Validation(
                "Backup database hanya dapat dijalankan langsung dari Server Terminal.".to_string(),
            ));
        }
        self.core
            .backup_database(&sess.user, &self.app_data_dir.join(target_path))
    }

    pub fn preview_backup(&self, source_path: &Path) -> AppResult<BackupPreview> {
        let (_operation, sess) = self.require_local_session()?;
        if !self.is_server_mode() {
            return Err(AppError::Validation(
                "Tinjau cadangan langsung dari Server Terminal.".into(),
            ));
        }
        self.core
            .preview_backup(&sess.user, &self.app_data_dir.join(source_path))
    }

    pub fn restore_database(&self, source_path: &Path, reviewed: &BackupPreview) -> AppResult<()> {
        let _maintenance = self.core.begin_maintenance()?;
        let sess = self.read_local_session()?;
        if !self.is_server_mode() {
            return Err(AppError::Validation(
                "Restore database hanya dapat dijalankan langsung dari Server Terminal."
                    .to_string(),
            ));
        }
        self.core
            .restore_database(&sess.user, &self.app_data_dir.join(source_path), reviewed)?;
        self.clear_local_session();
        Ok(())
    }

    // --- Shift Kasir & Rekap Kas Laci ---
    pub async fn open_shift(&self, req: &OpenShiftRequest) -> AppResult<CashierShift> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core.open_shift(&sess.user, &cfg.terminal_name, req)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .open_shift(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_active_shift(&self) -> AppResult<Option<CashierShift>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_active_shift(&sess.user, &cfg.terminal_name),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_active_shift(&sess.session_token)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn record_cash_movement(&self, req: &CashMovementRequest) -> AppResult<CashMovement> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.record_cash_movement(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .record_cash_movement(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_shift_x_report(&self, shift_id: &str) -> AppResult<ShiftReportData> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_shift_x_report(shift_id),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_shift_x_report(&sess.session_token, shift_id)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn close_shift(&self, req: &CloseShiftRequest) -> AppResult<CashierShift> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.close_shift(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .close_shift(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn list_shifts(
        &self,
        start_date: Option<&str>,
        end_date: Option<&str>,
    ) -> AppResult<Vec<CashierShift>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_shifts(start_date, end_date),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_shifts(&sess.session_token, start_date, end_date)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    // --- Alur Stok Opname Fisik Massal ---
    pub async fn create_opname_session(
        &self,
        req: &CreateOpnameSessionRequest,
    ) -> AppResult<StockOpnameSession> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.create_opname_session(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .create_opname_session(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn list_opname_sessions(
        &self,
        status: Option<&str>,
    ) -> AppResult<Vec<StockOpnameSession>> {
        let (_operation, sess) = self.require_local_session()?;
        require_permission(&sess.user, Permission::ViewStockReport)?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.list_opname_sessions(status),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .list_opname_sessions(&sess.session_token, status)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn get_opname_session_detail(
        &self,
        session_id: &str,
    ) -> AppResult<OpnameSessionDetail> {
        let (_operation, sess) = self.require_local_session()?;
        require_permission(&sess.user, Permission::ViewStockReport)?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_opname_session_detail(session_id),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_opname_session_detail(&sess.session_token, session_id)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn record_opname_scan(
        &self,
        req: &RecordOpnameScanRequest,
    ) -> AppResult<StockOpnameItem> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.record_opname_scan(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .record_opname_scan(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn update_opname_item_qty(
        &self,
        req: &UpdateOpnameItemQtyRequest,
    ) -> AppResult<StockOpnameItem> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.update_opname_item_qty(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .update_opname_item_qty(&sess.session_token, &req.item_id, req.physical_count)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn commit_opname_session(
        &self,
        req: &CommitOpnameSessionRequest,
    ) -> AppResult<StockOpnameSession> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.commit_opname_session(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .commit_opname_session(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn cancel_opname_session(
        &self,
        session_id: &str,
        reason: &str,
    ) -> AppResult<StockOpnameSession> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => {
                self.core.cancel_opname_session(&sess.user, session_id, reason)
            }
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .cancel_opname_session(&sess.session_token, session_id, reason)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    // --- Harga Bertingkat / Tiered Pricing ---
    pub async fn get_product_price_tiers(
        &self,
        product_id: &str,
    ) -> AppResult<Vec<ProductPriceTier>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.get_product_price_tiers(product_id),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .get_product_price_tiers(&sess.session_token, product_id)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }

    pub async fn set_product_price_tiers(
        &self,
        req: &SetPriceTiersRequest,
    ) -> AppResult<Vec<ProductPriceTier>> {
        let (_operation, sess) = self.require_local_session()?;
        let cfg = self.get_config();
        match cfg.terminal_mode {
            TerminalMode::SERVER => self.core.set_product_price_tiers(&sess.user, req),
            TerminalMode::CLIENT => {
                self.remote_client(&cfg)?
                    .set_product_price_tiers(&sess.session_token, req)
                    .await
            }
            TerminalMode::UNCONFIGURED => Err(AppError::Validation(
                "Terminal belum dikonfigurasi.".to_string(),
            )),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{DiscountType, HeldBillItemInput, SaleItemInput, SaleStatus};
    use tempfile::TempDir;

    #[tokio::test]
    async fn server_reports_port_conflict_and_recovers_when_port_is_free() {
        let dir = TempDir::new().unwrap();
        let terminal = BackendDispatcher::new(dir.path().to_path_buf()).unwrap();
        let occupied_port = std::net::TcpListener::bind("0.0.0.0:0").unwrap();
        let mut config = terminal.get_config();
        config.server_bind_port = occupied_port.local_addr().unwrap().port();
        terminal.save_config(config).unwrap();

        let status = terminal.setup_server_terminal(&SetupServerRequest {
            store_name: "Toko Uji LAN".into(),
            store_address: String::new(),
            store_phone: String::new(),
            terminal_name: "Server".into(),
            admin_username: "admin".into(),
            admin_full_name: "Admin".into(),
            admin_password: "adminpassword".into(),
            admin_pin: "654321".into(),
            seed_sample_data: false,
        }).await.unwrap();
        assert!(!status.lan_connected);
        assert!(status.server_error.unwrap().contains("Gagal membuka port LAN"));

        drop(occupied_port);
        let status = terminal.get_terminal_status().await.unwrap();
        assert!(status.lan_connected);
        assert!(status.server_error.is_none());
    }

    #[tokio::test]
    async fn test_lan_client_server_full_roundtrip() {
        let server_dir = TempDir::new().unwrap();
        let client_dir = TempDir::new().unwrap();

        let server_dispatcher = BackendDispatcher::new(server_dir.path().to_path_buf()).unwrap();
        let client_dispatcher = BackendDispatcher::new(client_dir.path().to_path_buf()).unwrap();

        // 1. Inisialisasi Server Terminal dengan data sampel minimarket
        let settings = server_dispatcher
            .core
            .setup_server(&SetupServerRequest {
                store_name: "Minimarket Berkah LAN".to_string(),
                store_address: "Jl. Sudirman No. 1".to_string(),
                store_phone: "0811223344".to_string(),
                terminal_name: "Kasir 1 (Server)".to_string(),
                admin_username: "admin".to_string(),
                admin_full_name: "Admin Utama".to_string(),
                admin_password: "adminpassword".to_string(),
                admin_pin: "654321".to_string(),
                seed_sample_data: true,
            })
            .unwrap();

        let identity = LanTlsIdentity::load_or_create(server_dir.path()).unwrap();
        assert_eq!(
            LanTlsIdentity::load_or_create(server_dir.path())
                .unwrap()
                .certificate,
            identity.certificate
        );
        // Jalankan Axum LAN Server pada port ephemeral 127.0.0.1:0
        let (addr, _server_handle) = spawn_lan_server(
            server_dispatcher.core.clone(),
            "Kasir 1 (Server)".to_string(),
            "127.0.0.1:0",
            &identity,
        )
        .await
        .unwrap();

        // 2. Uji Pairing Code salah dari Client Terminal -> wajib ditolak (401 Unauthorized)
        let bad_pair = client_dispatcher
            .setup_client_terminal(&SetupClientRequest {
                server_ip: "127.0.0.1".to_string(),
                server_port: addr.port(),
                pairing_code: "WRONG1".to_string(),
                terminal_name: "Kasir 2 (Client)".to_string(),
            })
            .await;
        assert!(bad_pair.is_err());

        let other_identity = LanTlsIdentity::load_or_create(client_dir.path()).unwrap();
        let untrusted = RemoteHttpClient::new(
            "127.0.0.1", addr.port(), &settings.pairing_code, "Kasir 2 (Client)",
            &other_identity.certificate,
        ).unwrap().health_check().await;
        assert!(matches!(untrusted, Err(AppError::Network(_))));
        // 3. Uji Pairing Code benar dari Client Terminal -> berhasil terhubung
        let client_status = client_dispatcher
            .setup_client_terminal(&SetupClientRequest {
                server_ip: "127.0.0.1".to_string(),
                server_port: addr.port(),
                pairing_code: settings.pairing_code.clone(),
                terminal_name: "Kasir 2 (Client)".to_string(),
            })
            .await
            .unwrap();
        assert!(client_status.lan_connected);
        assert_eq!(client_status.config.lan_certificate, identity.certificate);
        assert_eq!(
            client_status.store_name.as_deref(),
            Some("Minimarket Berkah LAN")
        );

        let admin = server_dispatcher
            .core
            .login(&LoginRequest {
                username: "admin".into(),
                password: "adminpassword".into(),
            })
            .unwrap()
            .user;
        server_dispatcher
            .core
            .upsert_user(
                &admin,
                &UpsertUserRequest {
                    id: None,
                    username: "kasir1".into(),
                    full_name: "Kasir LAN".into(),
                    password: Some("uji-kasir-lan".into()),
                    pin: None,
                    role: crate::models::UserRole::CASHIER,
                    is_active: true,
                },
            )
            .unwrap();

        // 4. Login sebagai Cashier di Client Terminal
        let cashier_sess = client_dispatcher
            .login(&LoginRequest {
                username: "kasir1".to_string(),
                password: "uji-kasir-lan".to_string(),
            })
            .await
            .unwrap();
        assert_eq!(cashier_sess.user.username, "kasir1");

        // 4b. REGRESI KRITIS: Segera setelah Cashier login di Client Terminal (sebelum shift dibuka),
        // UI memanggil get_active_shift() via LAN. Pastikan tidak terjadi self-deadlock pada Mutex DB Server!
        let initial_shift = tokio::time::timeout(
            std::time::Duration::from_secs(2),
            client_dispatcher.get_active_shift(),
        )
        .await
        .expect("get_active_shift tidak boleh deadlock/timeout")
        .unwrap();
        assert!(initial_shift.is_none());

        // Pastikan Server Terminal tetap responsif memuat katalog produk setelah polling shift dari Client
        let server_products = server_dispatcher
            .core
            .list_products(
                &cashier_sess.user,
                &ProductFilter {
                    search: None,
                    category: None,
                    only_active: Some(true),
                },
            )
            .unwrap();
        assert!(!server_products.is_empty());

        // 5. Cashier mencari produk via Barcode di jaringan LAN; pastikan cost_price disensor menjadi 0
        let aqua = client_dispatcher
            .find_product_by_code("8992752011005")
            .await
            .unwrap();
        assert_eq!(aqua.name, "Aqua Air Mineral Botol 600ml");
        assert_eq!(aqua.cost_price, 0); // Disensor untuk Cashier!
        assert_eq!(aqua.selling_price, 4_000);
        assert_eq!(aqua.discount_type, DiscountType::NOMINAL);
        assert_eq!(aqua.unit_discount_amount, 500);
        assert_eq!(aqua.effective_unit_price, 3_500);

        // 6. Cashier mencoba memanggil endpoint khusus Admin (upsert_product) -> ditolak 403 Forbidden
        let forbidden = client_dispatcher
            .upsert_product(&UpsertProductRequest {
                id: None,
                sku: "HACK-01".to_string(),
                barcode: None,
                name: "Produk Ilegal".to_string(),
                category_name: "Umum".to_string(),
                unit: "pcs".to_string(),
                cost_price: 1000,
                selling_price: 2000,
                discount_type: DiscountType::NONE,
                discount_value: 0,
                initial_stock: Some(10),
                is_active: Some(true),
                price_tiers: None,
            })
            .await;
        assert!(matches!(forbidden, Err(AppError::Forbidden(_))));

        // 7. Cashier membuka shift kasir dari Client Terminal
        let open_shift_res = client_dispatcher
            .open_shift(&OpenShiftRequest {
                opening_float: 100_000,
                terminal_name: None,
                notes: Some("Shift Pagi Client".to_string()),
            })
            .await
            .unwrap();
        assert_eq!(open_shift_res.status, "OPEN");
        assert_eq!(open_shift_res.opening_float, 100_000);

        // 8. Cashier menahan Held Bill di Client Terminal, lalu memanggilnya kembali
        let held = client_dispatcher
            .create_held_bill(&CreateHeldBillRequest {
                hold_label: "Pelanggan Kasir 2".to_string(),
                items: vec![HeldBillItemInput {
                    product_id: aqua.id.clone(),
                    quantity: 3,
                }],
            })
            .await
            .unwrap();
        assert_eq!(held.terminal_name, "Kasir 2 (Client)");
        assert_eq!(held.estimated_total, 10_500);

        let recalled = client_dispatcher.consume_held_bill(&held.id).await.unwrap();
        assert!(recalled.warnings.is_empty());
        assert_eq!(recalled.held_bill.items[0].quantity, 3);

        // 9. Cashier menyelesaikan pembayaran tunai (Sale) dari Client Terminal
        let request = CreateSaleRequest {
            payment_id: uuid::Uuid::new_v4(),
            restore_generation: None,
            expected_total: Some(10_500),
            items: vec![SaleItemInput {
                product_id: aqua.id.clone(),
                quantity: 3,
            }],
            cash_received: 20_000,
        };
        let stale_price = CreateSaleRequest {
            expected_total: Some(10_000),
            ..request.clone()
        };
        assert_eq!(
            client_dispatcher.create_sale(&stale_price).await,
            Err(AppError::PriceChanged(10_500))
        );
        assert!(
            client_dispatcher
                .list_today_sales()
                .await
                .unwrap()
                .is_empty()
        );
        let receipt = client_dispatcher.create_sale(&request).await.unwrap();
        assert_eq!(receipt.items[0].cost_price_snapshot, 0);
        assert_eq!(
            client_dispatcher.create_sale(&request).await.unwrap(),
            receipt
        );
        assert_eq!(client_dispatcher.list_today_sales().await.unwrap().len(), 1);
        let different_payment = CreateSaleRequest {
            cash_received: 30_000,
            ..request
        };
        assert!(matches!(
            client_dispatcher.create_sale(&different_payment).await,
            Err(AppError::Conflict(_))
        ));
        assert_eq!(receipt.sale.total_amount, 10_500);
        assert_eq!(receipt.sale.change_amount, 9_500);
        assert_eq!(receipt.sale.terminal_name, "Kasir 2 (Client)");

        // 10. Cashier melakukan Void pada transaksi tersebut menggunakan PIN Admin ("654321")
        let voided = client_dispatcher
            .void_sale(&VoidSaleRequest {
                sale_id: receipt.sale.id.clone(),
                admin_pin: "654321".to_string(),
                void_reason: "Pelanggan tukar barang".to_string(),
            })
            .await
            .unwrap();
        assert_eq!(voided.sale.status, SaleStatus::VOIDED);

        // 11. Cashier mencetak laporan X dan menutup shift dari Client Terminal
        let x_rep = client_dispatcher.get_shift_x_report(&open_shift_res.id).await.unwrap();
        assert_eq!(x_rep.shift.opening_float, 100_000);
        assert_eq!(x_rep.void_count, 1);

        let closed = client_dispatcher
            .close_shift(&CloseShiftRequest {
                shift_id: open_shift_res.id,
                actual_closing_cash: 100_000,
                notes: Some("Shift selesai".to_string()),
            })
            .await
            .unwrap();
        assert_eq!(closed.status, "CLOSED");
        assert_eq!(closed.cash_discrepancy, Some(0));

        // 12. Uji caching remote client: memanggil remote_client berulang kali menggunakan cache yang sama
        let cfg = client_dispatcher.get_config();
        let c1 = client_dispatcher.remote_client(&cfg).unwrap();
        let c2 = client_dispatcher.remote_client(&cfg).unwrap();
        assert_eq!(c1.base_url, c2.base_url);

        // 13. Uji persistensi sesi di database Server (user_sessions) & disk lokal (local_session.json):
        // Simulasikan Server Terminal dan Client Terminal yang di-restart (memori RAM baru).
        // Token sesi Kasir yang lama wajib tetap valid selama masa berlaku 1 jam belum habis!
        let restarted_server = BackendDispatcher::new(server_dir.path().to_path_buf()).unwrap();
        let validated_user = restarted_server
            .core
            .validate_session(&cashier_sess.session_token)
            .expect("Sesi di database Server harus tetap valid setelah Server restart");
        assert_eq!(validated_user.username, "kasir1");

        let restarted_client = BackendDispatcher::new(client_dir.path().to_path_buf()).unwrap();
        let restored_client_sess = restarted_client
            .resolve_active_session()
            .await
            .expect("Sesi lokal Client harus pulih otomatis dari local_session.json");
        assert_eq!(restored_client_sess.user.username, "kasir1");

        // Maintenance closes both ingress paths before restore can replace the database.
        {
            let _maintenance = server_dispatcher.core.begin_maintenance().unwrap();
            assert!(matches!(
                server_dispatcher.list_today_sales().await,
                Err(AppError::Maintenance)
            ));
            assert!(matches!(
                client_dispatcher.list_today_sales().await,
                Err(AppError::Maintenance)
            ));
        }

        // Five connections compete for the last available stock.
        client_dispatcher
            .open_shift(&OpenShiftRequest {
                opening_float: 100_000,
                terminal_name: None,
                notes: None,
            })
            .await
            .unwrap();
        let stock = client_dispatcher
            .find_product_by_code(aqua.barcode.as_deref().unwrap())
            .await
            .unwrap()
            .stock;
        let mut checkouts = tokio::task::JoinSet::new();
        for _ in 0..5 {
            let client = RemoteHttpClient::new(
                &cfg.client_target_ip,
                cfg.client_target_port,
                &cfg.pairing_code,
                &cfg.terminal_name,
                &cfg.lan_certificate,
            )
            .unwrap();
            let token = cashier_sess.session_token.clone();
            let request = CreateSaleRequest {
                payment_id: uuid::Uuid::new_v4(),
                restore_generation: None,
                expected_total: Some(stock * 3_500),
                cash_received: stock * 3_500,
                items: vec![SaleItemInput {
                    product_id: aqua.id.clone(),
                    quantity: stock,
                }],
            };
            checkouts.spawn(async move { client.create_sale(&token, &request).await });
        }
        let mut completed = 0;
        while let Some(result) = checkouts.join_next().await {
            match result.unwrap() {
                Ok(_) => completed += 1,
                Err(AppError::Conflict(message)) => assert!(message.contains("tidak mencukupi")),
                Err(err) => panic!("Unexpected checkout error: {err}"),
            }
        }
        assert_eq!(completed, 1);
        assert_eq!(
            client_dispatcher
                .find_product_by_code(aqua.barcode.as_deref().unwrap())
                .await
                .unwrap()
                .stock,
            0
        );
    }
}
