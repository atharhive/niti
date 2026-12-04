---
name: tally-entry
description: Enter a ledger or voucher in Tally by driving the screen with vision mode
allowed_tools: [vision.run_flow, vision.screenshot, vision.act, tracker.update]
---

# Tally entry (vision mode)

Vision mode is pre-approved as ONE scripted flow per run (ADR-0006).
The operator handles *where* to click; you supply the sub-goal sequence and
the validated figures. Amounts come from tool results only — never retype a
figure the model "remembers".

Scripted sub-goals for creating a ledger:

1. Open TallyPrime and reach the Gateway of Tally.
2. Navigate: Create -> Ledger.
3. Fill the ledger name, group, and opening balance exactly as given.
4. Save (Enter/Y), then verify the ledger list shows the new entry.
5. Report the checkpoint result; if a checkpoint fails twice, stop and hand
   back to the CA with what you tried.

Kill switch: the CA presses Esc twice at any time. Every action is audited
with before/after screenshot hashes.
