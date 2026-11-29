use crate::config::{LocalConfig, PrinterConfig};
use crate::error::{AppError, AppResult};
use crate::hardware::spooler::{
    kick_drawer_local, list_local_printer_details as enumerate_printer_details,
    list_local_printers as enumerate_printers, print_receipt_local, print_shift_report_local,
    print_thermal_text_local,
};
use crate::models::{
    ApproveStockAdjustmentRequest, AuditLog, AuthSession, BackupPreview, CashMovement,
    CashMovementRequest, CashierShift, CloseShiftRequest, CommitOpnameSessionRequest,
    CreateHeldBillRequest, CreateOpnameSessionRequest, CreateSaleRequest,
    CreateStockAdjustmentRequest, CsvImportResult, DiscountType, FinancialReport,
    HealthCheckResponse, HeldBill, ImportProductsResult, LocalPrinterInfo, LoginRequest,
    OpenShiftRequest, OpnameSessionDetail, PrintOutcome, Product, ProductFilter, ProductImportRow,
    ProductPriceTier, ProfitReport, RecalledHeldBill, ReceiptData, RecordOpnameScanRequest,
    RejectStockAdjustmentRequest, Sale, SaleLineItem, SaleStatus, SaleWithItems, SalesReport,
    SalesReportFilter, SetPriceTiersRequest, SetupClientRequest, SetupServerRequest,
    ShiftReportData, StockAdjustment, StockAdjustmentRequest, StockAdjustmentResult,
    StockOpnameItem, StockOpnameSession, StockReport, StoreSettings, TerminalStatus,
    UpdateOpnameItemQtyRequest, UpdateStoreSettingsRequest, UpsertProductRequest,
    UpsertUserRequest, User, VoidSaleRequest,
};
use crate::services::core_service::CoreService;
use crate::services::dispatcher::BackendDispatcher;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::State;

pub type DispatcherState<'a> = State<'a, Arc<BackendDispatcher>>;

// ============================================================================
// 1. Setup Terminal & Status Koneksi LAN
// ============================================================================

#[tauri::command]
pub async fn get_terminal_status(state: DispatcherState<'_>) -> AppResult<TerminalStatus> {
    state.get_terminal_status().await
}

#[tauri::command]
pub async fn test_client_connection(
    state: DispatcherState<'_>,
    req: SetupClientRequest,
) -> AppResult<HealthCheckResponse> {
    state.test_client_connection(&req).await
}

#[tauri::command]
pub async fn setup_server_terminal(
    state: DispatcherState<'_>,
    req: SetupServerRequest,
) -> AppResult<TerminalStatus> {
    state.setup_server_terminal(&req).await
}

#[tauri::command]
pub async fn setup_client_terminal(
    state: DispatcherState<'_>,
    req: SetupClientRequest,
) -> AppResult<TerminalStatus> {
    state.setup_client_terminal(&req).await
}

// ============================================================================
// 2. Autentikasi & Sesi Pengguna
// ============================================================================

#[tauri::command]
pub async fn auth_login(state: DispatcherState<'_>, req: LoginRequest) -> AppResult<AuthSession> {
    state.login(&req).await
}

#[tauri::command]
pub async fn auth_logout(
    state: DispatcherState<'_>,
    force: Option<bool>,
) -> AppResult<()> {
    state.logout(force.unwrap_or(false)).await
}

#[tauri::command]
pub async fn get_active_session(state: DispatcherState<'_>) -> AppResult<Option<AuthSession>> {
    Ok(state.resolve_active_session().await)
}

// ============================================================================
// 3. Katalog Produk & CSV
// ============================================================================

#[tauri::command]
pub async fn list_products(
    state: DispatcherState<'_>,
    filter: ProductFilter,
) -> AppResult<Vec<Product>> {
    state.list_products(&filter).await
}

#[tauri::command]
pub async fn find_product_by_code(
    state: DispatcherState<'_>,
    code: String,
) -> AppResult<Product> {
    state.find_product_by_code(&code).await
}

#[tauri::command]
pub async fn upsert_product(
    state: DispatcherState<'_>,
    req: UpsertProductRequest,
) -> AppResult<Product> {
    state.upsert_product(&req).await
}

#[tauri::command]
pub async fn deactivate_product(
    state: DispatcherState<'_>,
    product_id: String,
) -> AppResult<()> {
    state.deactivate_product(&product_id).await
}

#[tauri::command]
pub async fn export_products_csv(state: DispatcherState<'_>) -> AppResult<String> {
    state.export_products_csv().await
}

#[tauri::command]
pub async fn import_products_csv(
    state: DispatcherState<'_>,
    csv_content: String,
) -> AppResult<CsvImportResult> {
    state.import_products_csv(&csv_content).await
}

#[tauri::command]
pub async fn import_products(
    state: DispatcherState<'_>,
    rows: Vec<ProductImportRow>,
) -> AppResult<ImportProductsResult> {
    state.import_products(rows).await
}

// ============================================================================
// 4. Penyesuaian Stok (`Stock Adjustment`)
// ============================================================================

#[tauri::command]
pub async fn create_stock_adjustment(
    state: DispatcherState<'_>,
    req: CreateStockAdjustmentRequest,
) -> AppResult<StockAdjustmentResult> {
    state.create_stock_adjustment(&req).await
}

#[tauri::command]
pub async fn list_stock_adjustments(
    state: DispatcherState<'_>,
    product_id: Option<String>,
) -> AppResult<Vec<StockAdjustment>> {
    state.list_stock_adjustments(product_id.as_deref()).await
}

#[tauri::command]
pub async fn list_stock_adjustment_requests(
    state: DispatcherState<'_>,
    status: Option<String>,
) -> AppResult<Vec<StockAdjustmentRequest>> {
    state.list_stock_adjustment_requests(status.as_deref()).await
}

#[tauri::command]
pub async fn approve_stock_adjustment_request(
    state: DispatcherState<'_>,
    req: ApproveStockAdjustmentRequest,
) -> AppResult<StockAdjustment> {
    state.approve_stock_adjustment_request(&req).await
}

#[tauri::command]
pub async fn reject_stock_adjustment_request(
    state: DispatcherState<'_>,
    req: RejectStockAdjustmentRequest,
) -> AppResult<()> {
    state.reject_stock_adjustment_request(&req).await
}

#[tauri::command]
pub async fn list_audit_logs(
    state: DispatcherState<'_>,
    entity_name: Option<String>,
    limit: Option<i64>,
) -> AppResult<Vec<AuditLog>> {
    state.list_audit_logs(entity_name.as_deref(), limit).await
}

// ============================================================================
// 5. Transaksi Kasir (`Sale`, `Reprint`, `Void`, `Held Bill`)
// ============================================================================

#[tauri::command]
pub async fn create_sale(
    state: DispatcherState<'_>,
    req: CreateSaleRequest,
) -> AppResult<ReceiptData> {
    state.create_sale(&req).await
}

#[tauri::command]
pub async fn list_today_sales(state: DispatcherState<'_>) -> AppResult<Vec<SaleWithItems>> {
    state.list_today_sales().await
}

#[tauri::command]
pub async fn get_sale_receipt(
    state: DispatcherState<'_>,
    sale_id: String,
    is_reprint: bool,
) -> AppResult<ReceiptData> {
    state.get_sale_receipt(&sale_id, is_reprint).await
}

#[tauri::command]
pub async fn void_sale(
    state: DispatcherState<'_>,
    req: VoidSaleRequest,
) -> AppResult<SaleWithItems> {
    state.void_sale(&req).await
}

#[tauri::command]
pub async fn create_held_bill(
    state: DispatcherState<'_>,
    req: CreateHeldBillRequest,
) -> AppResult<HeldBill> {
    state.create_held_bill(&req).await
}

#[tauri::command]
pub async fn list_held_bills(state: DispatcherState<'_>) -> AppResult<Vec<HeldBill>> {
    state.list_held_bills().await
}

#[tauri::command]
pub async fn consume_held_bill(
    state: DispatcherState<'_>,
    held_bill_id: String,
) -> AppResult<RecalledHeldBill> {
    state.consume_held_bill(&held_bill_id).await
}

#[tauri::command]
pub async fn delete_held_bill(
    state: DispatcherState<'_>,
    held_bill_id: String,
) -> AppResult<()> {
    state.delete_held_bill(&held_bill_id).await
}

// ============================================================================
// 6. Laporan, Pengguna, & Pengaturan Toko
// ============================================================================

#[tauri::command]
pub async fn get_sales_report(
    state: DispatcherState<'_>,
    filter: SalesReportFilter,
) -> AppResult<SalesReport> {
    state.get_sales_report(&filter).await
}

#[tauri::command]
pub async fn export_sales_report_csv(
    state: DispatcherState<'_>,
    filter: SalesReportFilter,
) -> AppResult<String> {
    state.export_sales_report_csv(&filter).await
}

#[tauri::command]
pub async fn get_financial_report(
    state: DispatcherState<'_>,
    filter: SalesReportFilter,
) -> AppResult<FinancialReport> {
    state.get_financial_report(&filter).await
}

#[tauri::command]
pub async fn get_profit_report(
    state: DispatcherState<'_>,
    filter: SalesReportFilter,
) -> AppResult<ProfitReport> {
    state.get_profit_report(&filter).await
}

#[tauri::command]
pub async fn get_stock_report(
    state: DispatcherState<'_>,
    category: Option<String>,
    search: Option<String>,
) -> AppResult<StockReport> {
    state
        .get_stock_report(category.as_deref(), search.as_deref())
        .await
}

#[tauri::command]
pub async fn list_users(state: DispatcherState<'_>) -> AppResult<Vec<User>> {
    state.list_users().await
}

#[tauri::command]
pub async fn upsert_user(
    state: DispatcherState<'_>,
    req: UpsertUserRequest,
) -> AppResult<User> {
    state.upsert_user(&req).await
}

#[tauri::command]
pub async fn get_store_settings(state: DispatcherState<'_>) -> AppResult<StoreSettings> {
    state.get_store_settings().await
}

#[tauri::command]
pub async fn update_store_settings(
    state: DispatcherState<'_>,
    req: UpdateStoreSettingsRequest,
) -> AppResult<StoreSettings> {
    state.update_store_settings(&req).await
}

// ============================================================================
// 7. Perangkat Keras Lokal (Printer Thermal ESC/POS & Cash Drawer RJ11)
// ============================================================================

#[tauri::command]
pub fn list_local_printers() -> AppResult<Vec<String>> {
    Ok(enumerate_printers())
}

#[tauri::command]
pub fn list_local_printer_details() -> AppResult<Vec<LocalPrinterInfo>> {
    Ok(enumerate_printer_details())
}

#[tauri::command]
pub fn update_printer_config(
    state: DispatcherState<'_>,
    printer: PrinterConfig,
) -> AppResult<LocalConfig> {
    state.update_printer_config(printer)
}

#[tauri::command]
pub fn print_receipt(
    state: DispatcherState<'_>,
    receipt: ReceiptData,
) -> AppResult<PrintOutcome> {
    let cfg = state.get_config();
    print_receipt_local(state.app_data_dir(), &cfg.printer, &receipt)
}

#[tauri::command]
pub fn kick_cash_drawer(state: DispatcherState<'_>) -> AppResult<PrintOutcome> {
    let cfg = state.get_config();
    kick_drawer_local(state.app_data_dir(), &cfg.printer)
}

#[tauri::command]
pub fn test_printer_and_drawer(
    state: DispatcherState<'_>,
    printer: Option<PrinterConfig>,
    open_drawer: bool,
) -> AppResult<PrintOutcome> {
    let cfg = state.get_config();
    let mut target_printer = printer.unwrap_or(cfg.printer);
    target_printer.auto_open_drawer = open_drawer;

    let sample_receipt = ReceiptData {
        store_name: "UJI CETAK MUDITA MART".to_string(),
        store_address: "Terminal: ".to_string() + &cfg.terminal_name,
        store_phone: "Printer: ".to_string() + &target_printer.printer_name,
        receipt_footer: "Struk uji coba Raw ESC/POS berhasil dicetak.".to_string(),
        sale: Sale {
            id: "test-sale".to_string(),
            receipt_number: "TEST-0001".to_string(),
            cashier_id: "test-user".to_string(),
            cashier_name_snapshot: "Operator Uji".to_string(),
            terminal_name: cfg.terminal_name,
            subtotal: 19_000,
            discount_total: 1_500,
            total_amount: 17_500,
            cash_received: 20_000,
            change_amount: 2_500,
            shift_id: None,
            status: SaleStatus::COMPLETED,
            voided_by_user_id: None,
            voided_by_name_snapshot: None,
            void_reason: None,
            voided_at: None,
            transaction_date: CoreService::today_date_str(),
            created_at: CoreService::now_iso(),
        },
        items: vec![
            SaleLineItem {
                id: "test-li-1".to_string(),
                sale_id: "test-sale".to_string(),
                product_id: "p-1".to_string(),
                sku_snapshot: "SKU-001".to_string(),
                barcode_snapshot: Some("8998866200011".to_string()),
                product_name_snapshot: "Indomie Goreng 85g".to_string(),
                unit_snapshot: "pcs".to_string(),
                quantity: 2,
                cost_price_snapshot: 2_600,
                selling_price_snapshot: 3_500,
                discount_type_snapshot: DiscountType::NONE,
                discount_value_snapshot: 0,
                unit_discount_amount: 0,
                applied_tier_min_qty: None,
                applied_tier_price: None,
                subtotal: 7_000,
            },
            SaleLineItem {
                id: "test-li-2".to_string(),
                sale_id: "test-sale".to_string(),
                product_id: "p-2".to_string(),
                sku_snapshot: "SKU-003".to_string(),
                barcode_snapshot: Some("8992752011005".to_string()),
                product_name_snapshot: "Aqua Botol 600ml".to_string(),
                unit_snapshot: "botol".to_string(),
                quantity: 3,
                cost_price_snapshot: 2_400,
                selling_price_snapshot: 4_000,
                discount_type_snapshot: DiscountType::NOMINAL,
                discount_value_snapshot: 500,
                unit_discount_amount: 500,
                applied_tier_min_qty: None,
                applied_tier_price: None,
                subtotal: 10_500,
            },
        ],
        is_reprint: false,
    };

    print_receipt_local(state.app_data_dir(), &target_printer, &sample_receipt)
}

// ============================================================================
// 8. Backup & Restore Database SQLite (Server Terminal)
// ============================================================================

#[tauri::command]
pub async fn backup_database(state: DispatcherState<'_>, target_path: String) -> AppResult<String> {
    let dispatcher = state.inner().clone();
    let path = PathBuf::from(target_path.trim());
    tokio::task::spawn_blocking(move || dispatcher.backup_database(&path))
        .await
        .map_err(|err| AppError::Io(err.to_string()))?
}

#[tauri::command]
pub async fn preview_backup(
    state: DispatcherState<'_>,
    source_path: String,
) -> AppResult<BackupPreview> {
    let dispatcher = state.inner().clone();
    let path = PathBuf::from(source_path.trim());
    tokio::task::spawn_blocking(move || dispatcher.preview_backup(&path))
        .await
        .map_err(|err| AppError::Io(err.to_string()))?
}

#[tauri::command]
pub async fn restore_database(
    state: DispatcherState<'_>,
    source_path: String,
    reviewed: BackupPreview,
) -> AppResult<()> {
    let dispatcher = state.inner().clone();
    let path = PathBuf::from(source_path.trim());
    tokio::task::spawn_blocking(move || dispatcher.restore_database(&path, &reviewed))
        .await
        .map_err(|err| AppError::Io(err.to_string()))?
}

// ============================================================================
// 9. Manajemen Shift Kasir & Rekap Kas Laci (Shift Float & Cash Movements)
// ============================================================================

#[tauri::command]
pub async fn open_shift(
    state: DispatcherState<'_>,
    req: OpenShiftRequest,
) -> AppResult<CashierShift> {
    state.open_shift(&req).await
}

#[tauri::command]
pub async fn get_active_shift(
    state: DispatcherState<'_>,
) -> AppResult<Option<CashierShift>> {
    state.get_active_shift().await
}

#[tauri::command]
pub async fn record_cash_movement(
    state: DispatcherState<'_>,
    req: CashMovementRequest,
) -> AppResult<CashMovement> {
    state.record_cash_movement(&req).await
}

#[tauri::command]
pub async fn get_shift_x_report(
    state: DispatcherState<'_>,
    shift_id: String,
) -> AppResult<ShiftReportData> {
    state.get_shift_x_report(&shift_id).await
}

#[tauri::command]
pub async fn close_shift(
    state: DispatcherState<'_>,
    req: CloseShiftRequest,
) -> AppResult<CashierShift> {
    state.close_shift(&req).await
}

#[tauri::command]
pub async fn list_shifts(
    state: DispatcherState<'_>,
    start_date: Option<String>,
    end_date: Option<String>,
) -> AppResult<Vec<CashierShift>> {
    state.list_shifts(start_date.as_deref(), end_date.as_deref()).await
}

#[tauri::command]
pub fn print_shift_report(
    state: DispatcherState<'_>,
    report: ShiftReportData,
) -> AppResult<PrintOutcome> {
    let cfg = state.get_config();
    print_shift_report_local(state.app_data_dir(), &cfg.printer, &report)
}

#[tauri::command]
pub fn print_thermal_text(
    state: DispatcherState<'_>,
    text: String,
) -> AppResult<PrintOutcome> {
    let cfg = state.get_config();
    print_thermal_text_local(state.app_data_dir(), &cfg.printer, &text)
}

// ============================================================================
// 10. Alur Stok Opname Fisik Massal (Stock Opname Session & Items)
// ============================================================================

#[tauri::command]
pub async fn create_opname_session(
    state: DispatcherState<'_>,
    req: CreateOpnameSessionRequest,
) -> AppResult<StockOpnameSession> {
    state.create_opname_session(&req).await
}

#[tauri::command]
pub async fn list_opname_sessions(
    state: DispatcherState<'_>,
    status: Option<String>,
) -> AppResult<Vec<StockOpnameSession>> {
    state.list_opname_sessions(status.as_deref()).await
}

#[tauri::command]
pub async fn get_opname_session_detail(
    state: DispatcherState<'_>,
    session_id: String,
) -> AppResult<OpnameSessionDetail> {
    state.get_opname_session_detail(&session_id).await
}

#[tauri::command]
pub async fn record_opname_scan(
    state: DispatcherState<'_>,
    req: RecordOpnameScanRequest,
) -> AppResult<StockOpnameItem> {
    state.record_opname_scan(&req).await
}

#[tauri::command]
pub async fn update_opname_item_qty(
    state: DispatcherState<'_>,
    req: UpdateOpnameItemQtyRequest,
) -> AppResult<StockOpnameItem> {
    state.update_opname_item_qty(&req).await
}

#[tauri::command]
pub async fn commit_opname_session(
    state: DispatcherState<'_>,
    req: CommitOpnameSessionRequest,
) -> AppResult<StockOpnameSession> {
    state.commit_opname_session(&req).await
}

#[tauri::command]
pub async fn cancel_opname_session(
    state: DispatcherState<'_>,
    session_id: String,
    reason: String,
) -> AppResult<StockOpnameSession> {
    state.cancel_opname_session(&session_id, &reason).await
}

// ============================================================================
// 11. Harga Bertingkat / Tiered Pricing
// ============================================================================

#[tauri::command]
pub async fn get_product_price_tiers(
    state: DispatcherState<'_>,
    product_id: String,
) -> AppResult<Vec<ProductPriceTier>> {
    state.get_product_price_tiers(&product_id).await
}

#[tauri::command]
pub async fn set_product_price_tiers(
    state: DispatcherState<'_>,
    req: SetPriceTiersRequest,
) -> AppResult<Vec<ProductPriceTier>> {
    state.set_product_price_tiers(&req).await
}

#[tauri::command]
pub fn quit_application(app: tauri::AppHandle) {
    app.exit(0);
}
