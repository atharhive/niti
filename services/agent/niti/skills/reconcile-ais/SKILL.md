---
name: reconcile-ais
description: Reconcile AIS or 26AS figures against Form 16 and the bank statement
allowed_tools: [mail.search, mail.read, pdf.extract, parse.form16, parse.ais, parse.bank, tax.reconcile]
---

# Reconciliation pass

1. Parse all three sources (`parse.form16`, `parse.ais`, `parse.bank`).
2. `tax.reconcile` and walk through each mismatch:
   - salary reported to the AIS vs Form 16 gross salary,
   - TDS per Form 16 vs AIS/26AS totals,
   - savings interest in the AIS vs the bank statement's interest credits,
   - any AIS income never declared to the employer.
3. In your summary, name the field, the two figures, and the likely reason.
   Recommend the question the CA should send the client — do not guess an
   answer on the CA's behalf.
