---
name: client-followup
description: Draft a follow-up or clarification email to a client and book the reminder
allowed_tools: [outbox.queue_email, calendar.add_event, tracker.update]
---

# Client follow-up

1. Write the email body yourself in plain, polite English. Keep amounts
   exactly as they appear in tool results — never re-derive a figure.
2. `outbox.queue_email` with the draft. The CA reviews and approves; Niti
   never sends directly and never bypasses the outbox.
3. If the CA asked for a reminder, `calendar.add_event` a follow-up with a
   clear title like "Follow up: Sharma Form 16 clarification".
4. `tracker.update` so the pending item is visible in the client list.
