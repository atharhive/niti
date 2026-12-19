// Niti desktop shell (thin): generate a per-session CSPRNG IPC secret, spawn
// the Python sidecar with NITI_SESSION_TOKEN, health-gate it, expose the token
// to the trusted WebView via Tauri invoke, and kill the sidecar on exit.
// Built only on the demo laptop — never on the CI/VPS box.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::process::{Child, Command};
use std::time::{Duration, Instant};

const BACKEND_URL: &str = "http://127.0.0.1:8642/health";

struct SidecarHandle(Child);
struct SessionToken(String);

#[tauri::command]
fn get_session_token(state: tauri::State<'_, SessionToken>) -> String {
    state.0.clone()
}

fn generate_session_token() -> String {
    let mut bytes = [0u8; 32];
    fill_csprng(&mut bytes);
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[cfg(unix)]
fn fill_csprng(buf: &mut [u8]) {
    use std::io::Read;
    let mut file = std::fs::File::open("/dev/urandom").expect("failed to open /dev/urandom");
    file.read_exact(buf).expect("failed to read OS entropy");
}

#[cfg(windows)]
fn fill_csprng(buf: &mut [u8]) {
    #[link(name = "bcrypt")]
    extern "system" {
        fn BCryptGenRandom(
            h_algorithm: *mut core::ffi::c_void,
            pb_buffer: *mut u8,
            cb_buffer: u32,
            dw_flags: u32,
        ) -> i32;
    }
    const BCRYPT_USE_SYSTEM_PREFERRED_RNG: u32 = 0x00000002;
    let status = unsafe {
        BCryptGenRandom(
            core::ptr::null_mut(),
            buf.as_mut_ptr(),
            buf.len() as u32,
            BCRYPT_USE_SYSTEM_PREFERRED_RNG,
        )
    };
    assert_eq!(status, 0, "BCryptGenRandom failed with status {status}");
}

fn main() {
    let token = generate_session_token();
    let spawn_token = token.clone();

    let app = tauri::Builder::default()
        .manage(SessionToken(token))
        .invoke_handler(tauri::generate_handler![get_session_token])
        .setup(move |app| {
            let sidecar = spawn_sidecar(&spawn_token).expect("failed to spawn niti-sidecar");
            wait_for_backend(Duration::from_secs(30)).expect("sidecar did not become healthy");
            app.manage(SidecarHandle(sidecar));
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building niti desktop");

    app.run(|app, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(handle) = app.try_state::<SidecarHandle>() {
                let _ = handle.0.kill();
            }
        }
    });
}

fn spawn_sidecar(session_token: &str) -> std::io::Result<Child> {
    let current_exe = std::env::current_exe()?;
    let sidecar_path = current_exe
        .parent()
        .map(|dir| dir.join("niti-sidecar"))
        .expect("no parent dir for current exe");
    Command::new(sidecar_path)
        .arg("serve")
        .env("NITI_SESSION_TOKEN", session_token)
        .spawn()
}

fn wait_for_backend(timeout: Duration) -> Result<(), String> {
    let start = Instant::now();
    let client = reqwest::blocking::Client::new();
    while start.elapsed() < timeout {
        if let Ok(response) = client.get(BACKEND_URL).send() {
            if response.status().is_success() {
                return Ok(());
            }
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    Err("backend health gate timed out".into())
}
