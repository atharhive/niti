---
name: itr-prep
description: Prepare an ITR computation for a salaried client from Form 16, AIS and the bank statement
allowed_tools: [mail.search, mail.read, pdf.extract, parse.form16, parse.ais, parse.bank, tax.reconcile, tax.compute, excel.build_computation, outbox.queue_email, calendar.add_event, tracker.update]
---

# ITR preparation (salaried client)

Work in this order and stop for approval where marked:

1. `mail.search` for the client's emails; `mail.read` the ones carrying
   **Form 16**, the **bank statement**, and the **AIS** downloads.
2. `pdf.extract` each attachment, then `parse.form16`, `parse.ais`,
   `parse.bank` to get typed figures. Never type a rupee figure by hand —
   every number must come from a parser result.
3. `tax.reconcile` the three sources. Report every mismatch to the CA in your
   summary, with the exact amounts.
4. `tax.compute` the old vs new regime comparison and explain which is
   cheaper and by how much.
5. `excel.build_computation` the computation workbook (it opens on screen).
6. Draft a clarification email if any mismatch needs the client's answer, and
   `outbox.queue_email` it — **approval required**, nothing sends directly.
7. `calendar.add_event` a follow-up if the CA asked for one.
8. `tracker.update` the client's status at the end.

If a document is missing, say so plainly and continue with what exists.
