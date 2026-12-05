<p align="center">
  <img src="assets/banner.svg" alt="Niti, the fully local AI agent for CA firms" width="100%">
</p>

<p align="center">
  <a href="https://github.com/atharhive/niti/actions/workflows/ci.yml"><img src="https://img.shields.io/badge/CI-3%20jobs%20green-2ea043?style=flat-square" alt="CI"></a>
  <img src="https://img.shields.io/badge/tests-272%20passing-2ea043?style=flat-square" alt="tests">
  <img src="https://img.shields.io/badge/coverage-92%25-38bdf8?style=flat-square" alt="coverage">
  <img src="https://img.shields.io/badge/python-3.12+-3776ab?style=flat-square&logo=python&logoColor=white" alt="python">
  <img src="https://img.shields.io/badge/FastAPI-sidecar-009688?style=flat-square&logo=fastapi&logoColor=white" alt="fastapi">
  <img src="https://img.shields.io/badge/React_19-TypeScript_5-61dafb?style=flat-square&logo=react&logoColor=black" alt="react">
  <img src="https://img.shields.io/badge/Tauri-v2%20shell-ffc131?style=flat-square&logo=tauri&logoColor=black" alt="tauri">
  <img src="https://img.shields.io/badge/SQLite-storage-003b57?style=flat-square&logo=sqlite&logoColor=white" alt="sqlite">
  <img src="https://img.shields.io/badge/Ollama-qwen3%20%2B%20qwen2.5vl-8b5cf6?style=flat-square" alt="ollama">
  <img src="https://img.shields.io/badge/platform-Linux%20%7C%20Windows%20%7C%20macOS-64748b?style=flat-square" alt="platforms">
  <img src="https://img.shields.io/badge/license-MIT-3fb91f?style=flat-square" alt="license">
</p>

# NITI (नीति)

> *Policy, principle.* A fully local, autonomous AI agent for Chartered Accountant firms in India.

CAs handle the most sensitive data there is: PAN, Form 16, bank statements, AIS, salaries, investments. Most of them can't, or won't, send that to any cloud. So every tax season, juniors still do everything by hand: reading PDFs, matching figures, building sheets, chasing clients, typing entries into Tally.

**Niti runs entirely on the CA's own laptop.** One voice instruction, and it does the whole job: reads the mailbox, parses the documents, reconciles the sources, computes old vs new regime, builds the Excel computation, drafts the follow-up for approval, books the reminder, updates the tracker. And where no API exists, it **looks at the screen and drives TallyPrime itself**, like a human junior. Every risky action stops for the CA's approval, and every action lands in a tamper-proof audit log.

> [!NOTE]
> All AI and all client data stay on `localhost` via Ollama; the only outbound traffic is email the CA explicitly approved. Packaged desktop installers land under **Releases** through the tag pipeline (`.github/workflows/release.yml`).

## How everything works

The agent runs a deterministic loop around a small local model. The model only decides *what to do next* and explains results; every rupee figure comes from tested Python, never from the model (ADR-0004).

```mermaid
flowchart TB
    subgraph SHELL["Tauri v2 shell · React 19 + TypeScript"]
        CMD[Command bar · push-to-talk mic]
        FEED[Live activity feed]
        QUEUE[Approval queue · Approve / Edit / Reject]
        AUD[Audit viewer · Verify integrity]
        OVL[Vision overlay · step captions]
    end

    subgraph SIDE["Python sidecar · FastAPI on 127.0.0.1:8642"]
        API[REST routes]
        WS[WebSocket event bus]
        CORE[Agent core · plan, act, observe, reflect]
        SKILLS[Skills · SKILL.md, selectively injected]
        TOOLS[CA tools · mail, parsers, tax, excel, calendar, outbox, tracker]
        POLICY[Policy engine · config/policy.yaml]
        GATE[Approval gate]
        AUDIT[Hash-chained audit log]
        VOP[Vision operator · checkpoints, kill switch]
        VOICE[faster-whisper STT · Piper TTS]
        STORE[("SQLite · memory, tracker, outbox")]
    end

    OL[Ollama · qwen3:4b text, qwen2.5vl:3b vision]
    SMTP[SMTP relay]
    TALLY[TallyPrime · no API needed]

    CMD -->|instruction or transcript| API
    VOICE --> CMD
    API --> CORE
    CORE -->|live events| WS --> FEED
    CORE <-->|one tool call per turn| TOOLS
    CORE <-->|relevant skills only| SKILLS
    CORE -->|classify every action| POLICY
    POLICY -->|needs approval| GATE --> QUEUE
    GATE -->|decision| CORE
    TOOLS --> AUDIT
    VOP --> AUDIT
    TOOLS <--> STORE
    CORE <-->|localhost:11434| OL
    VOP <-->|screenshots, one action| OL
    VOP -->|validated actions| TALLY
    OVL -.->|overlay events| VOP
    STORE -->|approved drafts only| SMTP
    AUD --> AUDIT
```

> [!IMPORTANT]
> **Safety invariants, enforced by tests, not vibes.**
> - No email leaves without explicit approval; Niti never files anything (policy `forbidden`).
> - Unknown actions fail safe to `needs_approval`.
> - The audit log is a hash chain: editing, reordering, or truncating it makes "Verify integrity" fail.
> - Vision mode has a hard kill switch (Esc x2), an action budget, and Esc-recovery on failed checkpoints.
> - The LLM never does arithmetic; every rupee figure flows parser to deterministic compute.

## What Niti can do

- **Reads the mailbox and the documents.** Searches the local Maildir inbox, finds the client's mail, and parses Form 16, the bank statement, and the AIS PDFs into typed, validated models. The parsers are deterministic and round-trip tested against committed ground truth, so every rupee figure is exact or the parse fails loudly.
- **Reconciles and computes, without model arithmetic.** Cross-checks salary, TDS, savings and FD interest across all three sources and flags each mismatch with the exact amounts and a likely reason. The old vs new regime comparison runs from a versioned rule file (FY2025-26) with slabs, rebate, marginal relief, surcharge, and cess, and every output is stamped **DRAFT FOR CA REVIEW**.
- **Builds the deliverable.** A formatted Excel computation workbook with income heads, deductions, the regime comparison, and mismatches highlighted in red, opened on screen when ready. Follow-ups land in a local `.ics` calendar and the firm's client tracker updates in SQLite.
- **Runs a real agent loop.** Plan, act, observe, reflect: one tool call per turn, skills injected only when relevant to the instruction, invalid tool calls repaired, failures retried with backoff, a hard step budget, and a clean hand-off with "here is what I tried" when stuck. Per-client memory persists across restarts.
- **Listens and speaks.** Push-to-talk speech-to-text via faster-whisper (small, int8) handles English, Hindi, and Hinglish; the transcript is shown for confirmation before anything runs. When the job finishes, Piper speaks a short summary aloud in an Indian English or Hindi voice.
- **Drives software that has no API.** Vision mode screenshots the screen, asks the local qwen2.5vl model for one strict JSON action at a time, validates it against the schema and the policy, executes it, and verifies known screens with template checkpoints. Retries, Esc recovery, and a hard kill switch (Esc x2) are built in; every action is audited with before/after screenshot hashes. TallyPrime today, any legacy desktop app tomorrow.
- **Nothing risky without a human.** A config-driven policy engine classifies every action. Email, vision typing, and financial actions wait in the approval queue with a full preview (the email body, the figures, the planned clicks), and filing is forbidden outright. The audit log is hash-chained, so tampering with any entry, or even reordering or truncating the file, breaks "Verify integrity".
- **Works offline, honestly.** Approved emails queue in the outbox and flush themselves when connectivity returns, idempotently, so nothing is ever sent twice. The status bar shows an offline badge and the outbox count at all times.
- **Picks its own model.** On first launch Niti scans the hardware (CPU, RAM, GPU vendor, VRAM, Apple Silicon unified memory) and recommends the right local model tier, from a 1.7B lite mode up to 8B for best quality, with one-click pulls through Ollama's streaming API. Qwen3 thinking mode stays off for simple steps and on for planning and reconciliation.

Put together, this is the whole afternoon of a junior CA compressed into one instruction, and because every number is deterministic and every risky action is gated, the CA stays in charge of everything that matters.

<details>
<summary><strong>Future scope</strong></summary>

- **GST and TDS workflows**: GSTR-3B preparation, 26AS cross-checks, and TDS 194 deduplication, on the same reconciler and versioned-rule-file pattern the income-tax engine already uses.
- **Real firm mailboxes**: IMAP and SMTP adapters for live mailboxes; the `MailBackend` and `SmtpSender` interfaces already exist, so the agent code does not change.
- **Fine-tuned small models**: training compact models on CA-specific extraction and navigation tasks for higher one-shot reliability on modest hardware.
- **Multi-seat firm deployments**: shared trackers, per-seat allowances, and approval routing across a firm.
- **Free-form GUI driving**: checkpoint discovery instead of fixed templates, letting vision mode improvise through unfamiliar screens with the same approval and kill-switch guarantees.
- **A skill pack format**: so firms can author their own workflows as SKILL.md packs without touching the core.

</details>

## Download and install

Three ways to get Niti running, depending on who you are.

**1. Try it in a browser (2 minutes, no AI needed)**

```bash
git clone https://github.com/atharhive/niti && cd niti
make install                # Python sidecar deps (light core)
make dev                    # FastAPI sidecar on 127.0.0.1:8642
cd apps/desktop && npm install && npm run dev
# open http://localhost:1420
```

The deterministic tools (parse, reconcile, compute, Excel, eval) work without any model installed; the agent loop needs Ollama. Perfect for evaluating the engineering on any machine, including a CI box.

**2. The full experience (voice, vision, Tally)**

```bash
make install
cd services/agent && uv pip install -e ".[voice]" -e ".[vision]"
ollama pull qwen3:4b && ollama pull qwen2.5vl:3b
# voice: piper CLI + voices from rhasspy/piper-voices (see docs/DEMO.md)
# email: set NITI_SMTP_HOST / NITI_SMTP_USER / NITI_SMTP_PASSWORD
make dev & cd apps/desktop && npm run dev
```

**3. Packaged desktop installers**

Push a `v*` tag and `release.yml` builds installers on GitHub's runners (Linux, Windows, macOS), PyInstaller-bundles the sidecar, and attaches them to the GitHub Release. First run of the installer: point Niti at your local Ollama and pull the two models.

> [!TIP]
> Everything heavy is an optional extra (`[voice]`, `[vision]`). The core install stays light, and the test suite runs green on a 2 GB no-GPU box with zero models, zero network, zero display.

| Requirement | Minimum | Notes |
|---|---|---|
| Python | 3.12+ | `uv` or `pip` both fine |
| Node | 22+ | desktop UI |
| RAM | 16 GB for the full agent | smaller models exist for weaker machines (lite tier) |
| GPU | none required | qwen3:4b runs on CPU; VRAM just makes it faster |
| Ollama | any recent | `qwen3:4b` text, `qwen2.5vl:3b` vision |

## Measured evidence

Not just a claim: the eval harness runs 20 synthetic clients (obviously fake PANs, planted mismatches, committed ground truth) and scores the pipeline.

| Metric | Result |
|---|---|
| Clients processed | **20** |
| Planted mismatches caught | **5/5** (precision and recall 100%) |
| Parser fields exactly matching ground truth | **100%** |
| Pipeline time per client | **~0.2 s** vs ~45 min manually |
| Backend test suite | **272 passing, mypy strict clean, 92% coverage** |
| Frontend | **13 vitest tests, tsc clean** |

<details>
<summary><strong>How the numbers were measured</strong></summary>

`eval/run_eval.py` parses every client's three PDFs with the real parsers, reconciles with the real engine, and compares against `truth.json` generated with a fixed seed (2026). The run in `eval/report.md` executed on a 2 GB no-GPU VPS: no model, no GPU, no network. The ~45 min figure is the commonly cited manual baseline for a junior doing the same job; treat it as a user-supplied comparison, not a measurement. Regenerate anytime: `make eval`.

</details>

## Known limitations

> [!WARNING]
> **Honest state, as of this build.** Read this before you rely on Niti.

- **Laptop-only steps, documented in `docs/DEMO.md`, not yet exercised in CI:** Ollama model pulls, the Tauri/Rust build, real-Tally vision rehearsal (the rehearsal runner ships with a 9/10 pass gate), Piper voice setup, SMTP relay configuration, and the three Tally checkpoint screenshots. These need a real display, GPU, or desktop apps, which the build machine has none of.
- **The release installer pipeline is template-grade** until its first real run; expect one pass of tweaks on the PyInstaller sidecar step.
- **Tax rules are draft-for-CA-review by design** (ADR-0003): the FY2025-26 slabs, rebate, surcharge, and cess are encoded with section references and every output is labelled "DRAFT FOR CA REVIEW". A CA must verify before filing; Niti never files.
- **The agent's model-quality ceiling is qwen3:4b.** The loop is deterministic and self-correcting (invalid calls repaired, failures retried, budget enforced), but a 4B model will sometimes need a nudge. The tier system picks 8B on capable machines.
- **Vision mode is scripted flows, not free-form GUI driving.** It navigates known screens with checkpoints; it does not improvise through unfamiliar UI (see Future scope).

## Documentation

<details>
<summary><strong>Repository layout</strong></summary>

```
apps/desktop/               Tauri v2 + React 19 + TypeScript shell
  src/features/             command, feed, approvals, clients, audit, onboarding, status
  src-tauri/                thin Rust host: spawn sidecar, health gate, kill on exit
services/agent/             Python FastAPI sidecar (the brain)
  niti/core/                agent loop, event bus, skills loader
  niti/tools/               mail, parsers, tax, excel, calendar, outbox, registry
  niti/operators/           vision operator: actions, driver, real laptop adapters
  niti/llm/                 hardware scan, model tiers, Ollama client, VRAM swap
  niti/voice/  approvals/  audit/  storage/  api/  eval/
  tests/                    272 tests: unit + integration, all fakes, no network
config/                     models.yaml, policy.yaml, tax_rules/FY2025-26.yaml
data/samples/               20 synthetic clients + ground truth (byte-deterministic)
eval/                       harness + report.md
scripts/                    generator, rehearsal runner
docs/                       ARCHITECTURE, DEMO runbook, research notes, ADRs
```

</details>

<details>
<summary><strong>Research notes (reverse-engineered, adopt/reject reasoning)</strong></summary>

Six repos studied before writing our own code, notes in `docs/research/`:

- `bytedance/UI-TARS-desktop` (Apache-2.0) — the GUI agent operator loop, studied deepest; its top patterns (normalized coordinates, errors fed back, single-action JSON) are exactly what our operator implements
- `fudanglp/tauri-fastapi-full-stack-template` (MIT) — verdict USE, same architecture; we built the same shape ourselves
- `dieharders/example-tauri-python-server-sidecar` — sidecar spawn, health gate, shutdown
- `janhq/jan` (Apache-2.0 at HEAD) — local-model desktop UX, download progress, engine lifecycle
- `openclaw/openclaw` (MIT) — skills-as-markdown, selective injection, approval floors
- `NousResearch/hermes-agent` (MIT) — SKILL.md format, approval model, memory layers

No code copied; patterns re-implemented in our own structure. AGPL/GPL components (Piper) are optional extras, never in the core (ADR-0002).

</details>

<details>
<summary><strong>Architecture decisions (ADRs)</strong></summary>

1. [ADR-0001](docs/decisions/ADR-0001-mit-license.md) — MIT license, copyleft kept out of core
2. [ADR-0002](docs/decisions/ADR-0002-voice-extras-are-optional.md) — voice/vision heavy components are optional extras
3. [ADR-0003](docs/decisions/ADR-0003-tax-rules-as-versioned-data.md) — tax rules are versioned data, not code
4. [ADR-0004](docs/decisions/ADR-0004-no-llm-arithmetic.md) — the LLM never does arithmetic
5. [ADR-0005](docs/decisions/ADR-0005-tauri-sidecar-shell.md) — Tauri v2 shell with a Python sidecar
6. [ADR-0006](docs/decisions/ADR-0006-vision-flow-approval-scope.md) — vision flows approved once, as a flow

</details>

<details>
<summary><strong>Development and verification</strong></summary>

```bash
make test        # 272 tests, fully mocked: no model, no GPU, no network
make lint        # ruff check + format
make typecheck   # mypy --strict over the whole niti package
make coverage    # pytest with coverage (gate: 85%)
make samples     # regenerate the synthetic clients (seed 2026)
make eval        # rerun the evaluation harness
cd apps/desktop && npm run test && npx tsc --noEmit   # frontend
```

CI (`.github/workflows/ci.yml`) runs three jobs on every push: the Python suite, a samples-reproducibility diff (the generator is byte-deterministic), and the frontend checks.

</details>

## Inspired by

- [bytedance/UI-TARS-desktop](https://github.com/bytedance/UI-TARS-desktop) (Apache-2.0) — GUI agent operator patterns
- [openclaw/openclaw](https://github.com/openclaw/openclaw) (MIT) — skills-as-markdown with selective injection
- [NousResearch/hermes-agent](https://github.com/NousResearch/hermes-agent) (MIT) — approval model and skills format
- [janhq/jan](https://github.com/janhq/jan) (Apache-2.0) — local-model desktop UX
- [fudanglp/tauri-fastapi-full-stack-template](https://github.com/fudanglp/tauri-fastapi-full-stack-template) (MIT) and [dieharders/example-tauri-python-server-sidecar](https://github.com/dieharders/example-tauri-python-server-sidecar) — Tauri + Python sidecar wiring

Patterns only, no code copied; per-repo license notes live in `docs/research/`.

## License

MIT — see [LICENSE](LICENSE). Piper (voice extra) is GPL-3.0 and stays optional and separately installed (ADR-0002).
