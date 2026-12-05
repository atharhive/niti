# ADR-0005: Tauri v2 shell with a Python FastAPI sidecar

Date: 2026-12-04 · Status: accepted

## Context

Niti needs a desktop app that can also spawn/kill a Python backend, show a
transparent overlay window, and never ship client data to any cloud. We
studied `fudanglp/tauri-fastapi-full-stack-template` (verdict: USE — same
architecture, Tauri v2, already wired) and
`dieharders/example-tauri-python-server-sidecar` (spawn/shutdown patterns);
notes in docs/research/.

## Decision

- Tauri v2 + React/TS/Tailwind frontend; Rust stays a thin host.
- The Python backend (FastAPI on 127.0.0.1:8642) is a bundled sidecar
  (`bundle.externalBin`), spawned on setup, health-gated (`/health` with a
  30 s wait), and killed on `RunEvent::Exit`.
- All business logic lives in Python; the shell never grows business logic.

## Consequences

- The UI runs in a plain browser during development (`npm run dev`), so the
  demo can be rehearsed without building Rust.
- The sidecar binary is packaged with PyInstaller on the laptop only
  (docs/DEMO.md); CI never builds Rust or bundles Python.
- The template's auth scaffolding (users/JWT/recovery routes) is deliberately
  dropped — a local-first single-user app has no login.
