<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-light.svg">
    <img src="docs/assets/hero-light.svg" alt="Niti: Policy and Principle. Autonomous local intelligence for Indian Chartered Accountants." width="100%">
  </picture>
</p>

<h3 align="center"><strong>Local-first autonomous AI agent for Indian Chartered Accountant firms.</strong></h3>

<p align="center">
  Parse Maildir and source PDFs, compute Old vs. New regime workbooks, and drive TallyPrime on your own laptop with zero client bytes leaving the desk.
</p>

<p align="center">
  <a href="https://tauri.app/"><img src="https://img.shields.io/badge/Tauri-v2-1f2937?style=flat-square&logo=tauri&logoColor=d4a352" alt="Tauri v2"></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-1f2937?style=flat-square&logo=react&logoColor=61dafb" alt="React 19"></a>
  <a href="https://fastapi.tiangolo.com/"><img src="https://img.shields.io/badge/FastAPI-127.0.0.1%3A8642-1f2937?style=flat-square&logo=fastapi&logoColor=32b888" alt="FastAPI"></a>
  <a href="https://ollama.com/"><img src="https://img.shields.io/badge/Ollama-localhost%3A11434-1f2937?style=flat-square" alt="Ollama"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-136f50?style=flat-square" alt="MIT License"></a>
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> &middot;
  <a href="#architecture">Architecture</a> &middot;
  <a href="#safety-model">Safety Model</a> &middot;
  <a href="#installers">Installers</a>
</p>

---

CAs handle PAN records, Form 16 schedules, bank statements, and AIS filings that cannot leave the firm. Give Niti one voice or typed instruction and it handles extraction, reconciliation, computation, follow-up drafts, and Tally entries locally, pausing for partner sign-off before anything leaves the machine.

## Desktop Workbench

One focused offline desk pairing voice or text commands with live reconciliation evidence, an Executive Authorization Slip for outbound drafts, and a dockable spatial navigator.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ui-showcase-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/ui-showcase-light.svg">
    <img src="docs/assets/ui-showcase-light.svg" alt="Niti desktop workbench showing command bar, live feed with verified math, Executive Authorization Slip, and SpatialDock" width="100%">
  </picture>
</p>

## Reconcile & Compute Without Model Math

Small models orchestrate steps (`Plan -> Act -> Observe -> Reflect`), while every rupee figure comes from tested Python parsers and versioned rule files (`config/tax_rules/FY2025-26.yaml`).

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/workflow-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/workflow-light.svg">
    <img src="docs/assets/workflow-light.svg" alt="Deterministic ITR reconciliation flow from Maildir PDFs to computation workbook" width="100%">
  </picture>
</p>

## Safety Model

Every tool invocation is classified against `config/policy.yaml` before execution, flows run behind single-approval sign-off ([ADR-0006](docs/decisions/ADR-0006-vision-flow-approval-scope.md)), and every action writes a hash-linked entry into the audit log.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/safety-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/safety-light.svg">
    <img src="docs/assets/safety-light.svg" alt="Niti policy engine matrix and checkpointed TallyPrime vision loop" width="100%">
  </picture>
</p>

<details>
<summary><strong>Inspect config/policy.yaml rules &amp; fail-safe defaults</strong></summary>

```yaml
default_class: needs_approval

rules:
  - { tool: "*", action: "file.delete", class: forbidden }
  - { tool: "*", action: "tax.file_return", class: forbidden }
  - { tool: "*", action: "outbox.send_direct", class: forbidden }
  - { tool: "outbox", action: "queue_email", class: needs_approval }
  - { tool: "vision", action: "*", class: needs_approval }
  - { tool: "mail", action: "*", class: auto }
  - { tool: "pdf", action: "*", class: auto }
  - { tool: "tax", action: "compute", class: auto }
  - { tool: "tax", action: "reconcile", class: auto }
  - { tool: "excel", action: "build_computation", class: auto }
  - { tool: "calendar", action: "add_event", class: auto }
  - { tool: "tracker", action: "update", class: auto }

overrides:
  vision_flow_approval_scope: "flow"
```

</details>

## Architecture

Three focused boundaries keep the Tauri UI thin, keep deterministic CA tools inside Python on `127.0.0.1:8642`, and isolate model inference on `localhost:11434`.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/architecture-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/architecture-light.svg">
    <img src="docs/assets/architecture-light.svg" alt="Niti desktop, FastAPI sidecar, governance, and Ollama architecture diagram" width="100%">
  </picture>
</p>

> [!IMPORTANT]
> **Deterministic Arithmetic Guarantee ([ADR-0004](docs/decisions/ADR-0004-no-llm-arithmetic.md)):** Every rupee figure comes from tested Python, never from the model. Tool schemas accept enums and IDs only; `tax.reconcile` and `tax.compute` run pure deterministic arithmetic over `config/tax_rules/FY2025-26.yaml`.

| Layer | Component | Responsibility |
| :--- | :--- | :--- |
| **Desktop Shell** | Tauri v2, React 19, TypeScript | Command bar, push-to-talk mic, live feed, approval queue, audit verifier, vision overlay |
| **Sidecar Core** | FastAPI (`127.0.0.1:8642`), Agent Core, CA Tools | Bounded Plan-Act-Observe-Reflect loop (`1 tool / turn`), selective `SKILL.md` packs, Excel & SQLite |
| **Governance** | `config/policy.yaml`, Approval Gate, SHA-256 Audit | Classifies every tool call, holds risky flows (`Esc x2` kill switch), chains screenshot hashes |
| **Runtime & Egress** | Ollama (`localhost:11434`), SMTP, TallyPrime | Serves `qwen3:4b` text and `qwen2.5vl:3b` vision locally; sends only CA-approved email drafts |

## Capabilities

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Strict PDF &amp; Maildir Parsing</strong><br>
      Extracts Form 16, bank statements, and AIS PDFs into validated typed models checked against committed ground truth.
    </td>
    <td width="50%" valign="top">
      <strong>Old vs. New Regime Compute</strong><br>
      Flags source variances, evaluates FY2025-26 slabs, rebates, and marginal relief, and stamps outputs <strong>DRAFT FOR CA REVIEW</strong>.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Excel, Calendar &amp; Outbox</strong><br>
      Builds formatted computation sheets, schedules <code>.ics</code> reminders, and flushes approved emails idempotently when back online.
    </td>
    <td width="50%" valign="top">
      <strong>Offline Voice Input &amp; Summary</strong><br>
      Transcribes English, Hindi, and Hinglish push-to-talk prompts via <code>faster-whisper</code> and speaks job summaries via Piper TTS.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Hardware-Matched Local Models</strong><br>
      Scans CPU, RAM, VRAM, and Apple Silicon unified memory on first run to recommend <code>1.7B</code> to <code>8B</code> Ollama tiers.
    </td>
    <td width="50%" valign="top">
      <strong>Checkpointed TallyPrime Vision</strong><br>
      Captures screens for <code>qwen2.5vl:3b</code> one JSON action at a time, gated by OpenCV checkpoints and <code>Esc</code> recovery.
    </td>
  </tr>
</table>

<details>
<summary><strong>Future scope</strong></summary>

- **GST and TDS workflows:** GSTR-3B preparation, 26AS cross-checks, and TDS 194 deduplication on the same versioned YAML engine.
- **Live firm mailboxes:** IMAP and SMTP adapters behind the existing `MailBackend` and `SmtpSender` interfaces.
- **Fine-tuned compact models:** Domain-tuned small models for higher one-shot PDF extraction and GUI navigation accuracy.
- **Multi-seat practice routing:** Shared firm trackers, per-seat policies, and partner sign-off queues.
- **Drop-in `SKILL.md` packs &amp; general GUI flows:** Firm-authored workflow bundles and dynamic checkpoint discovery.

</details>

## Quickstart

### 1. Browser Evaluation (No AI Model Required)

Parsers, reconcilers, tax computation, Excel workbooks, and tests run purely in deterministic Python:

```bash
git clone https://github.com/atharhive/niti && cd niti
make install                # Python sidecar core dependencies
make dev                    # FastAPI sidecar on 127.0.0.1:8642
cd apps/desktop && npm install && npm run dev
# open http://localhost:1420
```

### 2. Full Stack (Agent Loop, Voice, Vision, Tally)

```bash
make install
cd services/agent && uv pip install -e ".[voice]" -e ".[vision]"
ollama pull qwen3:4b && ollama pull qwen2.5vl:3b
# voice: install Piper CLI + voices from rhasspy/piper-voices (see docs/DEMO.md)
# email: set NITI_SMTP_HOST / NITI_SMTP_USER / NITI_SMTP_PASSWORD
make dev & cd apps/desktop && npm run dev
```

### Installers

Tagging `v*` triggers `.github/workflows/release.yml` to PyInstaller-bundle the sidecar and publish native Tauri installers for Linux, Windows, and macOS under GitHub Releases. Point installed binaries at Ollama (`localhost:11434`) with `qwen3:4b` and `qwen2.5vl:3b`.

> [!NOTE]
> Heavy voice and screen automation dependencies live in optional extras (`[voice]`, `[vision]`, [ADR-0002](docs/decisions/ADR-0002-voice-extras-are-optional.md)). The core package stays MIT-clean and runs headless tests with zero GPU or display.

<details>
<summary><strong>Hardware tier matrix (config/models.yaml: 1.7B to 8B) &amp; minimum specs</strong></summary>

Requires **Python 3.12+**, **Node 22+**, and **16 GB RAM** for comfortable `standard` execution (`thinking_mode: false`, `keep_alive_minutes: 5`):

| Tier | Text Model | Vision Model | Hardware Match Clause |
| :--- | :--- | :--- | :--- |
| `lite` | `qwen3:1.7b` | `null` | `gpu: absent`, `max_ram_gb: 8` |
| `standard` | `qwen3:4b` | `qwen2.5vl:3b` | `min_vram_gb: 4` or `min_ram_gb: 16` |
| `best` | `qwen3:8b` | `qwen2.5vl:3b` | `min_vram_gb: 8` or Apple Silicon `min_ram_gb: 16` |

</details>

## Measured Evidence

`eval/run_eval.py` runs 20 byte-deterministic synthetic clients (`seed=2026`) against committed ground truth (`truth.json`).

| Metric | Measured Result | Scope |
| :--- | :--- | :--- |
| **Synthetic Client Eval** | `20` clients, `5/5` mismatches (`100%` precision/recall) | `eval/run_eval.py` with `100%` exact parser field match (`make eval`) |
| **Pipeline Latency** | `~0.2 s` per client | Compared against `~45 min` user-supplied manual baseline |
| **Python Test Suite** | `272` passing, `mypy --strict`, `92%` coverage | Mocked protocol fakes; zero GPU or network (`make coverage` gate: `85%`) |
| **Desktop Frontend** | Vitest + `tsc --noEmit` + Vite build clean | Verified offline typography and React UI checks in `apps/desktop` |

<details>
<summary><strong>Known limitations, repository layout, ADRs &amp; development commands</strong></summary>

### Honest Limitations
- **Desktop hardware steps ([docs/DEMO.md](docs/DEMO.md)):** Ollama pulls, Rust/Tauri native builds, real Tally vision checks (`9/10` pass gate), Piper voices, SMTP credentials, and reference templates (`gateway.png`, `ledger_form.png`, `ledger_list.png`) are exercised on a local laptop rather than headless CI.
- **Release installer pipeline:** `.github/workflows/release.yml` is template-grade around PyInstaller sidecar packaging until validated on a tagged release.
- **Mandatory CA sign-off ([ADR-0003](docs/decisions/ADR-0003-tax-rules-as-versioned-data.md)):** All computations carry `DRAFT FOR CA REVIEW`; a Chartered Accountant must review before filing.
- **Model &amp; vision bounds:** Agent planning targets `qwen3:4b` (`qwen3:8b` on `8 GB+` VRAM) and vision automation navigates checkpointed flows rather than open-ended GUIs.

### Repository Layout
```text
apps/desktop/       Tauri v2 + React 19 + TypeScript UI & Rust sidecar host
services/agent/     FastAPI sidecar, agent loop, CA tools, vision/voice adapters, 272 tests
config/             models.yaml, policy.yaml, tax_rules/FY2025-26.yaml
data/samples/       20 synthetic client folders + ground-truth JSON
eval/ & scripts/    Evaluation harness, fixture generator, Tally rehearsal runner
docs/               ARCHITECTURE.md, DEMO.md, assets/, research/, decisions/
```

### Architecture Decisions (ADRs)
1. [ADR-0001: MIT license for core code](docs/decisions/ADR-0001-mit-license.md)
2. [ADR-0002: Voice and vision extras stay optional](docs/decisions/ADR-0002-voice-extras-are-optional.md)
3. [ADR-0003: Tax rules stored as versioned YAML data](docs/decisions/ADR-0003-tax-rules-as-versioned-data.md)
4. [ADR-0004: Zero LLM arithmetic (pure Python engine)](docs/decisions/ADR-0004-no-llm-arithmetic.md)
5. [ADR-0005: Tauri v2 shell with bundled FastAPI sidecar](docs/decisions/ADR-0005-tauri-sidecar-shell.md)
6. [ADR-0006: Flow-level approval scope with Esc x2 kill switch](docs/decisions/ADR-0006-vision-flow-approval-scope.md)

### Verification &amp; Research Lineage
```bash
make test && make lint && make typecheck && make coverage
make samples && make eval
cd apps/desktop && npm test && npm run typecheck
```
Pattern references documented in `docs/research/` (no upstream code copied): [UI-TARS-desktop](https://github.com/bytedance/UI-TARS-desktop) (`Apache-2.0`), [tauri-fastapi-full-stack-template](https://github.com/fudanglp/tauri-fastapi-full-stack-template) (`MIT`), [example-tauri-python-server-sidecar](https://github.com/dieharders/example-tauri-python-server-sidecar), [jan](https://github.com/janhq/jan) (`Apache-2.0`), [openclaw](https://github.com/openclaw/openclaw) (`MIT`), and [hermes-agent](https://github.com/NousResearch/hermes-agent) (`MIT`).

</details>

## License

MIT ([LICENSE](LICENSE)). Optional voice synthesis ([Piper](https://github.com/rhasspy/piper)) is `GPL-3.0`, stays excluded from core dependencies, and installs separately via `[voice]` ([ADR-0002](docs/decisions/ADR-0002-voice-extras-are-optional.md)).
