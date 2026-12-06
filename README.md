<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-light.svg">
    <img src="docs/assets/hero-light.svg" alt="Niti: Policy and Principle. Local AI for Indian Chartered Accountants." width="100%">
  </picture>
</p>

<h3 align="center"><strong>Private, local-first AI assistance for Indian CA firms.</strong></h3>

<p align="center">
  Turn tax documents into reviewable draft work, keep inference on your own machine, and operate configured desktop workflows such as TallyPrime.
</p>

<p align="center">
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-v2-1f2937?style=flat-square&logo=tauri&logoColor=d4a352" alt="Tauri v2"></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-1f2937?style=flat-square&logo=react&logoColor=61dafb" alt="React 19"></a>
  <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-127.0.0.1%3A8642-1f2937?style=flat-square&logo=fastapi&logoColor=32b888" alt="FastAPI"></a>
  <a href="https://ollama.com/"><img src="https://img.shields.io/badge/Ollama-local%20inference-1f2937?style=flat-square" alt="Ollama"></a>
  <img src="https://img.shields.io/badge/Python-3.12%2B-1f2937?style=flat-square&logo=python&logoColor=3776ab" alt="Python 3.12+">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-136f50?style=flat-square" alt="MIT License"></a>
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> &middot;
  <a href="#architecture">Architecture</a> &middot;
  <a href="#capabilities">Capabilities</a> &middot;
  <a href="#project-status">Project status</a>
</p>

---

# Niti (नीति)

**Niti is a local AI workbench for Indian CA firms.** It turns tax documents into reviewable draft computations and can operate configured desktop workflows such as TallyPrime, while keeping model inference and client-document processing on the firm's own machine.

A CA's daily work can involve PANs, Form 16s, bank statements, AIS/26AS data, salaries, and investments. Niti is designed to help with the repeatable work around those records: find documents, extract figures, compare sources, prepare a draft computation, build a workbook, update a tracker, and stage follow-up for review.

The local model plans and chooses tools. Deterministic Python code computes rupee amounts. The CA reviews drafts and controls actions that require approval.

> [!NOTE]
> Niti is open source and this repository is public. Model inference and client-document processing use local Ollama by default. Network access is needed to download models and may be used for connectivity checks or sending email through a configured relay after CA approval.

## Architecture

The desktop shell presents the workflow. A loopback FastAPI sidecar coordinates the agent, deterministic CA tools, local storage, policy checks, and Ollama. The data path carries parsed evidence into reconciliation and computation; the control path streams events, checks permissions, and waits for human decisions.

```mermaid
flowchart TB
    subgraph UI["Presentation layer · Tauri v2 · React 19 · TypeScript"]
        CMD["Command bar · typed instruction"]
        FEED["Activity feed · streamed events"]
        APPROVAL_UI["Approval queue · review / edit / decide"]
        CLIENT_UI["Client tracker · pending items"]
        AUDIT_UI["Audit viewer · chain verification"]
        VISION_UI["Vision overlay · action and checkpoint"]
    end

    subgraph APP["Local application boundary · 127.0.0.1:8642"]
        API["FastAPI · commands / status / approvals"]
        BUS["WebSocket event bus"]
        AGENT["Agent loop · plan → act → observe → reflect"]
        SKILLS["Skill loader · selected SKILL.md"]
        TOOLS["Typed tool registry"]
        POLICY["Policy classifier · auto / approval / forbidden"]
        GATE["Human decision gate"]
        AUDIT["Append-only SHA-256 audit chain"]
        VISION["Vision state machine · one action per screenshot"]
    end

    subgraph DATA["Local data plane"]
        MAIL["Maildir and selected PDF sources"]
        PDF["PDF text and table extraction"]
        PARSERS["Typed Form 16 / AIS / bank parsers"]
        RECON["Source reconciliation · mismatch evidence"]
        TAX["Pure Python tax engine · versioned YAML rules"]
        XLSX["XLSX computation · draft for CA review"]
        SQLITE[("SQLite · client memory / tracker / outbox")]
        ICAL["Local iCalendar (.ics)"]
    end

    subgraph RUNTIME["Local model and device runtime"]
        HARDWARE["Hardware detection · model recommendation"]
        OLLAMA["Ollama · qwen3 text model"]
        VLM["Ollama · qwen2.5vl vision model"]
        VRAM["Model lifecycle · VRAM swap"]
        DRIVER["Screen capture · validated input driver"]
    end

    REVIEWER["CA / reviewer"]
    TALLY["TallyPrime · configured desktop workflow"]
    SMTP["Configured SMTP relay"]

    CMD --> API
    API --> AGENT
    AGENT <--> SKILLS
    AGENT <-->|plan and tool selection| OLLAMA
    AGENT -->|typed invocation| TOOLS
    TOOLS --> POLICY
    POLICY -->|approval required| GATE
    GATE <--> APPROVAL_UI
    REVIEWER --> APPROVAL_UI
    AGENT --> BUS --> FEED
    TOOLS --> MAIL --> PDF --> PARSERS --> RECON --> TAX --> XLSX
    PARSERS --> SQLITE
    RECON --> SQLITE
    TAX --> SQLITE
    TOOLS <--> SQLITE
    TOOLS --> ICAL
    TOOLS --> AUDIT
    VISION --> AUDIT
    AUDIT_UI --> AUDIT
    AGENT --> VISION
    VISION <-->|screenshot and one action| VLM
    VISION --> DRIVER --> TALLY
    VISION_UI -.-> VISION
    HARDWARE --> VRAM
    VRAM --> OLLAMA
    VRAM --> VLM
    SQLITE -->|approved messages only| SMTP
```

## Capabilities

| Capability | What it does | Current scope |
|---|---|---|
| Document extraction | Processes the bundled synthetic office's Maildir data, extracts PDF text/tables, and parses Form 16, AIS, and bank records into validated models. | Deterministic parsers; current API confines PDF access to synthetic sample files. Importing arbitrary client documents is not enabled yet. |
| Reconciliation and tax drafts | Compares salary, TDS, interest, and other income across sources; computes old/new regime estimates from versioned FY2025-26 rules. | Python arithmetic, never model arithmetic. Results are drafts; Niti does not file returns. |
| Workbook and client workflow | Builds a formatted Excel computation, highlights discrepancies, updates a local tracker, and writes reminders to `.ics`. | Output is local and intended for CA review. |
| Agent runtime | Plans work, calls typed tools one at a time, observes results, retries failures, repairs invalid calls, and hands off when its step budget is reached. | Selective `SKILL.md` injection and per-client SQLite memory. |
| Voice adapters | Optional local speech-to-text and text-to-speech components for English, Hindi, and Hinglish. | Adapter code exists; live microphone capture and end-to-end UI wiring are incomplete. |
| Desktop vision | Uses a local vision model to inspect a screen and execute one validated action before checking a known screen. | Scripted flows, checkpoints, retries, Esc recovery, and audit hashes; real Tally operation needs laptop verification. |
| Approval and audit | Stages outbound email for CA review, applies policy to tool calls, and records events in a hash-linked audit log. | SMTP must be configured; consequential actions remain reviewable. |
| Offline outbox | Queues approved drafts locally and supports idempotent flushing through the API. | A background reconnect watcher is not yet implemented. |
| Hardware-aware models | Scans hardware, recommends a model tier, supports Ollama pull progress, and swaps text/vision models to manage VRAM. | Recommendation API and model client exist; onboarding install controls are incomplete. |

<details>
<summary><strong>Future scope</strong></summary>

Potential directions include GST and TDS workflows, IMAP support for firm mailboxes, CA-specific tuning of compact models, multi-seat practice deployments, richer app-agnostic desktop navigation, and shareable skill packs. These are roadmap ideas, not current capabilities.

</details>

## Quickstart

The browser UI and Python sidecar are the fastest way to explore the repository. A bundled Sharma synthetic workflow runs without an AI model; current document tools are restricted to the bundled sample office. Model-backed agent tasks require Ollama.

### Prerequisites

- Python 3.12 or newer
- [`uv`](https://docs.astral.sh/uv/getting-started/installation/)
- Node.js 22 or newer with npm
- Ollama only for model-backed agent tasks

### 1. Clone and install

```bash
git clone https://github.com/atharhive/niti.git
cd niti
make install
```

### 2. Start the API

Open terminal 1 in the repository root:

```bash
make dev
```

The sidecar binds to `127.0.0.1:8642`. Check readiness:

```bash
curl http://127.0.0.1:8642/health
```

Expected response: `{"status":"ok"}`.

### 3. Start the web UI

Open terminal 2 in the repository root:

```bash
cd apps/desktop
npm ci
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:1420`. Keep both terminals running. The **Run Sharma sample (no model)** button exercises deterministic processing on synthetic documents.

### 4. Enable model-backed tasks (optional)

Install and start [Ollama](https://ollama.com), then download the local demo models:

```bash
ollama pull qwen3:4b
ollama pull qwen2.5vl:3b
```

Niti uses Ollama at `http://localhost:11434`. Model downloads require network access; inference runs through the local Ollama service.

### Optional voice and vision dependencies

On a computer with audio devices or a desktop display, install the optional adapters:

```bash
cd services/agent
uv pip install -e '.[voice,vision]'
```

Piper is GPL-3.0 and remains optional. See [`docs/DEMO.md`](docs/DEMO.md) for voice-model setup, Tally checkpoint captures, rehearsal steps, and platform-specific notes.

### Development checks

From the repository root:

```bash
make test
make lint
make typecheck
make coverage
make samples
make eval
```

Frontend checks:

```bash
cd apps/desktop
npm run test
npx tsc --noEmit
npm run build
```

## Evaluation

The harness processes 20 generated clients with fixed-seed synthetic ground truth and planted discrepancies. Results describe parser agreement and mismatch detection on generated documents; they are not a benchmark of real client records or model judgement.

```bash
make eval
```

See [`eval/report.md`](eval/report.md) for the recorded run.

## Project status and limitations

> [!WARNING]
> Tax outputs are drafts for CA review. Verify applicable rules before relying on any calculation. Niti does not file returns.

- The current API confines PDF access to the bundled synthetic sample office; importing arbitrary client documents is not enabled yet.
- Tauri/Rust packaging and real Tally operation require a desktop environment and have not been verified in headless CI.
- The microphone button is not connected to live capture in the current UI. STT/TTS adapters exist, but user-facing voice integration still needs wiring.
- The onboarding UI does not yet install or switch models. Hardware recommendation and Ollama client APIs are available.
- The outbox supports queuing and idempotent flushing, but no background reconnect watcher currently triggers it automatically.
- Vision mode follows configured flows and checkpoints; it is not a general-purpose computer-use agent for arbitrary screens.
- The release workflow is present, but end-to-end packaging still needs validation on each target platform. There are no published GitHub Releases or prebuilt installers yet.
- Synthetic evaluation is not evidence of real-world tax accuracy. A CA must review computations and source documents.

See [`docs/DEMO.md`](docs/DEMO.md) for laptop setup and verification steps.

<details>
<summary><strong>Repository layout</strong></summary>

```text
apps/desktop/               Tauri v2 + React + TypeScript UI
  src/features/             command, feed, approvals, clients, audit, onboarding, status
  src-tauri/                Rust host for the Python sidecar
services/agent/             FastAPI sidecar and agent runtime
  niti/core/                agent loop, event bus, skill loader
  niti/tools/               mail, parsers, tax, Excel, calendar, outbox, registry
  niti/operators/            vision actions, checkpoints, laptop adapters
  niti/llm/                  hardware scan, model tiers, Ollama client, VRAM swap
  niti/voice/                optional STT and TTS adapters
tests/                       unit and integration tests with fakes
config/                      model, policy, and versioned tax rules
data/samples/                synthetic clients and ground truth
eval/                        evaluation harness and report
scripts/                     synthetic data generator and rehearsal runner
docs/                        architecture, research, ADRs, demo runbook
```

</details>

<details>
<summary><strong>Research references and architecture decisions</strong></summary>

Research notes in [`docs/research/`](docs/research/) cover UI-TARS Desktop, OpenClaw, Hermes Agent, Jan, and Tauri/Python sidecar references. Architecture decisions are recorded in [`docs/decisions/`](docs/decisions/).

</details>

## Contributing

Issues and pull requests are welcome. Include the problem being solved, tests for behavior changes, and platform details for desktop, voice, or vision work. Run applicable checks before opening a pull request. Never commit real client records, personal data, model weights, or credentials.

## License

MIT. See [`LICENSE`](LICENSE). Piper is GPL-3.0 and remains an optional, separately installed component.
