---
name: tally-entry
description: Enter a ledger or voucher in Tally via local XML gateway or vision mode fill-and-save
allowed_tools: [tally.create_ledger, vision.run_tally_ledger, tax.reconcile, tax.compute, tracker.update]
---

# Tally entry (dual-mode: local XML + vision mode)

Tally ledger creation is ALWAYS gated behind authenticated Partner PIN approval
(ADR-0006). Amounts come strictly from deterministic tool results — never retype
a figure the model "remembers" (ADR-0004).

Two supported modes:

1. **XML mode (`tally.create_ledger`)** — builds a valid TallyPrime `<ENVELOPE>`
   XML payload using only validated rupee figures, posts to local loopback
   `http://127.0.0.1:9000` when enabled, or saves `<client_id>_tally_import.xml`
   for one-click import.
2. **Vision mode (`vision.run_tally_ledger`)** — executes the complete scripted
   flow (`gateway` -> `create-ledger` -> `fill-save`), typing Name, Group, and
   Opening Balance, saving with `Ctrl+A` / `Y`, and checking `ledger_list.png`.

Kill switch: the CA presses Esc twice at any time. Every action is audited with
before/after screenshot hashes (vision) or XML SHA-256 (XML mode).
