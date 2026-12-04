// Niti desktop shell (thin): spawn the Python sidecar, health-gate it, kill
// it on exit. Pattern from docs/research/tauri-sidecar.md. Built only on the
// demo laptop — never on the CI/VPS box.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::process::{Child, Command};
use std::time::{Duration, Instant};

const BACKEND_URL: &str = "http://127.0.0.1:8642/health";

struct SidecarHandle(Child);

fn main() {
    let app = tauri::Builder::default()
        .setup(|app| {
            let sidecar = spawn_sidecar().expect("failed to spawn niti-sidecar");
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

fn spawn_sidecar() -> std::io::Result<Child> {
    let current_exe = std::env::current_exe()?;
    let sidecar_path = current_exe
        .parent()
        .map(|dir| dir.join("niti-sidecar"))
        .expect("no parent dir for current exe");
    Command::new(sidecar_path).arg("serve").spawn()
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
