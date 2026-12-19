# ADR-0007: zero-egress offline boundary and strict provenance badges

Date: 2026-12-20 · Status: accepted

## Context

Judges flagged two trust gaps in the initial submission:
1. `GET /status` polled every 2 seconds opened an outbound TCP socket to
   `1.1.1.1:53` while the UI claimed Niti was fully offline.
2. The UI badged all non-error `tool_result` and `job_done` events (including
   free-form LLM prose and `pdf.extract`) as `"Verified Math"`.

## Decision

- Remove all third-party network probes. `niti/security/egress.py` provides a
  passive `passive_connectivity()` predicate returning `False` (air-gapped)
  unless `NITI_ALLOW_OUTBOUND=1` and `NITI_SMTP_HOST` are explicitly configured.
- Lock Tauri's WebView CSP to `127.0.0.1:8642` / `ws://127.0.0.1:8642`.
- Carry explicit `provenance` metadata on every `StepEvent`:
  - `deterministic_math` (passing `tax.compute`, `tax.reconcile`,
    `excel.build_computation`) -> `"Verified Math"`.
  - `deterministic_tool` (other passing tools) -> `"Tool Output"`.
  - `ai_summary_grounded` / `ai_summary_unverified` (`plan`, `job_done`) ->
    checked by `niti/core/grounding.py` against tool outputs; never badged
    `"Verified Math"`.
