# ADR-0002: voice (and vision) heavy components are optional extras

Date: 2026-12-04 · Status: accepted

## Context

The brief requires local voice (faster-whisper STT, Piper TTS) and desktop
control (mss, pynput, pyautogui, OpenCV). Two problems:

1. **License:** piper1-gpl is GPL-3.0. Importing it from the core package would
   make the whole app effectively GPL.
2. **Environment:** CI and the dev VPS have no audio stack, no GPU, no display.
   Installing these everywhere makes tests heavy and flaky.

## Decision

- Core install stays light: FastAPI, Pydantic, SQLModel, pdf/openpyxl/reportlab,
  httpx, icalendar. That is all a headless test run needs.
- `pip install -e ".[voice]"` and `".[vision]"` pull the heavy extras on the
  demo laptop only.
- `voice/` and `operators/` code talks to small Protocols (`STTEngine`,
  `TTSEngine`, `InputDriver`, `ScreenCapture`). Tests bind fakes; the real
  adapters import heavy libraries inside their constructors only, so the import
  never happens unless the extra is installed.

## Consequences

- MIT core stays clean of GPL obligations; users who install Piper accept GPL
  for that component themselves.
- `make test` runs green on a 2 GB no-GPU VPS in under ~2 minutes.
- The demo laptop install gains one documented step (`make install-voice`,
  see docs/DEMO.md) which we accept for a hackathon audience of one machine.
