# ADR-0001: MIT license for the Niti repo

Date: 2026-12-04 · Status: accepted

## Context

Niti is a hackathon entry that pitches open-source local AI. It embeds or calls
several third-party components with different licenses (Ollama, Piper, UI-TARS
patterns, Tauri). We must pick a top-level license now so every file we write
has a clear basis from commit one.

## Decision

MIT for all first-party code (`LICENSE`). Copyleft components stay optional
and separately installed (see ADR-0002), and every studied repo is credited in
the README under "Inspired by" with its license noted in `docs/research/`.

## Consequences

- Anyone (including judges) can clone and run the project without legal friction.
- GPL-3.0 Piper must never be imported by the core package — only by the
  `[voice]` extra at runtime, on the user's machine.
- Apache-2.0 UI-TARS-desktop ideas are re-implemented, not copied; their
  NOTICE obligations are met by credit + license note, which MIT allows.
