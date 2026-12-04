# OpenClaw — research note (read-only study)

Source: `https://github.com/openclaw/openclaw` @ `2026.12.2` (depth-1 clone, `/tmp/research/openclaw`).

## Architecture summary

OpenClaw is a TypeScript pnpm monorepo (Node runtime), described upstream as a
"multi-channel AI gateway with extensible messaging integrations." The agent
core is separable from the channel/gateway plumbing (Telegram/Slack/etc.), which
this study deliberately ignores.

The agent loop is **not** a named plan→act→observe→reflect cycle. It is a
serialized, per-session ReAct-style turn: intake → context assembly → model
inference → tool execution → streaming → persistence, wrapped in bounded
recovery/retry, model fallback, compaction, and a "finalization pass" that turns
a settled-but-unanswered turn into a reply (or a recorded failure, never a
fabricated answer). There is no planning phase before acting; "runtime-plan"
under `src/agents/` is auth/model materialization, not task planning.

Key subsystems relevant to Niti:

- **Skills**: `SKILL.md` + YAML frontmatter (AgentSkills spec). Eight precedence
  tiers (workspace > project > personal > managed > workshop > bundled >
  extra dirs). Gating separates *inventory* vs *readiness* vs *visibility*.
  Skills are injected as a compact XML directory (name+description+location,
  ~24 tok/skill) with lazy full-body load via `skills_search`/`skills_read`
  tools; `disable-model-invocation` keeps niche skills entirely out of the
  prompt. Snapshot at session start, fs-watch refresh, prompt char budget.
- **Memory**: plain files + one SQLite index, in five tiers (instructions,
  curated core, episodic, prospective, review). Every fact carries
  **provenance** (`owner`/`agent`/`untrusted`/`system`) stored in SQLite
  columns the model cannot forge via prose. Promotion into long-term memory is
  gated (rule-based "dreaming" + bounded LLM consolidation). Recall has two
  lanes: a zero-model-call lane (bootstrap + ranked search + trigger injection)
  and an escalation sub-agent only when recall intent is detected.
- **Approvals**: host-exec approval with five modes (`deny`/`allowlist`/`ask`/
  `auto`/`full`), each resolving to a (security, ask) pair. Effective policy is
  the *stricter* of tool policy and approval policy. `auto` adds an LLM
  auto-reviewer (allow/deny/ask). Approved commands are **bound** to exact
  executable realpath (+ content hash if writable), cwd, argv, env, re-checked
  immediately before launch. A separate operator `security.installPolicy`
  command gates skill installs.

## Key files

- `docs/concepts/agent-loop.md` — full turn lifecycle: hooks, queueing, tool
  execution, compaction/retry, timeouts, where runs end.
- `docs/concepts/memory-architecture.md` — tier model, provenance, dreaming
  consolidation, two-lane recall, anti-poisoning security model.
- `docs/concepts/memory.md` — memory overview and configuration knobs.
- `docs/tools/skills.md` — skill loading, precedence, gating, lazy
  search/read, token budget, SKILL.md frontmatter reference.
- `docs/tools/creating-skills.md` — authoring a custom skill end to end.
- `docs/tools/permission-modes.md` — the five exec modes and their semantics.
- `docs/tools/exec-approvals.md` — approval guardrail: command binding, ask
  fallback, policy storage.
- `src/agents/runtime/` — embedded agent runtime entry (`runEmbeddedAgent`).
- `src/agents/sessions/` — session, compaction, and loop-correctness code.
- `src/skills/` — skill discovery/loading/security implementation.
- `src/context-engine/` — context assembly (see `docs/concepts/context-engine.md`).
- `skills/*/SKILL.md` — dozens of bundled skill examples (github, obsidian, …).

## Patterns to adopt for Niti

- **Lazy skill injection.** Compact name+description+location directory in the
  prompt; full `SKILL.md` read on demand. Perfect for qwen3:4b's small window.
- **Declarative readiness gating.** `metadata.openclaw.requires`
  (bins/env/config/os) computes eligibility at load time — matches Niti's
  "allowed tools" frontmatter idea.
- **Provenance-as-security.** Origin class as an unforgeable DB column;
  untrusted content is structurally barred from the curated core and
  auto-injection; taint propagates within a turn. Strong fit for Niti's
  per-client SQLite memory.
- **Two-lane recall.** Rule-based lane (bootstrap + ranked search with
  recency/importance decay + trigger phrases) costs zero model calls; the
  sub-agent lane runs only on recall intent. Keeps recall cheap on low RAM.
- **Write path as the security boundary.** Offload curation off the reply
  path; promotion is gated structurally rather than by content inspection.
- **Layered approvals with a floor below the bypass.** A hardline blocklist
  and user deny-globs fire even under `yolo`/`mode=off`. Adopt the "floors can
  only tighten, never loosen" rule for Niti's policy engine.
- **Command binding.** Re-resolve executable realpath (+ content hash) between
  approval and launch to close TOCTOU on approved shell commands.

## Patterns to reject (and why)

- **Gateway/channel machinery** (queue steering, multi-user, multi-channel,
  node/iroh distribution) — Niti is a single client; wholesale irrelevant.
- **Snapshot/watch/refresh + multi-root precedence + managed skill-library
  revisions** — heavyweight; Niti needs one skills directory and static load.
- **Nightly LLM "dreaming" consolidation sweep** — a full model turn per
  night is too costly on 2 GB / 4b; adopt the provenance *gating*, not the
  consolidation pass.
- **LLM auto-reviewer for approvals** — doubles model spend per risky action;
  Niti's email/financial/vision gates should be deterministic allow/deny +
  human, not a second 4b inference.
- **Multi-runtime abstraction** (Codex/Anthropic/native harnesses) and the
  48 h attempt-budget/timeout matrix — one Ollama runtime needs none of it.
- **Elaborate stuck-session diagnostics, WAL/queue fencing, audit ledgers** —
  complexity beyond Niti's step-budget + JSON-repair + backoff loop.

## License note

MIT License, Copyright (c) 2026 OpenClaw Foundation. Patterns may be adopted
freely; preserve the notice when copying code.
