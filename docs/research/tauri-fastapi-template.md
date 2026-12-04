# Research Note: fudanglp/tauri-fastapi-full-stack-template

- Source: https://github.com/fudanglp/tauri-fastapi-full-stack-template
- Commit studied: `c31457a` (2026-02-08), read-only `--depth 1` clone in `/tmp/research/`. Nothing was built or executed.
- Question: use as Niti's starting skeleton (Tauri v2 + React/TS/Vite/Tailwind/shadcn frontend, FastAPI+SQLModel+SQLite sidecar)?

## Verdict: USE

Adopt as the starting skeleton. It is the same architecture Niti specifies, already wired end-to-end:

1. **Tauri v2, not v1** — `tauri = "2"` + `tauri-build = "2"` in `tauri/Cargo.toml`, v2 config schema (`"$schema": ".../config/2"`), v2 `capabilities/default.json`, `tauri-plugin-shell`/`tauri-plugin-opener` v2. No v1→v2 migration tax.
2. **Frontend is exactly Niti's stack** — React 19.1.1, TypeScript 5.9.3, Vite 7.3.0, Tailwind CSS **v4** via `@tailwindcss/vite` (no legacy `tailwind.config.js`), shadcn/ui (`components.json`, ~25 `components/ui/*` on radix + cva + tailwind-merge + lucide), TanStack Router (file-based, auto-code-split) + TanStack Query + Table, sonner toasts, Biome linting, bun.
3. **Backend is exactly Niti's stack** — FastAPI (>=0.114) + SQLModel (>=0.0.21) + SQLite (WAL, `foreign_keys=ON`, `busy_timeout=5000`, `synchronous=NORMAL` in `app/core/db.py`), pydantic-settings, loguru, uv, PyInstaller one-file → `tauri/binaries/fastapi-server-<target-triple>`.
4. **Production-grade sidecar lifecycle** — spawn on `setup()` with env-injected `DATA_DIR`/`HOST`/`PORT`, ureq health-gate polling `/api/v1/health` (200 ms interval, 30 s timeout) before the UI proceeds, graceful SIGTERM → SIGKILL escalation on exit, `taskkill /PID /T` on Windows, tray-quit and window-close both stop the sidecar.
5. **Typed full stack via OpenAPI codegen** — `make generate-client` exports `openapi.json` → hey-api TypeScript client + openapi-generator Rust client. Schema changes surface as compile errors, not runtime surprises.
6. **MIT licensed** (see below), actively maintained (last commit Feb 2026), Linux bundles tested (.deb/.rpm/AppImage per FUTURE_WORK.md).
7. Building this same shape ourselves would reproduce ~90% of these files; the residual differences (below) are small, well-bounded additions.

## License

MIT (`LICENSE`, © 2025, no further restrictions; README: "use this template for anything"). No attribution-beyond-notice obligations. Safe to fork as a private commercial product base.

## Architecture summary

Three-process desktop app:

- **React webview** (`frontend/`) — UI + TanStack Query server state.
- **Tauri/Rust shell** (`tauri/`) — window/tray, spawns and supervises the sidecar, and runs a small **axum Unix-socket server** (`tauri/src/socket_server.rs`) so Python can call *into* Rust (window maximize/restore) without touching the UI process.
- **FastAPI sidecar** (`fastapi/`) — business logic + SQLite; PyInstaller one-file binary spawned by Rust in production, run as plain `uvicorn --reload` in dev.

Communication matrix (documented in `docs/IPC.md`):
- Frontend → Rust: Tauri `invoke()` commands (`get_data_dir`, `is_dev_mode`, `toggle_window_maximize`).
- Frontend → FastAPI: HTTP REST via the generated client; dev goes through a Vite proxy (`/api` → `127.0.0.1:1430`), prod goes direct to `http://127.0.0.1:1430` (`OpenAPI.BASE = import.meta.env.VITE_API_URL` in `frontend/src/main.tsx`), with CORS allowing `tauri://localhost` + `https://tauri.localhost`.
- Rust → FastAPI: ureq health checks only.
- FastAPI → Rust: hand-rolled HTTP over the Unix socket (`fastapi/app/api/routes/window.py`).

## Key files

| Path | Why it matters |
|---|---|
| `tauri/src/lib.rs` | The whole sidecar supervisor: spawn-with-envs, health-gate, SIGTERM→SIGKILL stop, tray, window events. |
| `tauri/src/config.rs` | Rust settings via env (`HOST`, `PORT`, health-check timeout/interval) with sane defaults (127.0.0.1:1430). |
| `tauri/src/socket_server.rs` | Axum Unix-socket server ($XDG_RUNTIME_DIR fallback /tmp) for FastAPI→Rust desktop calls. |
| `tauri/tauri.conf.json` | v2 config: `bundle.externalBin: ["binaries/fastapi-server"]`, dev URL 1420, `frontendDist ../frontend/dist`. |
| `tauri/capabilities/default.json` | v2 permission scoping: `shell:allow-spawn` restricted to the sidecar binary only. |
| `frontend/vite.config.ts` | Dev wiring: fixed port 1420 (strictPort), `/api` proxy to 1430, `@tailwindcss/vite` plugin. |
| `frontend/src/main.tsx` | Sets `OpenAPI.BASE = import.meta.env.VITE_API_URL` + token hook; production base URL entry point. |
| `fastapi/app/main.py` | Lifespan runs `prestart()` (migrations), CORS allowlist incl. tauri origins, `/api/v1/health`, PyInstaller-compatible `uvicorn.run(app)` under `__main__`. |
| `fastapi/app/core/config.py` | pydantic-settings: `DATA_DIR` (from Tauri env in prod, `.data` in dev), SQLite URI, `AUTH_REQUIRED=False` default. |
| `fastapi/app/core/db.py` | SQLite engine with WAL/FK/busy_timeout pragmas; SQL logging in dev only. |
| `fastapi/app/prestart.py` | Dev: `alembic upgrade head`; frozen (PyInstaller) builds: `SQLModel.metadata.create_all` — no alembic dependency in prod. |
| `fastapi/build.py` | PyInstaller driver: computes Rust target triple, renames binary to `fastapi-server-<triple>` in `tauri/binaries/`. |
| `fastapi/specs/fastapi-server.spec` | One-file PyInstaller spec; hiddenimports for uvicorn/sqlmodel/pydantic; bundles alembic dir. |
| `Makefile` | All workflows: `make dev` (Tauri with `TAURI_CONFIG='{"bundle":{"externalBin":[]}}'` so dev never needs the binary), `make fastapi`, `make package-backend`, `make generate-client`. |
| `docs/IPC.md` + `docs/data-management.md` | Excellent written rationale for the communication matrix and DB location rules. |

## Patterns to adopt

- **Dev skips the sidecar entirely** (`TAURI_CONFIG` emptying `externalBin`, separate `make fastapi`): hot-reloading Python without rebuilding PyInstaller on every change.
- **Config-by-env to the sidecar** (DATA_DIR/HOST/PORT injected at spawn): zero config files shipped; Python side stays environment-agnostic.
- **Health-gate before UI** (`wait_for_backend`): never render a UI that races the backend; fail loudly after timeout.
- **Graceful kill ladder**: SIGTERM + 2 s poll, then SIGKILL; `taskkill /T` on Windows for the process tree.
- **SQLite pragmas on connect** (WAL/FK/busy_timeout): non-negotiable for a desktop app writing from FastAPI.
- **Migrations dev-only, `create_all` in frozen builds**: keeps the PyInstaller binary lean; schema evolves in dev where alembic is available.
- **Scoped v2 capabilities** (shell spawn allowed for exactly one binary).
- **OpenAPI codegen into both TS and Rust**: Niti can keep just the TS half (see rejects).
- **DB in `app_data_dir()` in prod, repo `.data/` in dev** with the same env-var seam.

## Patterns to reject + why

- **Rust OpenAPI client (`tauri/src/client/`)** — Rust only ever calls the health endpoint; the generated client is ~25 unused modules of maintenance surface. Niti: drop it, keep TS codegen.
- **Hand-rolled HTTP-over-Unix-socket in `window.py`** (string-built request, single 4 KiB `recv`, no chunked/error handling) — brittle. Niti's window/overlay control belongs in Tauri `invoke()` commands from React, not a second RPC hop through Python.
- **Auth scaffolding (login/users/items CRUD, JWT, recover/reset routes)** — dead weight for a local-first single-user CA agent; the repo itself flags password-recovery routes as orphaned. Delete on adoption.
- **Fixed port 1430** — no conflict detection/retry; a second instance or a colliding service bricks startup. Niti should pick a free port in Rust and inject it (same env seam).
- **`upx=True` in the PyInstaller spec** — frequent AV false positives and slower one-file extraction on Windows; leave off.

## Gaps Niti must add (not present in template)

- **WebSocket event stream backend→UI** — template has none (uvicorn[standard] already ships `websockets`, so it's an endpoint + Rust-free addition).
- **Overlay window** — template is single-window 800×600; Niti's transparent always-on-top vision overlay is a normal Tauri v2 second `WebviewWindow` (config or Rust-created) plus per-window capabilities like Jan's.
- **Sidecar log-to-file** in production (template logs to console only; its own FUTURE_WORK lists this).
- **Port collision handling** (see rejects).
- Rename identifier/productName and strip the demo Items/Admin domain.
