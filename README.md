# NITI (नीति)

**A fully local, autonomous AI agent for Chartered Accountant firms in India.**

> *"Open-source models are getting smaller and better every month. Soon every laptop will run a capable agent. Niti is the private AI staff for the professions that can never use the cloud, and it can operate any software on your computer, even software that was never built for AI."*

- **Local-first:** runs entirely on the CA's own laptop via [Ollama](https://ollama.com). No client data (PAN, Form 16, bank statements, AIS) ever leaves the machine.
- **Autonomous:** one voice instruction, and Niti plans and executes the whole job — find documents, extract figures, reconcile sources, compute tax, build the Excel computation, draft the follow-up email, update the tracker.
- **Operates any software:** where no API exists (TallyPrime), Niti looks at the screen with a local vision model and drives the mouse and keyboard itself, like a human junior.
- **Human-in-the-loop:** every risky action (email, filing, vision typing) stops for the CA's approval. Every action lands in a tamper-proof, hash-chained audit log.
- **Offline-first:** approved emails queue in an outbox and send only when connectivity returns.

## Status

Built for the hackathon (submissions close **6 Dec 2026**). Current state:

- **Python sidecar** (`services/agent`): 266 tests green, mypy `--strict` clean,
  93% coverage. Deterministic parsers, reconciliation, FY2025-26 regime
  comparison, Excel computation builder, agent loop (plan -> act -> observe ->
  reflect) with retries/repair/budget/approvals, policy engine, hash-chained
  audit log, offline outbox, voice routing, and the vision operator (runs on
  fakes anywhere; real adapters on the laptop).
- **Desktop UI** (`apps/desktop`): React + TS + Tailwind, 13 vitest tests,
  live feed over WebSocket, approval queue, clients, audit viewer with
  "Verify integrity", status bar with the offline badge.
- **Evidence** (`eval/report.md`): 20 synthetic clients, 5/5 planted
  mismatches caught, 100% parser fields exact, ~0.2 s per client on the
  deterministic pipeline vs ~45 min manually.
- **Docs**: `docs/ARCHITECTURE.md`, six reverse-engineering notes
  (`docs/research/`), six ADRs (`docs/decisions/`), and the laptop runbook
  `docs/DEMO.md` (rehearsal gate: 9/10 vision runs before the stage).

Laptop-only steps (Ollama models, Tauri build, real Tally rehearsal) are in
`docs/DEMO.md` — they are never run on CI or the dev VPS.

## Repository layout

```
apps/desktop/     Tauri v2 + React + TypeScript shell (the stage: feed, approvals, overlay)
services/agent/   Python FastAPI sidecar (the brain: agent loop, tools, policy, audit)
config/           models.yaml · policy.yaml · tax_rules/FY2025-26.yaml
data/samples/     20 synthetic clients (obviously fake) + ground truth
eval/             accuracy/speed harness + report
scripts/          synthetic data generator, vision rehearsal runner
docs/             architecture, research notes, ADRs, DEMO.md
```

## Development

```bash
make install     # Python venv (light core; voice/vision are separate extras)
make test        # fast, fully mocked suite — runs anywhere, no model needed
make lint typecheck
make samples     # regenerate the synthetic clients
```

Heavy steps (Ollama model pulls, Tauri build, vision rehearsal) run on the demo
laptop — see `docs/DEMO.md`.

## Inspired by

- [bytedance/UI-TARS-desktop](https://github.com/bytedance/UI-TARS-desktop) (Apache-2.0) — GUI agent operator loop design
- [openclaw/openclaw](https://github.com/openclaw/openclaw) — skills-as-markdown with selective injection
- [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) — approval model, skills format, local-model operations
- [janhq/jan](https://github.com/janhq/jan) — local-model desktop UX patterns
- [fudangfp/tauri-fastapi-full-stack-template](https://github.com/fudanglp/tauri-fastapi-full-stack-template) and [dieharders/example-tauri-python-server-sidecar](https://github.com/dieharders/example-tauri-python-server-sidecar) — Tauri + Python sidecar wiring

Research notes with adopt/reject reasoning: `docs/research/`.

## License

MIT (see `LICENSE`). Optional voice extras pull GPL-3.0 components (Piper) — kept
out of the core install; see ADR-0002.
