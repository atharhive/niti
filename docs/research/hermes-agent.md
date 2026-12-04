# Hermes Agent — research note (read-only study)

Source: local checkout at `/home/ubuntu/.hermes/hermes-agent/`
(`NousResearch/hermes-agent`, MIT, Python). Studied from source; nothing built.

## Architecture summary

Hermes Agent is a single-user, multi-provider Python agent ("the
self-improving AI agent — creates skills from experience"). The loop is a
serialized per-turn tool-call loop with typed tools, retries, compaction, and a
finalizer — **not** a named plan→act→observe→reflect cycle. Multi-provider
adapters (OpenAI/Anthropic/Codex/Bedrock/…) sit alongside an OpenAI-compatible
local path that Ollama/llama.cpp/LM Studio/vLLM all ride via `base_url`.

Subsystems relevant to Niti:

- **Skills**: `SKILL.md` + YAML frontmatter. A compact index (name + description
  truncated to 60 chars in the prompt) is always present; the full body loads
  lazily via `skill_view(name)`. Validator (`tools/skill_manager_tool.py`)
  enforces `name` (≤64), `description`, and a non-empty body. Precedence tiers:
  project > local profile > `skills.create_dir` > `skills.external_dirs`;
  same-tier name collisions are refused, never guessed. Support files live in
  `references/`/`templates/`/`scripts/`/`assets/` (progressive disclosure).
  Preprocessing supports `${HERMES_SKILL_DIR}` tokens and a gated inline-shell
  `!`cmd`` DSL (off by default, disabled for community-hub skills).
- **Approvals**: `tools/approval.py` owns a layered gate. Deterministic
  **floors** run first and never reach a prompt: a hardline blocklist
  (root-wipe/block-device/shutdown), `sudo -S` password-piping, and user
  `approvals.deny` fnmatch globs — all fire even under `--yolo`/`mode=off`.
  Above the floor: `approvals.mode` = `smart` (default) / `manual` / `off`,
  with a Codex-inspired guardian LLM (`APPROVE`/`DENY`/`ESCALATE`) that strips
  shell comments and XML-wraps untrusted command text. A permanent
  `command_allowlist` stores "always approve" entries. A denial circuit breaker
  (3 consecutive guardian DENYs) escalates to a hard stop. Non-interactive
  contexts (`cron_mode`/`single_query_mode`/`unattended_mode`) default to
  `deny`. The YOLO env flag is frozen at import so a prompt-injected skill
  cannot flip it mid-session.
- **Memory**: two layers. (a) SQLite `state.db` (sessions, messages,
  transcripts, WAL) via the `hermes_state_*.py` family. (b) Curated file memory
  `MEMORY.md` (agent notes) + `USER.md` (user profile) under
  `~/.hermes/memories`, entries joined by `§`, written atomically, and
  scanned for injection/exfil threat patterns **before** write. A pluggable
  provider interface (builtin + at most one external plugin) with per-turn
  prefetch/recall and a trivial-prompt gate. Profiles isolate via a
  ContextVar-scoped `HERMES_HOME` + per-turn secret scope.
- **Local models**: provider `custom`/`ollama`/`vllm`/`llamacpp`/`lmstudio` +
  `base_url`. Ollama `num_ctx` is auto-detected via `/api/show` and capped by
  `model.context_length` (Ollama otherwise defaults to 2048). A managed
  llama.cpp runtime has `/health` checks, live load/prefill progress, a stale
  stream breaker, and longer timeouts for local cold starts.

## Key files

- `agent/prompt_builder.py` — system prompt + skills index assembly.
- `agent/skill_utils.py` — frontmatter parsing, precedence tiers, 60-char
  description extraction, platform/env gating.
- `agent/skill_preprocessing.py` — template tokens + gated inline-shell DSL.
- `tools/skill_manager_tool.py` — `skill_manage` validator (name/description/body).
- `tools/approval.py` — gate flow + per-session approval/yolo/allowlist state.
- `tools/approval_detection.py` — hardline vs dangerous regex pattern tables.
- `tools/approval_floors.py` — pre-gate blocks + permanent allowlist match.
- `tools/approval_smart.py` — guardian LLM verdicts and anti-injection wrapping.
- `agent/memory_manager.py` + `agent/memory_provider.py` + `tools/memory_tool_store.py`
  — memory fan-out, provider interface, curated store.
- `hermes_state_dbfile.py` (+ the `hermes_state_*.py` family) — SQLite state/WAL.
- `agent/agent_init_ollama.py` + `agent/chat_completion_local.py` — Ollama
  num_ctx detection and llama-server streaming/health.
- `hermes_cli/config_defaults.py` — approval/plugin/hook config schema.

## Patterns to adopt for Niti

- **Compact always-on skill index + lazy full load.** Name + ≤60-char
  description as the injection trigger; full `SKILL.md` only on `skill_view`.
  This is literally Niti's "only relevant skills are injected into context."
- **Description-as-trigger convention.** The first ~57-60 chars of `description`
  must be a self-contained "use when" — adopt this so the index is the selector.
- **Layered approvals with deterministic floors.** Hardline + deny-globs that
  fire even under the bypass flag, above a per-mode policy — map Niti's
  email/financial/vision-typing gates onto "dangerous category → human
  approval," and keep the floors fully deterministic.
- **Denial circuit breaker.** N consecutive denials → hard-stop instruction. A
  4b model will otherwise retry rephrased risky actions forever.
- **Bypass flag frozen at startup.** Read the env/flag once at import so a
  prompt-injected instruction can't escalate. Apply to Niti's approval bypass.
- **Curated file memory with scan-before-write.** `MEMORY.md`/`USER.md`,
  delimiter-joined, atomic, threat-scanned — a minimal, debuggable persistent
  store that mirrors Niti's per-client memory, with injection defense built in.
- **Default-deny in non-interactive contexts.** cron/single-query/unattended →
  `deny` — risky actions should never silently auto-approve headless.
- **Ollama `num_ctx` auto-detect + clamp.** Without it Ollama serves a 2048
  window; Niti must send `num_ctx` explicitly to use qwen3:4b's real window.

## Patterns to reject (and why)

- **Smart/guardian LLM approval.** A second inference per risky action is wrong
  on 2 GB / 4b; use deterministic patterns + human approval instead.
- **The turn-recovery/compaction/finalization matrix** (dozens of
  `turn_*.py`, `conversation_compression_*.py`) — Niti needs a step budget +
  JSON repair + backoff, not this machinery.
- **Multi-provider credential pool/rotation/billing/usage pricing** — Niti has
  one Ollama endpoint.
- **Plugin host + git-class plugin installs + security scanning** — heavy;
  Niti's skills are static `SKILL.md` files.
- **The 60+ tool catalog** (browser/CUA/vision/TTS/MCP/connectors) — Niti keeps
  a small set of typed Pydantic tools.
- **In-process Python plugin isolation and shell-hook consent ledger** —
  unneeded attack surface for a single-user local agent.

## License note

MIT License, Copyright (c) 2025 Nous Research. Patterns may be adopted freely;
preserve the notice when copying code.
