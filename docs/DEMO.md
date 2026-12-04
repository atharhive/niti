# DEMO.md — the laptop runbook

Everything below happens on the **demo laptop** (16 GB RAM, RTX 2050, Windows
or Linux). The CI/VPS runs none of it: no model, no GPU, no display.

## 0. Machine prep (once)

```bash
# repo
git clone https://github.com/atharhive/niti && cd niti

# python sidecar deps (light core + dev)
make install

# heavy extras — the demo laptop ONLY (GPL piper stays optional, ADR-0002)
cd services/agent
uv pip install -e ".[voice]"     # faster-whisper + piper
uv pip install -e ".[vision]"    # mss + pynput + pyautogui + opencv

# ollama
curl -fsSL https://ollama.com/install.sh | sh          # linux
ollama pull qwen3:4b
ollama pull qwen2.5vl:3b

# piper voices (GPL, optional voice component)
mkdir -p ~/.local/share/piper-voices
# from https://huggingface.co/rhasspy/piper-voices:
#   en/en_IN/default/medium/en_IN-default-medium.onnx (+ .json)
#   hi/hi_IN/pratham/medium/hi_IN-pratham-medium.onnx (+ .json)
cp en_IN-default-medium.* hi_IN-pratham-medium.* ~/.local/share/piper-voices/
```

## 1. Verify the deterministic core (no model needed)

```bash
make samples       # regenerate the 20 synthetic clients (seed 2026)
make test          # ~260 tests, mocked, fast
make lint typecheck
uv run --project services/agent python eval/run_eval.py --json
# expect: 20 clients · 5/5 planted mismatches · 100% fields correct
```

## 2. Run the sidecar + UI

```bash
# terminal 1 — python sidecar
make dev            # uvicorn niti.main:app on 127.0.0.1:8642
# terminal 2 — web UI (use this for a quick rehearsal)
cd apps/desktop && npm install && npm run dev
# open http://localhost:1420 — onboarding shows:
#   "RTX 2050 · 4 GB VRAM · 16 GB RAM -> qwen3:4b + qwen2.5vl:3b"
```

The Tauri shell (`apps/desktop/src-tauri`) wraps the same UI and spawns the
sidecar as a bundled binary; it is built **only on the laptop**:

```bash
cd apps/desktop
# sidecar binary (pyinstaller or `uv run python -m niti.main serve` wrapper):
#   package niti into binaries/niti-sidecar per tauri.conf externalBin
npm run tauri build   # needs rust + tauri-cli v2
```

## 3. Tally setup for the vision climax

- Install TallyPrime (Educational mode is fine) OR use the fallback target:
  LibreOffice Calc / a mock "legacy accounting" window. The operator is
  app-agnostic; configure the flow in `niti/skills/tally-entry/SKILL.md`.
- Capture the three reference screenshots for checkpoints (Gateway of Tally,
  Ledger creation form, Ledger list) into
  `services/agent/tests/fixtures/tally/` as `gateway.png`, `ledger_form.png`,
  `ledger_list.png` (see `niti/operators/real.py`).

## 4. Vision rehearsal (F8.2.5 — do this the night before)

```bash
# fake pass (CI-safe sanity): 3/3 expected
uv run --project services/agent python scripts/rehearsal_runner.py --runs 3 --fake
# real pass on the laptop, Tally open:
uv run --project services/agent python scripts/rehearsal_runner.py --runs 10
```

**Demo gate: >= 9 of 10 runs PASS before you take the stage.** Record the
run table (pass/fail + seconds) in this file under "Rehearsal log" below.
Kill switch on stage: press **Esc twice** — Niti stops instantly.

## 5. The 3-minute demo (section 10 of the brief)

| Step | Do this | Expected |
|---|---|---|
| 1 | Open Niti | Hardware scan card -> qwen3:4b + vision add-on |
| 2 | **Unplug Wi-Fi** | Status bar flips to "Offline" |
| 3 | Type (or push MIC and say) *"Sharma ji ka ITR ready karo"* | Transcript appears; plan streams into the feed |
| 4 | Watch the feed | 3 documents read -> "savings_interest" mismatch flagged |
| 5 | Watch | The computation workbook opens, mismatch cell in red |
| 6 | Watch | Email drafted -> approval queue; follow-up booked; tracker updated |
| 7 | Edit one word, tap **Approve** | "Offline · 1 in outbox" |
| 8 | Say *"Ab Tally mein Sharma ka ledger bana do"* | Vision mode: overlay, cursor drives Tally, checkpoint PASS |
| 9 | Open the Audit tab, click **Verify integrity** | Every step listed; CHAIN VERIFIED |
| 10 | **Plug Wi-Fi back** | Outbox flushes to 0; Niti speaks the summary |
| 11 | Show `eval/report.md` | 20 clients · 5/5 caught · 100% fields · minutes vs manual |

## 6. Required pre-demo checklist

- [ ] `make test` green on the laptop
- [ ] rehearsal >= 9/10 recorded below
- [ ] **backup screen recording** of a full successful run (play it if
      anything live fails — never fake it silently, tell the judges it's the
      recording)
- [ ] Ollama has both models loaded (`ollama ps`)
- [ ] laptop on airplane-mode toggle within arm's reach
- [ ] SMTP relay configured (`NITI_SMTP_HOST/USER/PASSWORD`) or the outbox
      demo points at a local catch-all (FakeSmtp mode via env
      `NITI_SMTP_FAKE=1` — document which one you use)

## Rehearsal log

<!-- fill in before the demo -->
| Date | Runs | Passes | Notes |
|---|---|---|---|
| — | — | — | — |
