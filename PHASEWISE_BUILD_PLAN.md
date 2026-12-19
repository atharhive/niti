# Niti — Phasewise Remediation & Hardening Build Plan

**Target Repository:** `C:\Users\sujoy\.gemini\antigravity\worktrees\niti\phasewise_build_plan`  
**Context:** Post-Shortlist Engineering Plan addressing Homingo Hackathon Judges' Feedback  
**Primary Constraint:** **Zero-Collapse Execution** — every existing feature praised by judges (local Qwen `qwen3:4b` tool planning & approval pauses, local `faster-whisper` voice STT, `client_01` ₹14,200 AIS discrepancy detection, and SHA-256 tamper-evident audit chain) and every CI gate must remain green at the end of every phase.

---

## 1. Executive Summary & Judges' Feedback Traceability Matrix

### 1.1 What Worked Well (Must Stay Intact Across All Phases)

| Capability | Current Implementation | Non-Regression Invariant |
|---|---|---|
| **Local Qwen Assistant (`Plan -> Act -> Observe -> Reflect`)** | `services/agent/niti/core/loop.py` (`run_agent`) + `services/agent/niti/llm/ollama.py` (`OllamaClient`) | Single tool call per turn, invalid-call repair, approval pauses, `step_budget`, and `client_01` memory/skill injection remain unbroken. |
| **Local Whisper Voice Input** | `POST /voice/transcribe` in `services/agent/niti/api/app.py` (`WhisperSTT`) + `apps/desktop/src/features/command/CommandBar.tsx` | Offline local `faster-whisper-small` transcription continues to work end-to-end (routed cleanly through `src/lib/api.ts` with session auth). |
| **Planted ₹14,200 Discrepancy & Computation** | `services/agent/niti/tools/tax/reconcile.py` + `compute.py` + `excel.py` + `POST /sample-run` | `client_01` ("Sharma sample") deterministic reconciliation continues to surface the exact ₹14,200 `savings_interest` gap and generate `client_01_computation.xlsx`. |
| **Tamper-Evident Audit Chain** | `services/agent/niti/audit/chain.py` (`AuditLog`, `AuditEntry`, `verify_chain`) | Every tool execution (success & failure) and every approval decision/auth event appends to the SHA-256 hash chain with `verify_chain() == True`. |

### 1.2 Critique -> Root Cause -> Target Phase -> Non-Breaking Strategy

| # | Judge Critique | Forensic Root Cause in Repo (Exact Files & Lines) | Target Phase | Non-Breaking Strategy |
|---|---|---|---|---|
| **1** | **"Tax maths in floats"** (contradicts UI claiming "Python Decimal") | `services/agent/niti/tools/tax/rules.py` (L20, L48, L66, L73, L79 use `float`); `services/agent/niti/tools/tax/compute.py` (L69 `round(band * slab.rate)`, L77/L83 `round(slab_tax * rate)`, L117 `round(pre * rules.cess.health_education)`); `config/tax_rules/FY2025-26.yaml` uses unquoted YAML floats; `test_tax_rules.py` (L21/28/32/33) & `test_tax_compute.py` (L145) assert floats. | **Phase 1** | Replace every tax rate/threshold math step with exact `decimal.Decimal` (`ROUND_HALF_UP`), quote rates in YAML so `yaml.safe_load` never produces binary `float`, keep integer rupee outputs (`int`) on `RegimeBreakdown`/`TaxComputation` so Excel/JSON/API contracts stay 100% compatible. |
| **2** | **"'Fully offline' claim ignores a network probe"** | `services/agent/niti/api/app.py` (L465–472 `_real_connectivity()` opens a live TCP socket to `("1.1.1.1", 53)`), called on every `GET /status` (L296–304) and polled every 2s by `apps/desktop/src/App.tsx` (L215–219). Also `apps/desktop/src-tauri/tauri.conf.json` L23 sets `"csp": null`. | **Phase 2** | Eliminate all unrequested outbound sockets from `/status` and startup; keep `StatusInfo` schema (`online`, `outbox_pending`, `model`) backwards-compatible via passive local state (`network_mode: "air_gapped" \| "outbound_permitted"` + opt-in SMTP flush); enforce strict Tauri CSP (`connect-src 'self' http://127.0.0.1:8642 ws://127.0.0.1:8642`). |
| **3** | **"Unverified AI summaries badged 'Verified Math'"** | `apps/desktop/src/features/feed/Feed.tsx` (L81–83, L114–118) stamps `"Verified Math"` on *all* non-error `tool_result` AND `job_done` events (even `loop.py` L140 raw LLM prose and `mail.*`/`calendar.*`/`tracker.*` tools). `Audit.tsx` (L38–44, L198–202) stamps `"Verified Math"` on `pdf.extract` and even failed `tax.*`/`excel.*` rows (`detail.startswith("failed")`), and L366 falsely says `"SQLite hash chain"` instead of JSONL. | **Phase 3** | Add additive `provenance` & `verification` metadata on `StepEvent` (`deterministic_math` \| `deterministic_tool` \| `ai_summary_unverified`); cross-check numeric figures in `job_done` prose against tool outputs (`grounding.py`); restrict `"Verified Math"` strictly to passing deterministic math actions (`tax.*`, `excel.build_computation`); preserve `Audit.test.tsx` passing on `tax.reconcile`. |
| **4** | **"Approvals unauthenticated"** | `services/agent/niti/api/app.py` (L254–262 `POST /approvals/{item_id}/resolve` has zero auth; L98–102 `check_origin` allows requests missing `Origin`, letting any local script approve); `/outbox/flush`, `/tally/open-ledger-form`, `/command` unauthenticated; `approvals/queue.py` lacks `payload_sha256`, `expires_at`, and audit log entries on approval/rejection; `src-tauri/src/main.rs` has no IPC secret; `App.tsx` (L260, L588) & `CommandBar.tsx` (L79) bypass `src/lib/api.ts`. | **Phase 4** | Layer 1: per-session 256-bit `X-Niti-Session-Token` (injected by Tauri `main.rs` or dev bootstrap) required on all mutating routes except `GET /health`. Layer 2: PBKDF2-HMAC-SHA256 Partner PIN unlock issuing short-lived HMAC `X-Niti-Approval-Token` bound to `payload_sha256` & `expires_at`, logging every approve/edit/reject/auth-failure into `AuditLog`. |
| **5** | **"PDF access sample-only"** | `services/agent/niti/tools/wiring.py` (L78–82 `sample_pdf` rejects PDFs outside `samples_dir`; L68–76 `client_dir` & L162–167 `excel_build` only scan `samples_dir`); `app.py` (L205–210 only checks `samples_dir.glob("client_*")`); `App.tsx` (L303 hardcodes `"client_01"`, L588 hardcodes `/sample-workbook`); `bank.py` (L54 reads only `tables[0]`); `form16.py`/`ais.py`/`bank.py` use rigid synthetic regexes with no password or scanned-PDF handling. | **Phase 5** | Introduce dual-root safe workspace (`data/samples` read-only + `data/local/clients/<client_id>/docs` read-write) with `ClientDocument` SQLModel index, `%PDF-` magic-byte & 25 MB validation, password-protected & multi-page/scanned PDF handling, Tier-1 (exact synthetic) + Tier-2 (real TRACES/ITD/bank synonyms) parsing, UI uploader & active client switcher—preserving `client_01` and `/sample-workbook`. |
| **6** | **"Tally form left blank"** | `services/agent/niti/api/app.py` (L144–183 `/tally/open-ledger-form` calls `rehearsal_runner.py --runs 1 --navigation-only`); `rehearsal_runner.py` (L86–87 slices off `fill-save`); `operators/vision.py` (L189–199 exits with `Esc` after `retries=2` on multi-step subgoals); `/tally/open-ledger-form` bypasses `AsyncApprovalGate` (violating ADR-0006); `skills/tally-entry/SKILL.md` names unregistered tools (`vision.run_flow`, `vision.screenshot`, `vision.act`). | **Phase 6** | Implement Dual-Mode Tally Automation: (a) native deterministic TallyPrime XML HTTP bridge (`http://127.0.0.1:9000` + downloadable `.xml` Tally import file when Tally HTTP port isn't open), AND (b) complete keyboard-first Vision Operator atomic `fill-save` execution (`Enter`, `Ctrl+A`, `Y`) using only tool-verified figures (ADR-0004), gated via authenticated `AsyncApprovalGate` (ADR-0006). |

---

## 2. Pre-Existing Build Protection Contract ("Zero-Collapse Guardrails")

Every phase branch must satisfy **all** of the following non-negotiable gates before merging:

### 2.1 Automated CI & Verification Gates
Run these exact commands (from repo root `C:\Users\sujoy\.gemini\antigravity\worktrees\niti\phasewise_build_plan`):

1. **Backend Lint & Formatting (Ruff):**
   ```powershell
   Push-Location services\agent; uv run ruff check .; uv run ruff format --check .; Pop-Location
   ```
2. **Backend Strict Typecheck (Mypy `--strict` + `pydantic.mypy`):**
   ```powershell
   Push-Location services\agent; uv run mypy niti; Pop-Location
   ```
3. **Backend Unit + Integration Tests & Coverage Gate (>= 85%):**
   ```powershell
   Push-Location services\agent; uv run pytest -q --cov=niti --cov-report=term-missing --cov-fail-under=85; Pop-Location
   ```
4. **Light-Core CI Boundary (ADR-0002):**
   - Never import `faster_whisper`, `piper`, `mss`, `pynput`, `pyautogui`, `cv2`, or `numpy` at module top-level inside `services/agent/niti/`. Heavy libraries stay lazily imported inside adapters or behind `importlib.util.find_spec(...)`.
5. **Synthetic Data Reproducibility & Eval Benchmark:**
   ```powershell
   uv run --project services/agent python scripts/generate_synthetic_clients.py --seed 2026 --out data/samples
   git diff --exit-code data/samples
   uv run --project services/agent python eval/run_eval.py --json
   ```
   - Must preserve 20/20 synthetic clients, 100% parser exactness, and 5/5 planted mismatches (including `client_01` ₹14,200 `savings_interest`).
6. **Frontend Strict Typecheck, Unit Tests & Production Build:**
   ```powershell
   Push-Location apps\desktop; npx tsc --noEmit; npm run test; npm run build; Pop-Location
   ```
   *(Never rely on `"check": "tsc -b --noEmit || true"` in `apps/desktop/package.json` — it swallows compile errors.)*

### 2.2 Schema & API Backwards-Compatibility Rules
- **Additive JSON Evolution Only:** Existing keys on `StatusInfo` (`online`, `outbox_pending`, `model`), `StepEvent` (`kind`, `step`, `title`, `detail`, `ts`), `PendingApproval` (`id`, `tool_name`, `description`, `arguments`), `AuditEntry` (`seq`, `ts`, `action`, `detail`, `prev_hash`, `hash`), and `TaxComputation` (`new`, `old`, `recommended_regime`, `draft_for_ca_review`) MUST keep their names and compatible types. Note that `StepEvent`, `TaxInputs`, `PendingApproval`, etc. use `ConfigDict(extra="forbid")` — always update both Pydantic models and TypeScript interfaces in `apps/desktop/src/lib/api.ts` in lockstep, providing safe defaults for new fields so existing unit tests and fixtures never break.
- **Health Endpoint Contract (`apps/desktop/src-tauri/src/main.rs`):** `GET /health` must stay unauthenticated returning `200 {"status": "ok"}` so Tauri's 30s startup health-gate (`wait_for_backend`) never fails.
- **Pre-Existing UI & Test Contracts:**
  - `apps/desktop/src/features/audit/Audit.test.tsx` expects `"Verified Math"` on `"tax.reconcile"` — Phase 3 keeps `"Verified Math"` on passing `tax.reconcile` / `tax.compute` / `excel.build_computation` rows.
  - `apps/desktop/src/features/status/StatusBar.test.tsx` tests `StatusBar` with `{ online: false, outbox_pending: 1, model: "qwen3:4b" }` and `{ online: true, outbox_pending: 0, model: "qwen3:4b" }` — Phase 2 keeps `online?: boolean` optional or maps cleanly while surfacing explicit air-gapped vs. outbound-enabled status.
  - `apps/desktop/src/features/approvals/Approvals.test.tsx` renders `<Approvals items={[item]} onResolve={...} />` without passing a PIN prop — Phase 4 keeps `onResolve` working cleanly in unit tests while wiring the PIN session unlock flow cleanly in `Approvals.tsx` / `App.tsx` with optional props/context.
- **Branch & Worktree Isolation:** Execute each phase on a dedicated `phase-<N>-<slug>` branch or worktree, merging into the integration branch only after all Phase 0–N gates pass. If any phase regresses an invariant, revert only that phase's commit without disturbing prior phases.

---

## 3. Relevant Domain & Engineering Knowledge Primer

### 3.1 Indian Tax Arithmetic & Python `Decimal` Pitfalls
1. **Binary Float Contamination in YAML (`yaml.safe_load` Trap):**
   - `yaml.safe_load("rate: 0.05")` parses `0.05` into a Python `float` (`0.05000000000000000277555756156289135105907917022705078125`).
   - Passing a `float` directly to `Decimal(0.05)` preserves the binary representation error! Even worse, in Python, `Decimal("0.05") != 0.05` evaluates to `True` in comparisons if mixed.
   - **Rule:** Quote decimal rates in `config/tax_rules/FY2025-26.yaml` as strings (`rate: "0.05"`, `health_education: "0.04"`) **and** define a custom Pydantic `Annotated[Decimal, BeforeValidator(_to_decimal)]` type that converts `str | int | Decimal` strictly via `Decimal(str(v))` (rejecting raw floats in strict config validation or coercing safely from stringified YAML).
2. **Rounding Semantics & Section 288B:**
   - Python's built-in `round()` uses round-half-to-even (banker's rounding): `round(2.5) == 2`. Indian tax computation typically rounds band tax and cess to the nearest rupee using `ROUND_HALF_UP`:
     ```python
     def round_rupee(value: Decimal) -> int:
         return int(value.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
     ```
   - **Income-tax Act Section 288B** rounds final net tax payable to the nearest multiple of ₹10. Because existing golden tests in `services/agent/tests/unit/test_tax_compute.py` assert exact rupee values (e.g., `1_552_980` and `97_500`), keep `total_tax` exact to the rupee for full golden compatibility and optionally surface `tax_payable_288b: int` (rounded to nearest ₹10) as an explicit additive field labelled for CA review.
3. **Strict Boundary Enforcement:** Run an AST unit test scanning `services/agent/niti/tools/tax/` to verify zero `float` annotations, zero float literals (`0.04`, `0.0`), and zero `round(... * float)` calls.

### 3.2 True Air-Gapped / Zero-Egress Desktop Architecture
- **Why `_real_connectivity()` breaks the "Zero Egress" promise:** Opening `socket.create_connection(("1.1.1.1", 53), 1.5)` every 2 seconds leaks host IP and activity cadence to Cloudflare DNS (`1.1.1.1`) even when the CA believes Niti is completely air-gapped.
- **Passive Offline-First Design:**
  - The local sidecar operates **air-gapped by default** (`NITI_ALLOW_OUTBOUND` unset / `0`).
  - `/status` reports local runtime health (`sidecar_ok`, `ollama_local_ok`, `outbox_pending`, `network_mode: "air_gapped" | "outbound_permitted"`, and `online: false` when air-gapped or unconfigured—requiring **zero** internet sockets).
  - Outbound traffic is permitted **only** when the user explicitly enables outbound relay mode AND clicks **"Flush Outbox"** (`POST /outbox/flush`), targeting only the explicitly configured `NITI_SMTP_HOST` (or local `FakeSmtp`).
  - **Socket Guardrail Test:** In pytest, monkeypatch `socket.socket.connect` and `socket.create_connection` to raise `AssertionError` for any non-loopback address (`127.0.0.1`, `::1`, `localhost`) across `GET /status`, `POST /sample-run`, `POST /command`, and startup.
  - **Tauri CSP & Asset Audit:** Verify `apps/desktop/index.html`, CSS, and `tauri.conf.json` use only local `@fontsource-variable/*` fonts and inline/local SVGs with zero remote `<link>`, `<img>`, or `fetch` URLs.

### 3.3 Provenance-Backed Badges & Anti-Hallucination Grounding
- **Root Failure:** Treating `job_done` (free-form LLM prose from `qwen3:4b`) and `pdf.extract` (raw unstructured text dump) with the same `"Verified Math"` badge as `tax.compute` trains CAs to trust hallucinated numbers.
- **Three Distinct Provenance Tiers:**
  1. `deterministic_math`: `tax.compute`, `tax.reconcile`, `excel.build_computation` (when `result.ok == True` — never when failed!). Badged **`Verified Math`**.
  2. `deterministic_tool`: `parse.form16`, `parse.ais`, `parse.bank`, `pdf.extract`, `mail.*`, `tracker.*`, `calendar.*`, `outbox.queue_email`, `tally.*` (verified tool execution, but not arithmetic computation). Badged **`Tool Output`** (or **`Parsed Evidence`**).
  3. `ai_summary_unverified` / `ai_summary_grounded`: `plan` and `job_done` LLM messages. Before emitting `job_done`, `grounding.py` extracts all numeric / `₹` tokens from the LLM summary and checks whether every figure exists in the job's prior `deterministic_math` / `parse.*` tool outputs:
     - If all figures match tool outputs (or summary has no figures): badged **`AI Summary · Grounded`** (never `"Verified Math"`).
     - If any figure in `job_done` does not appear in tool outputs: badged **`AI Summary · Check Figures`** with a warning listing ungrounded numbers.

### 3.4 Two-Layer Localhost Sidecar & Partner Approval Security
- **Why `Origin`-header checks fail:** `check_origin` in `app.py` only inspects `request.headers.get("origin")`. Any local process, `curl`, PowerShell `Invoke-RestMethod`, or SSRF script omits `Origin` and can silently call `POST /approvals/{id}/resolve`, `POST /outbox/flush`, or `POST /tally/open-ledger-form`!
- **Two-Layer Defense (Without Breaking Dev Ergonomics):**
  - **Layer 1 — Per-Session IPC Token (`X-Niti-Session-Token`):**
    - On startup, Tauri (`main.rs`) generates a cryptographically random 32-byte hex secret (`NITI_SESSION_TOKEN`), passes it via env var to the `niti-sidecar` child process, and exposes it to the trusted WebView via a Tauri invoke command (in browser `npm run dev` mode, sidecar reads `NITI_SESSION_TOKEN` or writes a mode-`0600` ephemeral runtime token file in `data/local/.session_token` served only to trusted localhost origins via `POST /auth/bootstrap` with strict `Origin` requirement).
    - Every API route except `GET /health` validates `X-Niti-Session-Token` using `hmac.compare_digest` (and WebSocket `/ws` validates token in query/subprotocol or first handshake frame).
  - **Layer 2 — Partner PIN & Signed Approval Binding (`X-Niti-Approval-Token`):**
    - Partner PIN stored as salted PBKDF2-HMAC-SHA256 (`600_000` iterations, stdlib `hashlib.pbkdf2_hmac` + `os.urandom(16)` — zero new dependencies!).
    - `POST /auth/unlock` verifies the Partner PIN and returns a short-lived (e.g., 15-minute TTL) HMAC-SHA256 `approval_token` bound to `session_id`.
    - `PendingApproval` carries `payload_sha256` (canonical JSON SHA-256 of `tool_name` + `arguments`) and `expires_at` (e.g., 30 minutes).
    - `POST /approvals/{item_id}/resolve` requires **both** `X-Niti-Session-Token` and valid `X-Niti-Approval-Token`, validates `expected_payload_sha256` against the pending item (preventing TOCTOU payload swaps), rejects expired gates, and records `approval.approve` / `approval.edit` / `approval.reject` / `approval.auth_failed` into `AuditLog`.
    - **Security Note on Dev Convenience:** In automated pytest tests, provide an explicit `AppContext` test-bypass or helper fixture so existing integration tests remain readable while dedicated security tests prove unauthenticated calls return `401`/`403`. Never ship a hardcoded production default PIN! On first run without a configured PIN, guide the CA in the UI to set a 4–8 digit Partner PIN (stored locally in `data/local/auth.json` with restrictive permissions).

### 3.5 Real-World Indian Tax PDFs & Safe Multi-Root Intake
- **Current Lock-In:** `Services.sample_pdf` rejects any file outside `data/samples/`. `bank.py` reads only `tables[0]` and demands exact `"Period:"` / `"Opening Balance: Rs."` headers.
- **Safe Multi-Root Containment:**
  - Keep `data/samples/` strictly read-only (`sample` client presets).
  - Add `data/local/clients/<client_id>/docs/` managed via `ClientDocument` SQLModel metadata (`doc_id`, `client_id`, `doc_type` = `form16` | `ais` | `bank`, `filename`, `sha256`, `stored_path`, `uploaded_at`).
  - `Services.resolve_allowed_pdf(path)` permits canonicalized `.resolve(strict=True)` paths inside **either** `self.samples_dir` **or** `self.clients_dir` (rejecting `..`, symlinks escaping root, non-`.pdf` files, non-`%PDF-` magic bytes, or files > 25 MB).
- **Real-World PDF Handling (`pypdf` + `pdfplumber`, already in `pyproject.toml`):**
  - **Password-protected PDFs:** Common in Indian Form 16 (PAN+DOB), bank statements, and AIS (`PAN_lowercase + DDMMYYYY`). Catch encrypted PDFs cleanly and accept optional `password` at upload/parse time (never persist plaintext passwords to SQLite or `AuditLog`!).
  - **Scanned / Image-Only PDFs:** Detect pages with 0 extractable characters and non-zero images -> return structured `ParseError(field="OCR_REQUIRED", reason="Scanned image-only PDF detected; OCR or text-based PDF required")` instead of crashing or silently returning zeros.
  - **Multi-page Bank Tables:** Iterate across **all** pages and **all** tables (`for table in extract_tables(path)`), skip repeated header rows, and tolerate missing/blank optional `Ref` columns or `CR`/`DR` suffixes.
  - **Layered Parsing (Tier-1 + Tier-2):** Keep Tier-1 synthetic regexes fast and exact (preserving 100% `eval/run_eval.py` pass) and add Tier-2 resilient Indian document extractors (handles TRACES Part B labels like `"Gross Salary (u/s 17(1))"`, ITD AIS sections like `"Interest from Savings Bank"`, `"INR"` / `"₹"` / decimal paise rounding policy with explicit warning if paise truncated).

### 3.6 TallyPrime Dual-Mode Automation
- **Why the Tally Form Was Left Blank:** `/tally/open-ledger-form` hardcoded `--navigation-only` in `rehearsal_runner.py` (slicing off the `fill-save` subgoal), bypassed `AsyncApprovalGate` (violating ADR-0006), and `vision.py` had a retry structure unsuited to multi-field forms.
- **Dual-Mode Solution (Reliable Even Without Live GUI Timing Flakes):**
  1. **Mode A — TallyPrime Local XML Gateway (`127.0.0.1:9000` + `.xml` Voucher/Ledger Export):**
     - TallyPrime natively exposes an HTTP XML server on `http://127.0.0.1:9000` (local loopback only!).
     - Build `services/agent/niti/tools/tally_xml.py` using stdlib `xml.etree.ElementTree` (safe escaping, zero XML injection) to emit valid Tally `Import Data` `<ENVELOPE>` XML for creating ledgers (e.g., `Savings Bank Interest` under `Indirect Incomes` or `Sharma` under `Sundry Debtors`) and journal/receipt vouchers using **only** values sourced from `tax.reconcile` / `tax.compute` (ADR-0004).
     - Supports both direct loopback `POST http://127.0.0.1:9000` (strictly rejecting non-loopback hosts!) and saving an importable `.xml` artifact to `data/local/tally/<client_id>_tally_import.xml` if TallyPrime's port 9000 is disabled.
  2. **Mode B — Complete Vision-Mode GUI Operator (Fill + Save + Verify):**
     - Upgrade `operators/vision.py` + `operators/tally_flow.py` + `rehearsal_runner.py` so `fill-save` actually executes when approved:
       - Support deterministic field-by-field keyboard filling (`type_text`, `tab`/`enter`, `Ctrl+A` save in TallyPrime, `Y` confirm) paired with VLM `qwen2.5vl:3b` screen-state classification & visual checkpoints (`gateway.png` -> `ledger_form.png` -> `filled_form` -> `ledger_list.png`).
       - Fix `vision.py`'s retry counter: reset/advance action progress within a multi-action subgoal up to a per-subgoal `max_subgoal_actions` instead of treating every intermediate keystroke that hasn't reached the *final* subgoal screen yet as a retry failure after 2 steps!
     - Register `tally.create_ledger` (and `vision.run_tally_ledger`) in `wiring.py` under `needs_approval` policy, route UI Tally triggers through the **authenticated `AsyncApprovalGate`** (never bypassing approval as `/tally/open-ledger-form` did), and sync `niti/skills/tally-entry/SKILL.md` `allowed_tools` with the real registered tool names.

---

## 4. Recommended Skills Matrix (For Best Results During Implementation)

Invoke these exact available Antigravity skills at the appropriate points while executing Phases 0–7:

| Phase(s) | Recommended Skills | Exact Path | Why This Skill Produces Best Results Here |
|---|---|---|---|
| **All Phases (Setup & Merge)** | `using-git-worktrees`<br>`finishing-a-development-branch` | `C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\using-git-worktrees\SKILL.md`<br>`C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\finishing-a-development-branch\SKILL.md` | Isolates risky refactors (Decimal switch, auth middleware, PDF storage, Vision loop) so the working demo branch never collapses mid-phase. |
| **Phases 0–7 (Planning & Execution)** | `writing-plans`<br>`executing-plans` | `C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\writing-plans\SKILL.md`<br>`C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\executing-plans\SKILL.md` | Keeps each phase tightly scoped with exact checkpoints and prevents scope creep. |
| **Phases 4, 5, 6 (Architecture Choices)** | `brainstorming` | `C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\brainstorming\SKILL.md` | Clarifies PIN recovery, password-PDF UX, and Tally XML vs Vision fallback edges before writing code. |
| **Phases 1–6 (Core Changes)** | `test-driven-development` | `C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\test-driven-development\SKILL.md` | Ensures every judge critique is first reproduced as a failing test before fixing, locking down regressions permanently. |
| **Phases 1 & 2, or Backend/UI Splits** | `dispatching-parallel-agents` | `C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\dispatching-parallel-agents\SKILL.md` | Runs independent streams concurrently (e.g., Phase 1 Decimal math & Phase 2 Zero-Egress network hardening touch disjoint modules). |
| **Phases 5 & 6 (Complex Bugs)** | `systematic-debugging` | `C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\systematic-debugging\SKILL.md` | Diagnoses tricky multi-page PDF `pdfplumber` extraction bugs and Vision Operator HiDPI/checkpoint loop exits cleanly. |
| **Phases 3, 4, 5, 6 (Frontend Polish)** | `ui-design-brain`<br>`emil-design-eng`<br>`minimalist-ui` | `C:\Users\sujoy\.gemini\config\skills\ui-design-brain\SKILL.md`<br>`C:\Users\sujoy\.agents\skills\emil-design-eng\SKILL.md`<br>`C:\Users\sujoy\.gemini\config\skills\minimalist-ui\SKILL.md` | Guides high-craft additions (provenance badges, Partner PIN modal/unlock, PDF dropzone, Tally ledger drawer) matching Niti's Obsidian/Warm Stone Swiss ledger aesthetic without generic AI bloat. |
| **Phases 2, 3, 4, 5, 7 (Browser & Accessibility)** | `chrome-devtools`<br>`a11y-debugging` | `C:\Users\sujoy\.gemini\config\plugins\chrome-devtools-plugin\skills\chrome-devtools\SKILL.md`<br>`C:\Users\sujoy\.gemini\config\plugins\chrome-devtools-plugin\skills\a11y-debugging\SKILL.md` | Directly inspects the live Network panel to prove **zero outbound requests** on startup/status polling, and audits keyboard focus/shortcuts (`A`, `R`, `Ctrl+K`) and ARIA states. |
| **Every Phase Gate** | `requesting-code-review`<br>`receiving-code-review`<br>`verification-before-completion` | `C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\requesting-code-review\SKILL.md`<br>`C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\receiving-code-review\SKILL.md`<br>`C:\Users\sujoy\.gemini\config\plugins\superpowers\skills\verification-before-completion\SKILL.md` | Prevents false "all pass" claims; requires fresh command output for every CI, eval, and UI check before advancing phases. |
| **Phase 7 (Docs & Copy Honesty)** | `humanizer` | `C:\Users\sujoy\.gemini\config\skills\humanizer\SKILL.md` | Audits `README.md`, `docs/DEMO.md`, ADRs, and UI microcopy so claims are crisp, factual, and free of exaggerated marketing hype. |

---

## 5. Detailed Phasewise Build Plan

### Phase Dependency & Parallelism Map

```mermaid
flowchart TD
    P0["Phase 0: Baseline Lock, Judge xfail Suite & api.ts Consolidation"]
    P1["Phase 1: Exact Decimal Tax Engine"]
    P2["Phase 2: True Zero-Egress Offline Mode"]
    P3["Phase 3: Provenance Badges & AI Summary Grounding"]
    P4["Phase 4: Two-Layer Authenticated Approvals & Audit Binding"]
    P5["Phase 5: Real Client PDF Intake & Multi-Page Parser Hardening"]
    P6["Phase 6: Complete Tally Ledger Auto-Fill (XML + Vision)"]
    P7["Phase 7: Documentation Honesty Audit, ADRs & Final Demo Gate"]

    P0 --> P1
    P0 --> P2
    P1 --> P3
    P2 --> P3
    P3 --> P4
    P4 --> P5
    P4 --> P6
    P5 --> P6
    P6 --> P7
```

> **Parallelism Tip:** Phase 1 (tax math) and Phase 2 (offline/network egress) operate on completely disjoint modules and can execute simultaneously via `dispatching-parallel-agents` once Phase 0 is green.

---

### Phase 0: Baseline Lock, Environment Hygiene & `api.ts` Consolidation

- **Objective:** Establish a clean, reproducible test baseline in the current workspace, create a dedicated "Judges' Regression Suite" (`tests/unit/test_judge_regressions.py` initially marked `@pytest.mark.xfail` for each of the 6 gaps), and eliminate the 3 raw `fetch`/URL bypasses outside `apps/desktop/src/lib/api.ts` so Phase 2/4 security headers work uniformly everywhere.
- **Judge Critique Addressed:** Pre-requisite safety net for all 6 critiques.
- **Recommended Skills:** `using-git-worktrees`, `writing-plans`, `verification-before-completion`.
- **Files & Symbols to Touch:**
  - `apps/desktop/src/lib/api.ts` (add `transcribeVoice`, `openTallyLedgerForm` / `sampleWorkbookUrl` helper, centralized `apiFetch`)
  - `apps/desktop/src/features/command/CommandBar.tsx` (L79 replace raw `fetch("http://127.0.0.1:8642/voice/transcribe", ...)` with `api.transcribeVoice(blob)`)
  - `apps/desktop/src/App.tsx` (L260 replace raw `fetch("http://127.0.0.1:8642/tally/open-ledger-form", ...)` and L372/L588 hardcoded `/sample-workbook` URL with `api.*`)
  - `services/agent/tests/unit/test_agent_loop.py` (investigate/verify baseline mismatch at L400 `think is True` vs `loop.py:116` `think=False` and fix or align test/code cleanly before Phase 1!)
  - *New:* `services/agent/tests/unit/test_judge_regressions.py` (6 explicit regression assertions initially flagged `xfail(strict=True)` — each phase removes one `xfail`)
- **Step-by-Step Implementation Tasks:**
  1. Bootstrap local dev environments in the worktree (`cd services/agent && uv sync --extra dev` and `cd apps/desktop && npm ci` — verifying Vite/Vitest installed versions match expectations noted in `apps/desktop/FRONTEND_CONTRACT.md`).
  2. Run full baseline checks (`ruff`, `mypy`, `pytest`, `eval/run_eval.py`, `tsc --noEmit`, `vitest run`, `vite build`) and record exact baseline output. Resolve any pre-existing mismatch (such as `test_agent_loop.py:400` `think=False` vs `think=True`).
  3. Add `transcribeVoice(audio: Blob)` and `sampleWorkbookUrl()` / `openTallyLedgerForm()` to `apps/desktop/src/lib/api.ts`, routing every HTTP call through a single internal `request()` wrapper so future auth headers (`X-Niti-Session-Token`, `X-Niti-Approval-Token`) apply universally.
  4. Update `CommandBar.tsx` and `App.tsx` to use `api.ts` exclusively (zero raw `127.0.0.1:8642` literals in UI feature components).
  5. Create `services/agent/tests/unit/test_judge_regressions.py` encoding the 6 judge requirements as `xfail(strict=True)` tests (e.g., no `float` in `tax/rules.py` or `tax/compute.py`, no `1.1.1.1` socket call during `/status`, `job_done` not badged `Verified Math`, unauthenticated `/approvals/{id}/resolve` returns `401`, PDF outside `samples_dir` works in `clients_dir`, Tally ledger flow fills & saves rather than `--navigation-only`).
- **Pre-Existing Build Safeguards:** Do not alter existing public props on `CommandBar` or `TitleBar` so existing `CommandBar.test.tsx` and `StatusBar.test.tsx` remain untouched.
- **Verification Commands & Acceptance Criteria:**
  - `cd services/agent && uv run ruff check . && uv run mypy niti && uv run pytest -q` -> 0 failures, `xfail` suite passes cleanly.
  - `cd apps/desktop && npx tsc --noEmit && npm run test && npm run build` -> all tests green, clean bundle.
- **Rollback Note:** Pure wrapper refactor + additive test file; `git revert` is trivial.

---

### Phase 1: Exact `Decimal` Tax Engine (Eliminate All Float Math)

- **Objective:** Eliminate all floating-point types and binary-float arithmetic in tax rules and tax computation, matching the UI's "Python Decimal" guarantee without changing existing rupee outputs.
- **Judge Critique Addressed:** *"tax maths in floats"*
- **Recommended Skills:** `test-driven-development`, `verification-before-completion`, `requesting-code-review`.
- **Files & Symbols to Touch:**
  - `config/tax_rules/FY2025-26.yaml` (quote all decimal rates as strings: `"0.04"`, `"0.10"`, `"0.15"`, `"0.25"`, `"0.37"`, `"0.0"`, `"0.05"`, `"0.20"`, `"0.30"`)
  - `services/agent/niti/tools/tax/rules.py` (`TaxDecimal` type with `BeforeValidator` rejecting raw binary `float` or safely parsing `str | int | Decimal`; update `Slab.rate`, `RegimeRule.slab_rates`, `SurchargeBand.rate`, `SurchargeRule.max_rate_new_regime`, `CessRule.health_education` to `Decimal`)
  - `services/agent/niti/tools/tax/compute.py` (add `round_rupee(Decimal) -> int` using `ROUND_HALF_UP`; update `_slab_tax`, `_surcharge`, `_compute_regime` to compute entirely in `Decimal`; optionally add `tax_payable_288b: int` or document exact rupee rounding vs 288B clearly)
  - `services/agent/niti/tools/tax/reconcile.py` & `services/agent/niti/tools/excel.py` (audit & assert 100% integer/Decimal usage; ensure Excel cells write deterministic integer rupees or explicit Excel formulas rather than pre-computed floats)
  - `services/agent/tests/unit/test_tax_rules.py` & `services/agent/tests/unit/test_tax_compute.py` (compare against `Decimal("0.05")`, `Decimal("0.04")`, etc.; remove `round(... * 0.04)` float formula in L145; add an `ast` test ensuring zero `float` literals or `float` annotations inside `niti/tools/tax/`!)
  - `services/agent/tests/unit/test_judge_regressions.py` (un-`xfail` Judge Critique #1 test)
- **Step-by-Step Implementation Tasks:**
  1. Write failing TDD tests: (a) AST inspection test verifying `services/agent/niti/tools/tax/compute.py` and `rules.py` contain zero `float` annotations, zero float constants, and zero calls to `round(... * float)`; (b) test proving `Decimal("0.05")` vs `0.05` representation precision near tax boundaries (e.g., `12_00_000`, `50_00_000`, `1_00_00_000`).
  2. Update `config/tax_rules/FY2025-26.yaml` so every fractional rate is a quoted YAML string (`"0.04"`, `"0.05"`, etc.) — preventing PyYAML `yaml.safe_load` from creating IEEE-754 `float` objects.
  3. Define `TaxRate = Annotated[Decimal, Field(ge=Decimal("0"), le=Decimal("1")), BeforeValidator(_parse_decimal)]` in `rules.py` where `_parse_decimal` rejects `isinstance(v, float)` with a clear `ValueError("float rates forbidden; quote as string in YAML")` and parses `str | int | Decimal` via `Decimal(str(v))`.
  4. Rewrite `_slab_tax`, `_surcharge`, and `_compute_regime` in `compute.py` to accumulate `Decimal("0")` and quantize each band/surcharge/cess via `.quantize(Decimal("1"), rounding=ROUND_HALF_UP)`. Keep `RegimeBreakdown` rupee fields as `int` (`Money`) so `excel.py`, `test_wiring.py`, and frontend JSON remain intact.
  5. Update `test_tax_rules.py` and `test_tax_compute.py` to assert `Decimal("...")` values, verifying all 10+ existing golden tests (`test_new_regime_14_25l_golden`, `test_marginal_relief_just_above_12l`, `test_surcharge_capped_at_25pct_new_regime`, etc.) pass identically.
  6. Un-`xfail` the Decimal test in `test_judge_regressions.py`.
- **Pre-Existing Build Safeguards:**
  - `Decimal("0.05") == 0.05` is `False` in Python! `test_tax_rules.py` lines 21, 28, 32, 33 MUST be updated together with `rules.py`.
  - Check `test_tax_compute.py` L145 Hypothesis property test: replace `round(regime.tax_before_cess * 0.04)` with `int((Decimal(regime.tax_before_cess) * Decimal("0.04")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))` and inspect whether any edge integer differed between banker's rounding (`round`) and `ROUND_HALF_UP` (verify with 500 Hypothesis examples!).
- **Verification Commands & Acceptance Criteria:**
  - `Push-Location services\agent; uv run ruff check .; uv run mypy niti; uv run pytest tests/unit/test_tax_rules.py tests/unit/test_tax_compute.py tests/integration/test_wiring.py -q; Pop-Location` -> 100% pass.
  - `uv run --project services/agent python eval/run_eval.py --json` -> 20/20 clients exact.
- **Rollback Note:** Contained strictly to `config/tax_rules/`, `niti/tools/tax/`, and tax unit tests.

---

### Phase 2: True Zero-Egress Offline Mode (Eliminate Network Probes & Harden CSP)

- **Objective:** Eliminate the silent TCP probe to `1.1.1.1:53` on `/status`, enforce strict local-only egress control in Python, lock down Tauri's WebView CSP, and verify zero external network requests in both backend tests and Chrome DevTools.
- **Judge Critique Addressed:** *"'fully offline' claim ignores a network probe"*
- **Recommended Skills:** `test-driven-development`, `chrome-devtools`, `verification-before-completion`.
- **Files & Symbols to Touch:**
  - *New:* `services/agent/niti/security/__init__.py`, `services/agent/niti/security/egress.py` (`is_loopback_host`, `EgressPolicy`, `offline_connectivity_status`)
  - `services/agent/niti/api/app.py` (remove `_real_connectivity` socket probe to `1.1.1.1:53` at L465–472; update `GET /status` at L296–304 to be 100% passive; gate `POST /outbox/flush` behind explicit opt-in config `NITI_ALLOW_OUTBOUND=1` + configured `NITI_SMTP_HOST`, or explicit user-confirmed request flag so no unrequested DNS/SMTP occurs)
  - `services/agent/niti/tools/outbox_sender.py` (validate SMTP host/connect only during explicit flush when outbound mode is enabled)
  - `apps/desktop/src-tauri/tauri.conf.json` (L23 replace `"csp": null` with strict CSP: `"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; connect-src 'self' http://127.0.0.1:8642 ws://127.0.0.1:8642; object-src 'none'; base-uri 'none'"`)
  - `apps/desktop/src/lib/api.ts` (`StatusInfo` add optional `network_mode?: "air_gapped" | "outbound_permitted"; outbound_permitted?: boolean; local_runtime_ready?: boolean`)
  - `apps/desktop/src/features/status/StatusBar.tsx` (replace misleading `"Online"` / `"Offline"` internet-probe badge with `"Air-Gapped · Zero Egress"` when `network_mode === "air_gapped"` or `!status.online`, and `"Outbound Relay Ready"` when explicitly permitted, while preserving `StatusBar.test.tsx` existing assertions!)
  - `services/agent/tests/integration/test_api.py` & `test_judge_regressions.py`
- **Step-by-Step Implementation Tasks:**
  1. Write a failing socket-trap test in `test_judge_regressions.py` that monkeypatches `socket.socket.connect` and `socket.create_connection` to fail immediately on any non-loopback IP/host (`not in {"127.0.0.1", "::1", "localhost"}`) and calls `build_default_app()`, `GET /status`, `GET /health`, `POST /sample-run`, and `GET /models/recommend`.
  2. Delete `_real_connectivity()` (`1.1.1.1:53`) in `app.py`. Replace with a passive `connectivity` predicate that returns `False` by default (true offline / air-gapped) and returns `True` **only** when `os.environ.get("NITI_ALLOW_OUTBOUND") == "1"` AND `os.environ.get("NITI_SMTP_HOST")` is set (still performing **zero** network I/O during `GET /status`!). Keep `TestBasicRoutes.test_status_reports_offline_and_outbox` green.
  3. Add an explicit runtime network-probe check inside `outbox_sender.py` / `flush_outbox` **only** when the user clicks "Flush Outbox" and `outbound_permitted` is enabled, probing only the configured `NITI_SMTP_HOST:port` (never `1.1.1.1` or any third-party DNS).
  4. Harden `apps/desktop/src-tauri/tauri.conf.json` replacing `"csp": null` with the loopback-only CSP above. Audit `apps/desktop/index.html`, `public/welcome.html`, and `src/**/*.css` to confirm zero Google Fonts, CDN scripts, or external URLs exist.
  5. Update `StatusBar.tsx` so `Air-Gapped · Zero Egress` is shown cleanly when offline/air-gapped (preserving `StatusBar.test.tsx` regex `/Offline · 1 in outbox/` when `online: false` and `outbox_pending > 0`, and `"Online"` / `"Air-Gapped"` logic cleanly without breaking existing unit tests—update/extend `StatusBar.test.tsx` carefully).
  6. Use Chrome DevTools (`chrome-devtools` skill) on `http://localhost:1420` to record 30 seconds of idle + sample-run network traffic and confirm **0** external requests leave localhost.
- **Pre-Existing Build Safeguards:**
  - `apps/desktop/src/features/status/StatusBar.test.tsx` asserts `expect(screen.getByText(/Offline · 1 in outbox/)).toBeDefined()` and `expect(screen.getByText("Online")).toBeDefined()`. Keep `StatusBar` rendering compatible with `StatusBar.test.tsx` (e.g., if `network_mode === "air_gapped"` is passed, display `"Air-Gapped · Zero Egress"`; if only `{ online: true, outbox_pending: 0, model: ... }` is passed in legacy unit tests, maintain compatibility or update `StatusBar.test.tsx` alongside explicit documentation).
  - Verify `OllamaClient` (`niti/llm/ollama.py`) uses `trust_env=False` (already set at L71!) and enforce loopback validation on `ollama_base_url` in `models.py` / `app.py` unless explicitly overridden.
- **Verification Commands & Acceptance Criteria:**
  - `Push-Location services\agent; uv run pytest -q; Pop-Location` -> socket-trap test passes with 0 non-loopback sockets.
  - `Push-Location apps\desktop; npx tsc --noEmit && npm run test && npm run build; Pop-Location` -> green.
- **Rollback Note:** Isolated to `security/egress.py`, `_real_connectivity` in `app.py`, `tauri.conf.json`, and `StatusBar.tsx`.

---

### Phase 3: Provenance-Backed Badges & AI Summary Numeric Grounding

- **Objective:** Stop labelling unverified LLM prose (`job_done`, `plan`) and non-math tool calls (`pdf.extract`, `mail.*`, `tracker.*`, failed tool runs) as `"Verified Math"`. Implement deterministic numeric grounding checks for AI summaries and fix misleading UI ledger copy.
- **Judge Critique Addressed:** *"Unverified AI summaries badged 'Verified Math'"*
- **Recommended Skills:** `test-driven-development`, `ui-design-brain`, `emil-design-eng`, `verification-before-completion`.
- **Files & Symbols to Touch:**
  - `services/agent/niti/core/events.py` (add `Provenance = Literal["deterministic_math", "deterministic_tool", "ai_summary_grounded", "ai_summary_unverified", "system"]`; add optional `provenance: Provenance | None = None` and `ungrounded_figures: list[str] = Field(default_factory=list)` to `StepEvent`)
  - *New:* `services/agent/niti/core/grounding.py` (`extract_numeric_tokens(text)` + `verify_summary_grounding(summary, verified_tool_payloads)` checking every rupee/number in LLM prose against numbers actually observed in `parse.*` / `tax.*` / `excel.*` tool outputs during the job)
  - `services/agent/niti/core/loop.py` (collect all successful `result.data` payloads during `run_agent`; stamp `provenance="ai_summary_unverified"` on `plan`, `deterministic_math` on passing `tax.*` / `excel.build_computation`, `deterministic_tool` on other passing tools, `system` on errors; run `verify_summary_grounding` before emitting `job_done` so `job_done` gets `ai_summary_grounded` or `ai_summary_unverified` — **never** `deterministic_math`!)
  - `services/agent/niti/api/app.py` (L435–450 `/sample-run` stamps `provenance="deterministic_math"` on `tax.reconcile` mismatch rows and `excel.build_computation` deterministic summary row)
  - `apps/desktop/src/lib/api.ts` (update `StepEvent` & `AuditInfo` types with optional `provenance` & `ungrounded_figures`)
  - `apps/desktop/src/features/feed/Feed.tsx` (replace L81–83 blanket `isVerifiedMath` rule with strict provenance logic: show `"Verified Math"` **only** when `!isError && event.provenance === "deterministic_math"`; show `"Tool Output"` for `deterministic_tool`; show `"AI Summary · Grounded"` (neutral/accent) or `"AI Summary · Unverified"` (amber warning tooltip listing `ungrounded_figures`) for `job_done`/`plan`!)
  - `apps/desktop/src/features/audit/Audit.tsx` (L38–44 fix `isDeterministicAction`: exclude `pdf.` and exclude any entry where `entry.detail.startsWith("failed")`! Only passing `tax.compute`, `tax.reconcile`, `excel.build_computation` earn `"Verified Math"`; L366 fix `"Append-only SQLite hash chain"` -> `"Append-only JSONL hash chain (audit.jsonl)"`; fix `BentoShowcase.tsx:55` `"inside local SQLite"` -> `"in local append-only audit ledger"`)
  - `apps/desktop/src/features/feed/Feed.test.tsx` & `apps/desktop/src/features/audit/Audit.test.tsx`
- **Step-by-Step Implementation Tasks:**
  1. Write failing TDD tests:
     - Backend (`test_agent_loop.py` + `test_judge_regressions.py`): `job_done` containing a hallucinated figure (e.g., `"Total tax is Rs. 99,999"` when `tax.compute` returned `97500`) receives `provenance="ai_summary_unverified"` and `ungrounded_figures=["99999"]`; `job_done` referencing `97,500` gets `ai_summary_grounded` (still NOT `deterministic_math`).
     - Frontend (`Feed.test.tsx`): render `job_done` with `provenance: "ai_summary_unverified"` and assert `"Verified Math"` is **absent** and `"AI Summary · Unverified"` is rendered; render `tool_result` with `provenance: "deterministic_math"` and assert `"Verified Math"` IS rendered; render `Audit` with failed `tax.compute` (`detail: "failed with ValueError: ..."`) and `pdf.extract` and assert neither gets `"Verified Math"`.
  2. Implement `services/agent/niti/core/grounding.py` (pure Python regex extracting Indian/plain integers & currency tokens from prose, normalizing commas/decimal `.00`, ignoring benign step numbers `1.`, `2.`, and comparing against flattened numeric values from tool payloads).
  3. Update `StepEvent` in `events.py` with default-safe fields so existing `StepEvent(...)` constructor calls in tests require zero edits.
  4. Wire provenance tagging into `loop.py` and `/sample-run` in `app.py`.
  5. Update `Feed.tsx` and `Audit.tsx` (making sure `Feed.tsx` handles legacy mock events in `Feed.test.tsx` where `provenance` is `undefined` conservatively: do NOT fall back to `"Verified Math"` when `provenance` is missing — only `provenance === "deterministic_math"` gets `"Verified Math"`!). Check `Feed.test.tsx` L5–19: it checks `"PLAN"`, `"TOOL"`, `"RESULT"`, `"Step plan"`, `"parse.form16"` — it does NOT assert `"Verified Math"` on `parse.form16`! Meanwhile `Audit.test.tsx` L31 uses `action: "tax.reconcile"` with valid JSON `detail` — keeping `tax.reconcile` (when non-failed) badged `"Verified Math"` preserves `Audit.test.tsx` 100%!
- **Pre-Existing Build Safeguards:**
  - Verify `StepEvent` keeps `ConfigDict(extra="forbid")` and `provenance` has default `None` so all existing backend unit tests constructing `StepEvent(kind=..., step=..., title=...)` pass unmodified.
  - Ensure `Audit.tsx` does NOT label failed `tax.*` entries or `pdf.extract` entries as `"Verified Math"`, while keeping successful `tax.reconcile` / `tax.compute` / `excel.build_computation` badged `"Verified Math"` so `Audit.test.tsx` stays green.
- **Verification Commands & Acceptance Criteria:**
  - `Push-Location services\agent; uv run ruff check . && uv run mypy niti && uv run pytest -q; Pop-Location` -> green.
  - `Push-Location apps\desktop; npx tsc --noEmit && npm run test && npm run build; Pop-Location` -> green.
- **Rollback Note:** Purely additive `StepEvent` metadata + UI badge filtering; reversible without schema migration.

---

### Phase 4: Two-Layer Authenticated Approvals & Audit Chain Binding

- **Objective:** Close the unauthenticated local API / approval hole so neither arbitrary local processes nor unverified UI callers can approve outbound emails, Tally actions, or outbox flushes without a valid session token and Partner PIN authorization, and bind every approval resolution cryptographically into `AuditLog`.
- **Judge Critique Addressed:** *"Approvals unauthenticated"*
- **Recommended Skills:** `brainstorming`, `test-driven-development`, `ui-design-brain`, `a11y-debugging`, `verification-before-completion`.
- **Files & Symbols to Touch:**
  - *New:* `services/agent/niti/security/auth.py` (`PartnerAuthStore` storing salted PBKDF2-HMAC-SHA256 PIN hash in `data/local/auth.json`; `SessionAuthManager` validating `X-Niti-Session-Token` and issuing/verifying short-lived HMAC-SHA256 `X-Niti-Approval-Token`s; `canonical_payload_sha256(tool_name, arguments)`)
  - `services/agent/niti/approvals/queue.py` (extend `PendingApproval` with `payload_sha256: str = ""`, `created_at: datetime`, `expires_at: datetime | None = None`; enforce expiry + optional expected `payload_sha256` match in `AsyncApprovalGate.resolve`)
  - `services/agent/niti/api/app.py`:
    - Require `X-Niti-Session-Token` on `/command`, `/jobs/*`, `/approvals/*`, `/outbox/*`, `/tally/*`, `/voice/transcribe`, `/clients*`, `/sample-run`, `/sample-workbook`, and `/ws` handshake (leave `GET /health` open for Tauri sidecar health gate).
    - Add `GET /auth/status` (`pin_configured`, `unlocked`, `approval_expires_at`), `POST /auth/setup-pin` (one-time PIN creation when unconfigured, requires session token), `POST /auth/unlock` (verifies Partner PIN, returns `approval_token` + TTL), `POST /auth/lock`, and `POST /auth/bootstrap` (for browser `npm run dev` mode only: strictly checks `Origin` is in `http://localhost:1420` / `http://127.0.0.1:1420` and returns the dev session token; disabled when Tauri provides `NITI_SESSION_TOKEN` via IPC!).
    - Require `X-Niti-Approval-Token` + `expected_payload_sha256` check on `POST /approvals/{item_id}/resolve` and `POST /outbox/flush` (and `POST /tally/*` in Phase 6).
    - Append `approval.approve` / `approval.edit` / `approval.reject` / `approval.auth_failed` (with `item_id`, `tool_name`, `payload_sha256`, `actor="partner_pin"`) to `ctx.services.audit`.
  - `apps/desktop/src-tauri/src/main.rs` & `Cargo.toml` (generate 32-byte CSPRNG `NITI_SESSION_TOKEN`, pass via env to `niti-sidecar`, expose via `#[tauri::command] fn get_session_token` to the trusted WebView)
  - `apps/desktop/src/lib/api.ts` & `ws.ts` (inject `X-Niti-Session-Token` & `X-Niti-Approval-Token` headers; send session token in WS connection; add `authStatus`, `setupPin`, `unlockPartner`, `lockPartner`)
  - `apps/desktop/src/features/approvals/Approvals.tsx` (add sleek Partner PIN setup/unlock gate inside the Executive Authorization Slip footer/rail when locked, TTL countdown pill, lock button, and explicit `401`/`403` error alert if wrong PIN entered—preventing `A`/`R` shortcuts from firing unauthenticated when locked!)
  - `services/agent/tests/integration/test_api.py` (adapt `make_ctx` test harness with test session/PIN helpers + add dedicated tests proving missing/bad session token, missing/bad approval token, expired gate, wrong PIN, and tampered `payload_sha256` return `401`/`403`/`409` and append `approval.auth_failed` to `AuditLog`)
- **Step-by-Step Implementation Tasks:**
  1. Write failing TDD security tests in `test_judge_regressions.py` & `test_api.py`:
     - Calling `POST /approvals/{id}/resolve` with no headers or missing `Origin` returns `401`.
     - Calling `POST /approvals/{id}/resolve` with valid `X-Niti-Session-Token` but no `X-Niti-Approval-Token` returns `401`.
     - Wrong PIN on `POST /auth/unlock` returns `403`, applies rate-limiting backoff (e.g., 5 attempts / 60s), and records `approval.auth_failed` in `AuditLog`.
     - Payload hash mismatch (`expected_payload_sha256` != pending item's `payload_sha256`) returns `409 Conflict` (TOCTOU protection).
  2. Implement `services/agent/niti/security/auth.py` using Python stdlib (`secrets`, `hmac`, `hashlib.pbkdf2_hmac`) with zero external crypto dependencies so CI stays minimal.
  3. Update `PendingApproval` and `AsyncApprovalGate` in `approvals/queue.py` (default `payload_sha256` computed cleanly in `wait_for` so `test_approval_gate.py` passes without modification!).
  4. Wire two-layer middleware & endpoints into `app.py` (`build_default_app` + `create_app`, keeping `auth` cleanly configurable on `AppContext` for unit tests).
  5. Update Rust `apps/desktop/src-tauri/src/main.rs` (`getrandom` / `rand` or lightweight std/uuid CSPRNG crate check—keep `Cargo.toml` minimal) to share `NITI_SESSION_TOKEN` between Rust and Python sidecar.
  6. Update `apps/desktop/src/lib/api.ts`, `ws.ts`, `App.tsx`, and `Approvals.tsx` with Partner PIN setup/unlock UI. Ensure `Approvals.test.tsx` and `ApprovalsDesk.test.tsx` keep passing (e.g., default `authUnlocked = true` when auth props are omitted in isolated unit tests, while `App.tsx` passes real `authState` from `/auth/status` + dedicated `Approvals.test.tsx` cases for locked/PIN-prompt states).
- **Pre-Existing Build Safeguards:**
  - `GET /health` MUST remain unauthenticated so `main.rs` `wait_for_backend` succeeds.
  - `ResolveRequest` in `app.py` currently has `ConfigDict(extra="forbid")`: keep `ResolveRequest` clean or add `expected_payload_sha256: str | None = None` explicitly so no `422` surprises occur.
  - `Approvals.tsx` `A`/`R` shortcuts must ONLY execute if partner session is unlocked; otherwise `A`/`R` focuses the PIN input cleanly (`a11y-debugging`).
- **Verification Commands & Acceptance Criteria:**
  - `Push-Location services\agent; uv run ruff check . && uv run mypy niti && uv run pytest -q --cov=niti --cov-fail-under=85; Pop-Location` -> green.
  - `Push-Location apps\desktop; npx tsc --noEmit && npm run test && npm run build; Pop-Location` -> green.
  - Optional Rust check (if Cargo installed locally): `Push-Location apps\desktop\src-tauri; cargo check; Pop-Location`.
- **Rollback Note:** `AppContext.auth` isolates all auth checks behind a clean dependency; Tauri IPC change is self-contained in `main.rs`.

---

### Phase 5: Real Client PDF Intake, Multi-Page & Real-World Parser Hardening

- **Objective:** Lift the sample-only restriction so CAs can create real clients, upload any real Form 16 / AIS / Bank Statement PDF (including password-protected and multi-page statements), inspect clear diagnostics for scanned PDFs, compute & download real client workbooks, and keep `client_01` ("Sharma sample") 100% functional.
- **Judge Critique Addressed:** *"Works only in part as submitted: PDF access sample-only"*
- **Recommended Skills:** `brainstorming`, `test-driven-development`, `systematic-debugging`, `ui-design-brain`, `verification-before-completion`.
- **Files & Symbols to Touch:**
  - `services/agent/niti/storage/db.py` (add `ClientRecord` & `ClientDocument` SQLModel tables: `client_id`, `display_name`, `pan`, `doc_type`, `filename`, `sha256`, `stored_path`, `uploaded_at`)
  - `services/agent/niti/tools/wiring.py` (add `clients_dir: Path` to `Services`; replace `sample_pdf` restriction with `resolve_allowed_pdf(value)` allowing canonicalized PDFs under **either** `samples_dir` or `clients_dir`; generalize `client_dir` & `excel_build` to resolve uploaded client folders in `clients_dir` OR sample folders in `samples_dir`, resolving docs via `ClientDocument` registry or standard prefixes)
  - `services/agent/niti/tools/pdf.py` (check `%PDF-` magic header, max 25 MB; support optional `password` via `pdfplumber.open(path, password=...)`; catch wrong/missing password with structured `PdfEncryptedError`; detect image-only/scanned PDFs (`0` chars across pages) with structured `PdfScannedError` instead of returning empty `""`)
  - `services/agent/niti/tools/parsers/__init__.py`, `bank.py`, `form16.py`, `ais.py`:
    - `bank.py`: iterate **all** tables across **all** pages (`for table in extract_tables(path)`), merge header-repeated rows, support missing `ref` (`"AUTO"` fallback), support `CR`/`DR` or Indian decimal paise rounding (flagging any non-integer paise precision explicitly rather than silently failing or dropping rows).
    - `form16.py` & `ais.py`: preserve fast Tier-1 exact synthetic parser (100% compatible with `test_parsers.py` & `eval/run_eval.py`) + add Tier-2 resilient real-world Indian TRACES Form 16 Part B / ITD AIS label synonyms (e.g., `"Gross Salary"`, `"Salary as per provisions contained in section 17(1)"`, `"Interest from Savings Bank"`, `"Interest from Deposit"`, `"Dividend"`, `"₹"` / `"INR"` / optional `.00` paise).
  - `services/agent/niti/api/app.py`:
    - Add `POST /clients` (create client profile in `ClientRecord` + `TrackerStore` + `data/local/clients/<client_id>/docs`),
    - Add `POST /clients/{client_id}/documents` (multipart or raw binary upload with `doc_type=form16|ais|bank`, optional header/form `password` never stored or logged, `%PDF-` check, SHA-256 audit log entry `document.upload`),
    - Add `GET /clients/{client_id}/documents` (list uploaded/sample documents & parse readiness),
    - Add `GET /clients/{client_id}/workbook` (download generated `<client_id>_computation.xlsx`, keeping `GET /sample-workbook` as alias for `client_01`),
    - Update `_run_job` (L205–210) so *any* `client_id` present in `clients_dir` OR `samples_dir` gets its real document paths injected into the agent prompt!
    - Update `POST /command` & `App.tsx` so active selected `client_id` is passed dynamically instead of hardcoded `"client_01"`.
  - `apps/desktop/src/lib/api.ts` (add `createClient`, `uploadClientDocument`, `clientDocuments`, `clientWorkbookUrl`)
  - `apps/desktop/src/features/clients/Clients.tsx` & `apps/desktop/src/App.tsx` (add **"+ New Client"** modal & **Form 16 / AIS / Bank PDF Uploader** with optional PDF password prompt, active-client selector on Workbench `CommandBar`, and dynamic workbook download URL).
- **Step-by-Step Implementation Tasks:**
  1. Write failing TDD tests:
     - `wiring.py`: test `excel.build_computation`, `parse.form16`, `parse.ais`, `parse.bank`, and `tax.reconcile` against a real-layout synthetic-but-non-sample PDF stored in `tmp_path/clients/custom_01/docs/`.
     - `pdf.py` & parsers: test multi-page 3-table bank statement PDF (ensuring rows from page 2 and page 3 aren't dropped!), password-protected PDF (`pypdf` encrypted fixture -> clean error without password, succeeds with password, password string absent from `AuditLog`), scanned image-only PDF -> clear `OCR_REQUIRED` error, and Tier-2 TRACES/ITD alternate labels.
     - Security path-traversal test: `../../etc/passwd` or symlink pointing outside `samples_dir` / `clients_dir` raises `ValueError`.
  2. Implement `ClientRecord` + `ClientDocument` in `storage/db.py` (using SQLite `create_all` non-destructively so existing `niti.db` upgrades seamlessly).
  3. Upgrade `tools/pdf.py` and `tools/parsers/{bank,form16,ais}.py` keeping all existing `test_parsers.py` and `eval/run_eval.py` assertions 100% intact.
  4. Update `Services` in `wiring.py` (`clients_dir: Path | None = None` defaulting cleanly so all existing `Services.create(...)` call sites in unit/integration tests keep working with zero signature breakage!).
  5. Add client creation, PDF upload, document listing, and dynamic workbook download endpoints in `app.py` (all protected by Phase 4 `X-Niti-Session-Token`).
  6. Update `Clients.tsx` and `App.tsx` with active-client context, `+ New Client` & PDF upload dropzones, while preserving every selector/button label checked by `Clients.test.tsx`.
- **Pre-Existing Build Safeguards:**
  - `Services.create(...)` in `test_wiring.py` and `test_api.py` passes 5 positional/keyword args (`db_path`, `calendar_path`, `excel_out_dir`, `audit_path`, `samples_dir`). Make `clients_dir: Path | None = None` optional (defaulting to `db_path.parent / "clients"`).
  - Never log PDF passwords in `AuditLog`, exception tracebacks, or `StepEvent` payloads.
  - Keep `eval/run_eval.py` and `scripts/generate_synthetic_clients.py --seed 2026` output 100% unchanged!
- **Verification Commands & Acceptance Criteria:**
  - `Push-Location services\agent; uv run ruff check . && uv run mypy niti && uv run pytest -q --cov=niti --cov-fail-under=85; Pop-Location` -> green.
  - `uv run --project services/agent python eval/run_eval.py --json` -> 20/20 clients exact.
  - `Push-Location apps\desktop; npx tsc --noEmit && npm run test && npm run build; Pop-Location` -> green.
- **Rollback Note:** `clients_dir` is additive alongside `samples_dir`; `POST /sample-run` and `/sample-workbook` remain untouched.

---

### Phase 6: Complete Tally Ledger Auto-Fill & Dual-Mode Integration

- **Objective:** Replace the `--navigation-only` stub that left the Tally Ledger Creation form blank with a complete, authenticated, dual-mode Tally integration: (A) native deterministic TallyPrime XML Gateway (`http://127.0.0.1:9000` + exportable `.xml` import file), and (B) full Vision Operator `fill-save` execution verified through `ledger_list.png` checkpoint—strictly using tool-derived figures (ADR-0004) and routed through the authenticated `AsyncApprovalGate` (ADR-0006).
- **Judge Critique Addressed:** *"Tally form left blank"*
- **Recommended Skills:** `brainstorming`, `test-driven-development`, `systematic-debugging`, `ui-design-brain`, `verification-before-completion`.
- **Files & Symbols to Touch:**
  - *New:* `services/agent/niti/tools/tally_xml.py` (`TallyLedgerSpec`, `build_ledger_envelope_xml(spec)` using `xml.etree.ElementTree`, `post_tally_xml(xml_str, endpoint="http://127.0.0.1:9000")` enforcing loopback-only host check, `export_tally_xml(spec, out_dir)`).
  - *New:* `services/agent/niti/operators/tally_flow.py` (`TallyLedgerPayload`, `build_tally_ledger_flow(payload)` defining complete subgoals: `gateway` -> `create-ledger` -> `fill-name` -> `fill-group` -> `fill-opening-balance` -> `save-confirm`, plus deterministic keyboard steps & VLM checkpoint guards).
  - `services/agent/niti/operators/vision.py` (fix `run_flow` L98–200 so multi-action subgoals advance via `per_subgoal_max_actions` without prematurely tripping `retries=2` on legitimate multi-field progress, and support optional `audit_payload_hash` + `done` check cleanly while keeping all 11 existing tests in `test_vision_operator.py` passing!).
  - `services/agent/niti/tools/wiring.py` (register `tally.create_ledger` — executing XML export / local port 9000 import from validated client computation/reconciliation figures — and `vision.run_tally_ledger` invoking `tally_flow` lazily with `real.py` only when `[vision]` is installed).
  - `config/policy.yaml` (classify `tally.*` as `needs_approval` alongside `vision.*`!).
  - `services/agent/niti/skills/tally-entry/SKILL.md` (update `allowed_tools` from phantom `[vision.run_flow, vision.screenshot, vision.act, tracker.update]` to real `[tally.create_ledger, vision.run_tally_ledger, tax.reconcile, tax.compute, tracker.update]`).
  - `scripts/rehearsal_runner.py` (replace `--navigation-only` default behavior with full `fill-save` scripted flow using `tally_flow.py`; keep `--navigation-only` only as an explicit diagnostic flag if needed, never used by the app).
  - `services/agent/niti/api/app.py`:
    - Replace raw unapproved `POST /tally/open-ledger-form` `--navigation-only` runner with `POST /tally/ledger-request` (and keep `/tally/open-ledger-form` either deprecated/redirected or requiring `client_id` + `mode: "xml" | "vision"` AND queueing a real `PendingApproval` on `ctx.gate` so nothing touches Tally without Partner PIN approval!).
    - Add `GET /clients/{client_id}/tally-xml` to download the generated TallyPrime import XML artifact.
  - `apps/desktop/src/lib/api.ts`, `apps/desktop/src/App.tsx`, `apps/desktop/src/shared/layout/TitleBar.tsx`, `apps/desktop/src/shared/layout/CommandPalette.tsx` (update "Post Ledger to Tally" button/action to open a clean Tally Ledger Review drawer pre-populated from the client's deterministic tool figures—choosing **Tally XML (Port 9000 / Export)** or **ScreenPilot Vision Fill & Save**, submitting into the authenticated Approval Queue).
- **Step-by-Step Implementation Tasks:**
  1. Write failing TDD tests:
     - `test_tally_xml.py`: verify `build_ledger_envelope_xml` generates well-formed XML with proper escaping (`&`, `<`), accurate `OPENINGBALANCE` / `PARENT` / `NAME`, and strictly rejects non-loopback endpoints (`http://evil.com:9000` -> `ValueError`).
     - `test_vision_operator.py`: add multi-action `fill-save` subgoal test (name -> tab -> group -> opening balance -> `Ctrl+A` -> `Y` -> `ledger_list` checkpoint pass) proving the form is filled & saved rather than aborted after 2 retries or left blank.
     - `test_api.py` & `test_judge_regressions.py`: verify `/tally/*` queues an authenticated `PendingApproval` (never executing unapproved!) and fails closed on CI without `[vision]` installed with a clear diagnostic rather than crashing imports (ADR-0002).
  2. Implement `tools/tally_xml.py` (pure stdlib XML + `httpx` loopback-only client; zero heavy dependencies).
  3. Implement `operators/tally_flow.py` and refine `operators/vision.py` loop progress tracking (`per_subgoal_max_actions` vs consecutive parse/no-op retry count).
  4. Register `tally.create_ledger` and `vision.run_tally_ledger` in `wiring.py` under `needs_approval` policy in `config/policy.yaml`, updating `tally-entry/SKILL.md`.
  5. Wire `/tally/ledger-request` through `ctx.gate` (authenticated via Phase 4 session + Partner PIN tokens!) and expose `tally_xml` download route in `app.py`.
  6. Update `App.tsx`, `TitleBar.tsx`, and `CommandPalette.tsx` so clicking **"Open / Fill Ledger in Tally"** triggers the full authenticated Fill & Save workflow (with XML fallback ready when running headless or on Linux/macOS without TallyPrime).
  7. Update `scripts/rehearsal_runner.py` and test both `--fake` and laptop `--runs 10` rehearsal mode.
- **Pre-Existing Build Safeguards:**
  - Strict ADR-0002 compliance: `tally_flow.py` and `wiring.py` must **never** import `pyautogui`, `mss`, `cv2`, or `numpy` at top level! Tests on CI run without `[vision]` installed.
  - Keep all 11 existing tests in `services/agent/tests/unit/test_vision_operator.py` green without breaking `run_flow(deps, flow, approved=...)` signature.
  - Maintain `Esc x2` kill switch, hard `max_actions` budget, and before/after screenshot SHA-256 audit entries in `AuditLog`.
- **Verification Commands & Acceptance Criteria:**
  - `Push-Location services\agent; uv run ruff check . && uv run mypy niti && uv run pytest -q --cov=niti --cov-fail-under=85; Pop-Location` -> green.
  - `uv run --project services/agent python scripts/rehearsal_runner.py --runs 3 --fake` -> `3/3 runs passed`.
  - `Push-Location apps\desktop; npx tsc --noEmit && npm run test && npm run build; Pop-Location` -> green.
- **Rollback Note:** Dual-mode design guarantees XML Tally export works even on machines without Tally GUI / `[vision]` installed.

---

### Phase 7: Documentation Honesty Audit, ADRs & Final End-to-End Acceptance Gate

- **Objective:** Align all documentation (`README.md`, `docs/DEMO.md`, `apps/desktop/FRONTEND_CONTRACT.md`, UI copy, and ADRs) 100% with actual code behavior, add ADRs for the new security & dual-mode Tally invariants, and run the complete full-story verification checklist.
- **Judge Critique Addressed:** Cross-cutting trust & documentation accuracy across all 6 critiques.
- **Recommended Skills:** `humanizer`, `requesting-code-review`, `chrome-devtools`, `a11y-debugging`, `verification-before-completion`, `finishing-a-development-branch`.
- **Files & Symbols to Touch:**
  - `docs/decisions/ADR-0003-tax-rules-as-versioned-data.md` (note `Decimal` + `ROUND_HALF_UP` enforcement)
  - `docs/decisions/ADR-0005-tauri-sidecar-shell.md` (amend: document per-session IPC secret + Partner PIN approval auth + strict Tauri CSP, replacing "no login" with "local single-firm Partner PIN gate")
  - *New:* `docs/decisions/ADR-0007-zero-egress-and-provenance.md` (zero outbound probes, passive air-gapped status, strict `Verified Math` vs `AI Summary` provenance gating)
  - *New:* `docs/decisions/ADR-0008-dual-mode-tally-and-client-intake.md` (safe multi-root client PDF vault + dual-mode Tally XML/Vision flow)
  - `README.md`, `docs/DEMO.md`, `START-HERE.md`, `apps/desktop/FRONTEND_CONTRACT.md` (update endpoints, auth flow, zero-egress claims, JSONL vs SQLite storage accuracy, client PDF upload demo steps, and Tally full-fill demo step)
  - `apps/desktop/src/features/clients/Clients.tsx` & `WelcomePage.tsx` (audit wording like `"Local Encrypted Ledger"` — change to `"Local SHA-256 Sealed Ledger"` unless actual SQLCipher DB encryption is enabled, so no unimplemented security claim exists anywhere in UI!)
- **Step-by-Step Implementation Tasks:**
  1. Audit every badge, footer, README section, and ADR against actual implementation (`rg` for `"Encrypted"`, `"SQLite hash chain"`, `"Decimal"`, `"offline"`, `"Verified Math"`, `"1.1.1.1"`). Remove or correct any overstated claim.
  2. Write `ADR-0007` and `ADR-0008` and update `ADR-0003`/`ADR-0005` + `FRONTEND_CONTRACT.md`.
  3. Run the complete Phase 7 automated verification suite + live DevTools inspection.
- **Verification Commands & Acceptance Criteria:**
  - Zero `xfail` tests remaining in `services/agent/tests/unit/test_judge_regressions.py` (all 6 converted to hard passing assertions!).
  - Full CI parity commands pass cleanly.

---

## 6. Final Master Verification Checklist (Pre-Submission Gate)

Run this exact verification gate before presenting the improved build:

### 6.1 Automated CI & Determinism Commands
```powershell
# 1. Backend lint, format, strict mypy, full pytest + >=85% coverage
Push-Location services\agent
uv run ruff check .
uv run ruff format --check .
uv run mypy niti
uv run pytest -q --cov=niti --cov-report=term-missing --cov-fail-under=85
Pop-Location

# 2. Synthetic sample reproducibility & eval accuracy (client_01 Rs. 14,200 intact)
uv run --project services\agent python scripts/generate_synthetic_clients.py --seed 2026 --out data/samples
git diff --exit-code data/samples
uv run --project services/agent python eval/run_eval.py --json

# 3. Vision rehearsal dry-run (CI-safe)
uv run --project services\agent python scripts/rehearsal_runner.py --runs 3 --fake

# 4. Frontend typecheck, unit tests, and production bundle
Push-Location apps\desktop
npx tsc --noEmit
npm run test
npm run build
Pop-Location
```

### 6.2 Live Judge-Critique Smoke Checklist
- [ ] **Critique 1 (No Float Tax Math):** `config/tax_rules/FY2025-26.yaml` rates quoted as strings; AST check on `niti/tools/tax/` finds `0` floats; all `test_tax_compute.py` goldens & Hypothesis invariants pass under `Decimal(..., ROUND_HALF_UP)`.
- [ ] **Critique 2 (True Zero-Egress Offline):** `1.1.1.1:53` probe removed; Chrome DevTools Network panel shows **0** requests outside `127.0.0.1:8642` / `localhost:1420` across welcome -> sample run -> status polling; Tauri `csp` locked down.
- [ ] **Critique 3 (Honest Provenance Badges):** `job_done` AI summaries display `AI Summary · Grounded` or `AI Summary · Check Figures` (never `Verified Math`); failed tools and `pdf.extract` never show `Verified Math`; only passing `tax.*` and `excel.build_computation` show `Verified Math`.
- [ ] **Critique 4 (Authenticated Approvals):** Direct `curl`/PowerShell `POST /approvals/{id}/resolve` without session + Partner PIN approval tokens returns `401`/`403` and writes `approval.auth_failed` to `AuditLog`; valid Partner PIN unlock approves, verifies `payload_sha256`, and writes hash-chained `approval.approve`.
- [ ] **Critique 5 (Real Client PDF Intake):** Creating a brand-new client via UI/API, uploading real multi-page Bank Statement + Form 16 + AIS PDFs (including password-protected test PDF), running reconciliation & tax computation, and downloading `<client_id>_computation.xlsx` succeeds end-to-end while `"Sharma sample"` (`client_01`) continues working untouched.
- [ ] **Critique 6 (Tally Form Actually Filled):** Approving a Tally ledger request executes full fill + save (`--navigation-only` removed from production path), generates valid Tally `<ENVELOPE>` XML (`127.0.0.1:9000` or `.xml` export), and logs before/after screenshot hashes or XML import SHA-256 into `AuditLog`.
- [ ] **Pre-Existing Highlights Intact:** Local Qwen (`qwen3:4b`) plan/tool loop, `faster-whisper` voice STT (`POST /voice/transcribe`), ₹14,200 `savings_interest` discrepancy detection, and `AuditLog.verify_chain() == True` all verified green.
