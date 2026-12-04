# Research Note: dieharders/example-tauri-python-server-sidecar (Tauri + Python sidecar spawn/kill patterns)

- Primary source: https://github.com/dieharders/example-tauri-python-server-sidecar — commit `1cd93c9` (2024-12-09), read-only `--depth 1` clone. **This repo is Tauri v1.**
- The author's Tauri **v2** version of the same example — https://github.com/dieharders/example-tauri-v2-python-server-sidecar, commit `40ff11b` (2025-02-15) — was also shallow-cloned (read-only) and is cited below wherever the v2 syntax differs, since Niti is Tauri v2. Nothing from either repo was built or executed.

## License

Both repos: Apache-2.0 (full text in `LICENSE`). Pattern reuse unrestricted; code reuse needs the Apache notice if copied verbatim.

## Architecture summary

Both repos: Next.js frontend + Tauri shell + PyInstaller one-file FastAPI binary (`src/backends/main.py` → `src-tauri/bin/api/main-<rust-target-triple>`), frontend talks to the sidecar over plain HTTP. The interesting part is entirely in `src-tauri/src/main.rs` — spawn, supervise, and (the hard part) shutdown:

- **v1 repo**: `TCommand::new_sidecar("main")` + `command_group::CommandGroup::group_spawn()` so the *whole process tree* dies, a `sync_channel` carries a shutdown signal, and `WindowEvent::Destroyed` triggers `group.kill()`.
- **v2 repo**: `tauri_plugin_shell` `app.shell().sidecar("main")`, child handle kept in managed state, stdout/stderr streamed to the frontend as Tauri events, and shutdown by writing `sidecar shutdown\n` to the child's **stdin** — because of the PyInstaller one-file trap (below). `RunEvent::ExitRequested` does the same stdin shutdown on app exit.
- Neither repo has a Rust-side health check; the Python side exposes a `/v1/connect` "ready" endpoint and the frontend is expected to poll it. Port is hard-coded (8008) in both.

## Key files

| Path (repo → v1 / v2) | Why it matters |
|---|---|
| `src-tauri/tauri.conf.json` (v1) | v1 allowlist config: shell sidecar scope + `bundle.externalBin: ["bin/api/main"]`. |
| `src-tauri/tauri.conf.json` (v2) | v2 equivalent: `bundle.externalBin` unchanged; allowlist replaced by capabilities. |
| `src-tauri/capabilities/migrated.json` (v2) | The v2 permission model for sidecars: `shell:allow-execute` scoped to `{name: "bin/api/main", sidecar: true}`. |
| `src-tauri/src/main.rs` (v1) | Minimal group-spawn + window-event kill pattern (~43 lines). |
| `src-tauri/src/main.rs` (v2) | v2 spawn via shell plugin, `CommandEvent::Stdout/Stderr` → `app_handle.emit("sidecar-stdout", …)`, stdin shutdown, `RunEvent::ExitRequested`. |
| `src/backends/main.py` (v1/v2) | FastAPI + uvicorn; v2 adds the stdin command loop (`"sidecar shutdown"` → `os.kill(os.getpid(), SIGINT)`) and a global `Server` instance. |
| `package.json` (v1) | PyInstaller invocation with the **full target triple in the binary name** — the naming rule that makes `externalBin` work. |
| `package.json` (v2) | Three per-OS build scripts (win/mac/linux), each emitting the correct triple. |
| `app/page.tsx` (v1) | Commented-out JS-side `Command.sidecar()` alternative — spawning from the webview instead of Rust (possible, not recommended). |
| `.github/workflows/release.yml` (v2) | Tri-platform release workflow reference. |

## Exact config patterns

### 1. Binary naming + bundle (both versions)

Tauri expects `<name>-<rust-target-triple>` (+ `.exe` on Windows) next to the conf:

```json
"bundle": { "externalBin": ["bin/api/main"] }
```

PyInstaller must therefore emit e.g. (v2 `package.json`):

```
main-x86_64-pc-windows-msvc / main-aarch64-apple-darwin / main-x86_64-unknown-linux-gnu
```

`build.py` in the tauri-fastapi-template automates this mapping (portable version of the same rule).

### 2. v2 capabilities (replaces v1 allowlist)

```json
"permissions": [
  "core:default", "core:window:default",
  { "identifier": "shell:allow-execute",
    "allow": [ { "args": false, "name": "bin/api/main", "sidecar": true } ] },
  "shell:allow-open", "http:default"
]
```

Scope the sidecar by exact name; `args: false` blocks argument injection.

### 3. Spawn (v2, Rust)

```rust
let (mut rx, child) = app.shell().sidecar("main").spawn()?;
// store CommandChild in app state: Arc<Mutex<Option<CommandChild>>>
tauri::async_runtime::spawn(async move {
    while let Some(ev) = rx.recv().await {
        // CommandEvent::Stdout/Stderr → app_handle.emit("sidecar-stdout", line)
    }
});
```

v1 equivalent: `TCommand::new_sidecar("main")` + `command_group` spawn.

### 4. Shutdown — the PyInstaller one-file trap

**Problem (documented in the v2 README/main.rs):** with a *one-file* PyInstaller exe, Tauri's `CommandChild` holds the PID of the PyInstaller **bootloader**, not its spawned child. `process.kill()` leaves the real server orphaned and the port stays taken. Two mitigations, both worth knowing:

- **v2 repo — cooperative stdin protocol:** Python runs a daemon thread reading stdin; `"sidecar shutdown\n"` makes it `os.kill(os.getpid(), SIGINT)` (uvicorn shuts down cleanly, bootloader reaps child). Rust does the same write on `RunEvent::ExitRequested`.
- **command-group tree kill (v1):** `CommandGroup::group_spawn()` then `group.kill()` kills the whole tree on Unix/Windows. The tauri-fastapi-template instead sends SIGTERM to the bootloader PID and escalates to SIGKILL (PyInstaller bootloaders forward SIGTERM on modern versions — verify per platform).

Niti recommendation: cooperative shutdown endpoint (`POST /shutdown` or stdin line) **plus** SIGTERM/SIGKILL fallback, never trust a single mechanism.

### 5. Port & health handling (as found, and what to change)

- Found: hard-coded `PORT_API = 8008`, bound `0.0.0.0`, no health-gate; `/v1/connect` exists as a client-side readiness signal (v1) / mock (v2).
- Reject all three (see below). Niti: bind `127.0.0.1`, pick a free ephemeral port in Rust and pass it via env (`PORT`), then poll a real `/health` endpoint until 200 before loading UI — exactly the `wait_for_backend()` pattern from the tauri-fastapi-template (`ureq`, 200 ms interval, 30 s cap).

### 6. Python-side details that matter

- `print(..., flush=True)` — unflushed prints never reach Rust's stdout reader (v2 marks every log line).
- Global `Server(Config(...))` + `asyncio.run(server_instance.serve())` so the shutdown handler can reach the server object.
- uvicorn imported as `Config`/`Server` classes (not `uvicorn.run()`), enabling programmatic stop.
- `requirements.txt` pins `fastapi==0.95.2` / `pyinstaller==5.13.0` — stale; Niti ignores these versions.

## Patterns to adopt

- v2 capabilities scoping (`shell:allow-execute` pinned to one binary, `args: false`).
- Store the `CommandChild` in managed app state; single-spawn guard (v2 checks "already running" before spawning).
- Stream sidecar stdout/stderr to the frontend as events — free diagnostics pane for Niti's backend logs.
- `RunEvent::ExitRequested` as the shutdown hook (fires on every exit path, not just window close).
- Coop-shutdown + kill-fallback belt-and-braces (pattern 4).
- Per-OS PyInstaller scripts named by target triple; CI workflow building all three.
- `flush=True` on every sidecar log print.

## Patterns to reject + why

- **Fixed port 8008** — collides with anything; Niti needs Rust-chosen free port passed by env.
- **`host="0.0.0.0"` binding** — exposes the sidecar to the LAN; a local-first app must bind loopback only.
- **CORS `"*"` (v2 `main.py`)** — same reason; allowlist `tauri://localhost` + dev origin instead.
- **No Rust-side health-gate** — UI can race the server; adopt the template's `wait_for_backend`.
- **Killing only the bootloader PID / trusting `process.kill()` alone** for one-file PyInstaller (pattern 4).
- **v1 allowlist + `devPath`/`distDir` config, `tauri::api::process`** — obsolete in v2; cited only to recognize it in old code.
- **Hardcoded single-OS build script (v1 `build:fastapi` names only `main-x86_64-pc-windows-msvc`)** — silently breaks other platforms; v2's triple-script set is the fix.
- **Pinned 2023-era dependency versions** — irrelevant for Niti's own dependency choices.
