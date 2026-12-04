# ADR-0006: vision flows are approved once, as a flow

Date: 2026-12-04 · Status: accepted

## Context

F8 has Niti drive Tally through dozens of small actions (click, type, save).
Policy classifies every vision action as `needs_approval`. Asking the CA to
approve 30 individual clicks would make the demo unbearable and add no real
safety — the CA's decision point is *whether Niti may operate Tally at all*,
plus the exact figures being entered (which the approval preview shows).

## Decision

- The approval queue shows the **whole scripted flow** (sub-goals + the
  figures to be typed) before it starts. One approval covers the run:
  `config/policy.yaml` -> `overrides.vision_flow_approval_scope: "flow"`.
- `run_flow(approved=False)` refuses without touching the screen (tested).
- Invariants that do NOT soften under flow-level approval:
  - the kill switch (Esc x2) stops instantly, mid-action,
  - a hard action budget caps every run,
  - every action is audited with before/after screenshot hashes,
  - checkpoint failure -> Esc recovery -> hand-off, never silent continuation.

## Consequences

- The demo stays watchable while every risky surface remains gated.
- A future "surgical" mode (per-action approval) can reuse the same queue by
  switching the override to `action` — the loop already consults it once.
