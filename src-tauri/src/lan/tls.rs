use crate::error::{AppError, AppResult};
use axum_server::tls_rustls::RustlsConfig;
use serde::{Deserialize, Serialize};
use std::{fs, io::Write, path::Path};

pub const LAN_TLS_NAME: &str = "mudita-mart.invalid";

#[derive(Deserialize, Serialize)]
pub struct LanTlsIdentity {
    pub certificate: String,
    private_key: String,
}

impl LanTlsIdentity {
    pub fn load(app_data_dir: &Path) -> AppResult<Self> {
        let data = fs::read(app_data_dir.join("lan_tls.json"))?;
        Ok(serde_json::from_slice(&data)?)
    }

    pub fn load_or_create(app_data_dir: &Path) -> AppResult<Self> {
        match Self::load(app_data_dir) {
            Ok(identity) => return Ok(identity),
            Err(err) if app_data_dir.join("lan_tls.json").exists() => return Err(err),
            Err(_) => {}
        }

        let rcgen::CertifiedKey { cert, signing_key } =
            rcgen::generate_simple_self_signed(vec![LAN_TLS_NAME.to_owned()])
                .map_err(|err| AppError::Io(format!("Gagal membuat sertifikat LAN: {err}")))?;
        let identity = Self {
            certificate: cert.pem(),
            private_key: signing_key.serialize_pem(),
        };

        let mut file = tempfile::NamedTempFile::new_in(app_data_dir)?;
        serde_json::to_writer(&mut file, &identity)?;
        file.flush()?;
        file.as_file().sync_all()?;
        match file.persist_noclobber(app_data_dir.join("lan_tls.json")) {
            Ok(_) => Ok(identity),
            Err(err) if err.error.kind() == std::io::ErrorKind::AlreadyExists => {
                Self::load(app_data_dir)
            }
            Err(err) => Err(err.error.into()),
        }
    }

    pub async fn server_config(&self) -> AppResult<RustlsConfig> {
        Ok(RustlsConfig::from_pem(
            self.certificate.as_bytes().to_vec(),
            self.private_key.as_bytes().to_vec(),
        )
        .await?)
    }
}
