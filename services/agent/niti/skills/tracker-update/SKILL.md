---
name: tracker-update
description: Update the firm's client tracker status and pending items
allowed_tools: [tracker.update]
---

# Tracker update

1. Set a precise status (`itr_drafted`, `awaiting_documents`,
   `itr_reviewed`, `filed_by_ca`, ...).
2. List pending items as short strings the CA can scan at a glance.
3. Run `tracker.update` once at the end of the job — not after every step.
