use super::tls::LAN_TLS_NAME;
use crate::error::{AppError, AppResult};
use opaque_ke::{
    ClientLogin, ClientLoginFinishParameters, ClientRegistration,
    ClientRegistrationFinishParameters, CredentialRequest, CredentialResponse, Ristretto255,
    ServerLogin, ServerLoginParameters, ServerRegistration, ServerSetup, TripleDh,
    ciphersuite::CipherSuite, ksf::Identity,
};
use rand::rngs::OsRng;
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub(super) const PATH: &str = "/api/v1/pairing";
const MAX_RESPONSE_BYTES: usize = 8192;
const ATTEMPTS_PER_MINUTE: u32 = 30;
const CREDENTIAL_ID: &[u8] = b"mudita-mart lan pairing v1";

struct LanPairing;

impl CipherSuite for LanPairing {
    type OprfCs = Ristretto255;
    type KeyExchange = TripleDh<Ristretto255, sha2::Sha512>;
    type Ksf = Identity;
}

#[derive(Deserialize, Serialize)]
pub(super) struct PairingRequest {
    message: Vec<u8>,
}

#[derive(Deserialize, Serialize)]
pub(super) struct PairingResponse {
    message: Vec<u8>,
    certificate: String,
}

pub(super) struct PairingServer {
    certificate: String,
    setup: ServerSetup<LanPairing>,
    attempts: Mutex<(Instant, u32)>,
}

fn password(code: &str) -> String {
    code.trim().to_ascii_uppercase()
}

fn invalid_pairing() -> AppError {
    AppError::Unauthorized(
        "Pairing Code tidak cocok atau identitas Server Terminal tidak dapat diverifikasi.".into(),
    )
}

impl PairingServer {
    pub(super) fn new(certificate: String) -> Self {
        Self {
            certificate,
            setup: ServerSetup::new(&mut OsRng),
            attempts: Mutex::new((Instant::now(), 0)),
        }
    }

    pub(super) fn respond(
        &self,
        code: &str,
        request: PairingRequest,
    ) -> AppResult<PairingResponse> {
        let mut attempts = self.attempts.lock().map_err(|_| AppError::Maintenance)?;
        if attempts.0.elapsed() >= Duration::from_secs(60) {
            *attempts = (Instant::now(), 0);
        }
        if attempts.1 >= ATTEMPTS_PER_MINUTE {
            return Err(AppError::Unauthorized(
                "Terlalu banyak percobaan pairing. Coba lagi dalam satu menit.".into(),
            ));
        }
        attempts.1 += 1;
        drop(attempts);

        let credential_request =
            CredentialRequest::deserialize(&request.message).map_err(|_| invalid_pairing())?;
        let password = password(code);
        let registration = ClientRegistration::<LanPairing>::start(&mut OsRng, password.as_bytes())
            .map_err(|_| invalid_pairing())?;
        let registration_response =
            ServerRegistration::start(&self.setup, registration.message, CREDENTIAL_ID)
                .map_err(|_| invalid_pairing())?;
        let upload = registration
            .state
            .finish(
                &mut OsRng,
                password.as_bytes(),
                registration_response.message,
                ClientRegistrationFinishParameters::default(),
            )
            .map_err(|_| invalid_pairing())?;
        let login = ServerLogin::start(
            &mut OsRng,
            &self.setup,
            Some(ServerRegistration::finish(upload.message)),
            credential_request,
            CREDENTIAL_ID,
            ServerLoginParameters {
                context: Some(self.certificate.as_bytes()),
                ..Default::default()
            },
        )
        .map_err(|_| invalid_pairing())?;

        Ok(PairingResponse {
            message: login.message.serialize().to_vec(),
            certificate: self.certificate.clone(),
        })
    }
}

fn authenticate_certificate(
    state: ClientLogin<LanPairing>,
    password: &[u8],
    response: PairingResponse,
) -> AppResult<String> {
    let credential_response =
        CredentialResponse::deserialize(&response.message).map_err(|_| invalid_pairing())?;
    state
        .finish(
            &mut OsRng,
            password,
            credential_response,
            ClientLoginFinishParameters::new(
                Some(response.certificate.as_bytes()),
                Default::default(),
                None,
            ),
        )
        .map_err(|_| invalid_pairing())?;
    Ok(response.certificate)
}

pub(crate) async fn pair_certificate(endpoint: SocketAddr, code: &str) -> AppResult<String> {
    let password = password(code);
    let login = ClientLogin::<LanPairing>::start(&mut OsRng, password.as_bytes())
        .map_err(|_| invalid_pairing())?;
    let message = login.message.serialize().to_vec();

    // This client exchanges only OPAQUE messages. The separate, pinned client sends credentials.
    let bootstrap = reqwest::Client::builder()
        .no_proxy()
        .https_only(true)
        .http1_only()
        .redirect(reqwest::redirect::Policy::none())
        .danger_accept_invalid_certs(true)
        .resolve(LAN_TLS_NAME, endpoint)
        .timeout(Duration::from_secs(5))
        .connect_timeout(Duration::from_secs(3))
        .build()?;
    let mut response = bootstrap
        .post(format!("https://{LAN_TLS_NAME}:{}{PATH}", endpoint.port()))
        .json(&PairingRequest { message })
        .send()
        .await?;
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await? {
        if chunk.len() > MAX_RESPONSE_BYTES - body.len() {
            return Err(invalid_pairing());
        }
        body.extend_from_slice(&chunk);
    }
    if !response.status().is_success() {
        return Err(
            serde_json::from_slice::<AppError>(&body).unwrap_or_else(|_| {
                AppError::Network(
                    "Server Terminal tidak menerima pairing. Periksa alamat dan versi aplikasi."
                        .into(),
                )
            }),
        );
    }
    let response = serde_json::from_slice(&body).map_err(|_| invalid_pairing())?;
    authenticate_certificate(login.state, password.as_bytes(), response)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_an_altered_certificate_in_a_valid_pairing_response() {
        let code = b"ABC234";
        let login = ClientLogin::<LanPairing>::start(&mut OsRng, code).unwrap();
        let message = login.message.serialize().to_vec();
        let endpoint = PairingServer::new("server certificate".into());
        let mut response = endpoint
            .respond("ABC234", PairingRequest { message })
            .unwrap();
        response.certificate = "untrusted certificate".into();
        assert!(authenticate_certificate(login.state, code, response).is_err());
    }
}
