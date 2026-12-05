"""PyInstaller entry point for the packaged desktop sidecar (release builds).

The Tauri shell spawns this binary with a "serve" argument and health-gates
127.0.0.1:8642/health before showing the UI (docs/DEMO.md, ADR-0005).
"""

from __future__ import annotations

import sys


def main(argv: list[str] | None = None) -> int:
    if argv is None:
        argv = sys.argv[1:]
    if argv and argv[0] not in {"serve", ""}:
        print(f"unknown mode {argv[0]!r}; expected 'serve'", file=sys.stderr)
        return 2

    import uvicorn

    from niti.api.app import build_default_app

    uvicorn.run(build_default_app(), host="127.0.0.1", port=8642, log_level="info")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
