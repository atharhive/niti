# Niti Architecture

Status: v1 — written before implementation starts, refined after the research
notes in `docs/research/` landed. When this document and the code disagree, the
code wins and this document gets fixed in the same commit.

## The shape

```
┌──────────────────────────── Tauri v2 desktop shell ────────────────────────────┐
│  React + TypeScript + Vite + Tailwind + shadcn/ui                               │
│  Onboarding · Command bar · Live feed · Approvals · Clients · Audit · Settings │
│  + Vision overlay window (transparent, always-on-top)                           │
└───────────────▲──────────────────────────────────────────────▲─────────────────┘
                │ HTTP (REST)                                   │ WebSocket (events)
┌───────────────┴──────────────── Python sidecar (FastAPI) ─────┴─────────────────┐
│  api/        routes + ws event bus                                              │
│  core/       agent loop · planner · step budget · error recovery · policy       │
│  skills/     SKILL.md files (lazy-loaded)                                       │
│  tools/      mail · pdf · parsers · tax · excel · calendar · outbox · tracker    │
│  operators/  vision operator: screenshot → VLM → validate → act → checkpoint    │
│  llm/        Ollama client · model registry · hardware detection · VRAM swap     │
│  voice/      faster-whisper STT · Piper TTS   (optional extras)                  │
│  approvals/  queue + policy engine          audit/  hash-chained log             │
│  storage/    SQLite (SQLModel) · per-client memory · migrations                 │
└───────────────▲─────────────────────────────────────────────────────────────────┘
                │ localhost:11434
          ┌─────┴─────┐
          │  Ollama   │  qwen3:{1.7b|4b|8b} · qwen2.5vl:3b
          └───────────┘
```

## Invariants (the rules that hold everywhere)

1. **Local-only.** All AI and data live on localhost. The only outbound traffic
   is approved emails from the outbox, sent via an SMTP adapter behind an
   interface.
2. **No LLM arithmetic.** Every number a CA could rely on comes from a
   deterministic, tested Python function. The model decides *what* to compute
   and explains results; `tax.compute` and `tax.reconcile` are pure functions
   over a versioned rule file (`config/tax_rules/FY2025-26.yaml`).
3. **Nothing risky without a human.** `approvals.policy.classify()` gates every
   action against `config/policy.yaml`: unknown actions default to
   `needs_approval` (fail safe). Email, vision typing, financial actions stop
   for the CA. Filing is forbidden outright.
4. **Tamper-evident history.** Every action lands in an append-only audit log
   where each entry hashes the previous entry. `verify_chain()` re-checks the
   whole chain and the UI exposes it.
5. **Everything heavy is behind an interface.** Ollama, SMTP, IMAP, Whisper,
   Piper, screen capture, mouse/keyboard: each has a small Protocol + a fake
   for tests. CI proves the whole agent runs on machines with no model, no
   GPU, no display, no network.
6. **Skills are data, not code.** `skills/<name>/SKILL.md` with YAML frontmatter
   (name, description, allowed tools). Only relevant skills are injected into
   the model's context — the same pattern as Hermes/OpenClaw.

## Module map (services/agent/niti)

| Module | Owns | Never touches |
|---|---|---|
| `llm/` | hardware detection, model registry, Ollama HTTP client, VRAM swap | business logic |
| `core/` | the plan→act→observe→reflect loop, step budget, tool-call repair, event bus | files, network |
| `tools/` | mail, pdf, parsers, tax, excel, calendar, outbox, tracker | the LLM |
| `approvals/` | policy engine, approval queue | executing actions |
| `audit/` | hash-chained log | everything else |
| `operators/` | vision operator: screenshots, action schema, checkpoints, input driver | the LLM directly (gets one action at a time) |
| `voice/` | STT/TTS behind protocols | anything except transcripts/audio |
| `storage/` | SQLModel tables, per-client memory | policy decisions |
| `api/` | FastAPI routes + WebSocket event stream | business rules |

## Data flow for the demo job

1. CA speaks → transcript (voice/) → command (api/) → agent loop starts (core/).
2. Planner injects `skills/itr-prep/SKILL.md` + client memory, produces a step plan.
3. Loop executes tools one at a time: mail.search → pdf.extract → parse_form16 /
   parse_ais / parse_bank → tax.reconcile → tax.compute → excel.build_computation
   → outbox.queue_email (approval pause) → calendar.add_event → tracker.update.
4. Every step: event bus → WebSocket → live feed. Every action: audit chain.
5. Approval queue releases the email to the outbox; connectivity watcher sends it
   when the network returns (idempotent, stable message IDs).

## What is deliberately NOT here

- Chat-channel plumbing, cloud sync, accounts/auth — the demo is one laptop.
- A second model provider. Ollama is the runtime; the client is thin and
  replaceable, but we do not abstract over providers we cannot test.
- Real client data anywhere in the repo. `data/samples/` is synthetic and
  obviously fake; the generator (`scripts/generate_synthetic_clients.py`) is
  the only thing that ever creates it.
