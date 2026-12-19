# ADR-0008: safe multi-root client PDF vault and dual-mode Tally auto-fill

Date: 2026-12-20 · Status: accepted

## Context

The initial submission restricted PDF parsing strictly to `data/samples/` and
called `rehearsal_runner.py --navigation-only`, stopping on a blank Tally form
outside `AsyncApprovalGate`.

## Decision

- Maintain `data/samples/` as read-only presets and add
  `data/local/clients/<client_id>/docs/` tracked in SQLModel (`ClientRecord` /
  `ClientDocument`). Enforce strict slug validation, symlink-safe canonical path
  checks, `%PDF-` magic headers, 25 MB upload caps, password-protected PDF
  handling (passwords never logged or persisted), scanned PDF detection, and
  multi-page bank table merging.
- Replace unapproved `--navigation-only` Tally triggering with dual-mode
  authenticated flows under `needs_approval` policy:
  1. `tally.create_ledger` — deterministic `<ENVELOPE>` XML generation
     (`niti/tools/tally_xml.py`) targeting loopback `http://127.0.0.1:9000` or
     saving `<client_id>_tally_import.xml`.
  2. `vision.run_tally_ledger` — full keyboard-first `fill-save` scripted flow
     (`niti/operators/tally_flow.py`) using only validated tool outputs
     (ADR-0004) with `per_subgoal_max_actions` progress tracking.
