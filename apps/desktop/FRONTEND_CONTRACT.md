# FRONTEND_CONTRACT.md

> **Audit Scope:** Read-only architectural & contract baseline for `feat/corporate-ui` prior to Phases 1–6 refactor.  
> **Git Branch:** `feat/corporate-ui` (HEAD `c3d18b9`)  
> **Frontend Workspace Root:** `apps/desktop`  
> **Frozen Backend Reference:** `services/agent/niti/api/app.py` (do not mutate `services/agent/`)

---

## 1. Workspace & Toolchain Snapshot

- **Git Branch:** `feat/corporate-ui` (`c3d18b9dfbef54eac3231616565eb6a8fb66b08f`)
- **Frontend Root Path:** `apps/desktop`
- **Desktop Shell Root:** `apps/desktop/src-tauri` (Tauri v2 thin launcher)

### Package & Toolchain Matrix

> **Important Version Drift Note:** `apps/desktop/package.json` and `apps/desktop/package-lock.json` declare `vite@^8.4.1`, `vitest@^5.1.2`, and `@vitejs/plugin-react@^6.3.1`, whereas `apps/desktop/node_modules/` currently has `vite@6.4.6`, `vitest@2.1.9`, and `@vitejs/plugin-react@4.7.0` installed on disk. Do not run an unplanned `npm ci` / `npm install` without validating Vite 8 / Vitest 5 compatibility.

| Layer | Package / Tool | `package.json` Spec | `package-lock.json` | Installed (`node_modules`) | Notes / Config Source |
|---|---|---|---|---|---|
| UI Runtime | `react` | `^19.0.0` | `19.3.1` | `19.3.1` | `StrictMode` root in `src/main.tsx` |
| DOM Renderer | `react-dom` | `^19.0.0` | `19.3.1` | `19.3.1` | Mounts `#root` in `index.html` |
| Build Tool | `vite` | `^8.4.1` | `8.4.1` | `6.4.6` | `vite.config.ts` (`port: 1420`, `strictPort: true`) |
| React Plugin | `@vitejs/plugin-react` | `^6.3.1` | `6.3.1` | `4.7.0` | Loaded in `vite.config.ts` |
| Type System | `typescript` | `^5.7.2` | `5.9.3` | `5.9.3` | `tsconfig.json` (`strict: true`, `ES2022`, `react-jsx`) |
| CSS / Utility | `tailwindcss` + `@tailwindcss/vite` | `^4.0.0` | `4.3.5` | `4.3.5` | CSS-first v4 (`@import "tailwindcss";` + `@theme` in `src/styles.css`) |
| 3D / WebGL | None (`three`, `@react-three/*`) | — | — | **Not installed** | Current cube in `public/welcome.html` is pure HTML + CSS 3D |
| Animation | None (`framer-motion`, `motion`) | — | — | **Not installed** | Current motion uses CSS `@keyframes` / `transition` |
| Icons | None (`lucide-react`) | — | — | **Not installed** | `welcome.html` uses HTML `&rarr;` entity; SVG icons are static assets |
| Test Runner | `vitest` | `^5.1.2` | `5.1.2` | `2.1.9` | `vite.config.ts` (`environment: "jsdom"`, `globals: true`) |
| DOM Test Env | `jsdom` | `^25.0.1` | `25.0.1` | `25.0.1` | Configured in `vite.config.ts` |
| Testing Utils | `@testing-library/react` / `dom` | `^16.1.0` / `^10.4.0` | `16.3.3` / `10.4.2` | `16.3.3` / `10.4.2` | React 19 compatible |
| Desktop Shell | Tauri (`tauri`, `tauri-build`) | `2` (`Cargo.toml`) | — | — | `src-tauri/tauri.conf.json` (`1180x760`, min `900x600`, `csp: null`) |

### `tsconfig.json` Compiler Flags

```json
{
  "target": "ES2022",
  "lib": ["ES2022", "DOM", "DOM.Iterable"],
  "module": "ESNext",
  "moduleResolution": "bundler",
  "jsx": "react-jsx",
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noFallthroughCasesInSwitch": true,
  "skipLibCheck": true,
  "isolatedModules": true,
  "noEmit": true,
  "types": ["vitest/globals"],
  "include": ["src"]
}
```

### Exact CLI Commands (Run inside `apps/desktop`)

- **Dev server:** `npm run dev` -> `vite` (serves on `http://localhost:1420`, `strictPort: true`)
- **Typecheck:** `npm run typecheck` -> `tsc --noEmit` (note: `"check": "tsc -b --noEmit || true"` masks errors and must not be used as a verification gate)
- **Tests:** `npm test` -> `vitest run` (`npm run test:watch` -> `vitest`)
- **Build:** `npm run build` -> `tsc -b && vite build` (outputs to `apps/desktop/dist`)

---

## 2. Frozen Backend & Utility Contracts (`DO NOT BREAK`)

All sidecar HTTP and WebSocket communication targets `http://127.0.0.1:8642` / `ws://127.0.0.1:8642` (`services/agent/niti/api/app.py`).  
Backend enforces:
- `CORSMiddleware` allowing `http://127.0.0.1:8642`, `http://localhost:8642`, `http://127.0.0.1:1420`, `http://localhost:1420` (`GET`, `POST`, `Content-Type`).
- `check_origin` middleware returning `403 {"detail": "Untrusted browser origin"}` for non-listed `Origin` headers.
- `TrustedHostMiddleware` (`allowed_hosts=["127.0.0.1", "localhost"]`) in `build_default_app()`.
- Pydantic `ConfigDict(extra="forbid")` on `CommandRequest` and `ResolveRequest` — never send extra keys on `POST` payloads.

### 2.1 `apps/desktop/src/lib/api.ts`

Internal base URL: `const BASE = "http://127.0.0.1:8642";`  
Internal helpers: `get<T>(path: string): Promise<T>`, `post<T>(path: string, body: unknown): Promise<T>` (throws `Error("${path} -> ${response.status}")` when `!response.ok`).

#### Exported TypeScript Interfaces

```ts
export interface StatusInfo {
  online: boolean;
  outbox_pending: number;
  model: string;
}

export interface Recommendation {
  hardware: {
    gpu_model: string | null;
    total_ram_gb: number;
    vram_gb: number | null;
  };
  recommendation: {
    tier_id: string;
    text_model: string;
    vision_model: string | null;
    label: string;
    warning: string | null;
  };
}

export interface StepEvent {
  kind: string;
  step: number;
  title: string;
  detail: string | null;
  ts: string;
}

export interface JobState {
  id: string;
  status: string;
  events: StepEvent[];
  outcome: { status: string; summary: string; steps_used: number } | null;
}

export interface PendingApproval {
  id: string;
  tool_name: string;
  description: string;
  arguments: Record<string, unknown>;
}

export interface AuditInfo {
  entries: { seq: number; action: string; detail: string; ts: string }[];
  verified: boolean;
}
```

#### Exported `api` Client & Verified Backend Endpoints

| Client Method | TypeScript Signature | HTTP Method & Path | Request Payload | Verified Backend Response (`services/agent/niti/api/app.py`) |
|---|---|---|---|---|
| `api.sample` | `() => Promise<StepEvent[]>` | `POST /sample-run` | `{}` | `list[StepEvent]` (`tool_result` rows + `job_done` `"Draft workbook ready"`; registered on `build_default_app()`) |
| `api.health` | `() => Promise<{ status: string }>` | `GET /health` | — | `{"status": "ok"}` |
| `api.status` | `() => Promise<StatusInfo>` | `GET /status` | — | `{"online": bool, "outbox_pending": int, "model": str}` (`approved + draft`) |
| `api.recommendation` | `() => Promise<Recommendation>` | `GET /models/recommend` | — | `{"hardware": HardwareInfo, "recommendation": ModelChoice}` (backend `hardware` also returns `os`, `cpu`, `gpu_vendor`, `apple_silicon`, `detection_failures`) |
| `api.command` | `(instruction: string, clientId: string \| null) => Promise<{ job_id: string }>` | `POST /command` | `{ instruction, client_id: clientId, wait: false }` | `{"job_id": string}` (`CommandRequest` forbids extra fields) |
| `api.job` | `(id: string) => Promise<JobState>` | `GET /jobs/${id}` | — | `{"id", "status", "events", "outcome"}` (`status`: `"running" \| "done" \| "handoff" \| "budget_exceeded"`; `404` if missing) |
| `api.approvals` | `() => Promise<PendingApproval[]>` | `GET /approvals/pending` | — | `PendingApproval[]` |
| `api.resolveApproval` | `(id: string, decision: "approve" \| "edit" \| "reject", args?: Record<string, unknown>) => Promise<{ resolved: string }>` | `POST /approvals/${id}/resolve` | `{ decision, args: args ?? null }` | `{"resolved": item_id}` (`ResolveRequest` forbids extra fields; `422` bad decision, `404` missing id) |
| `api.outbox` | `() => Promise<Record<string, number>>` | `GET /outbox` | — | `{"draft": int, "approved": int, "sent": int, "rejected": int}` |
| `api.flushOutbox` | `() => Promise<{ sent: number; offline: boolean }>` | `POST /outbox/flush` | `{}` | `FlushReport` (`{"sent": int, "offline": bool}`) |
| `api.audit` | `() => Promise<AuditInfo>` | `GET /audit` | — | `{"entries": AuditEntry[], "verified": bool}` (each `AuditEntry` also carries `prev_hash`, `hash`) |
| `api.clients` | `() => Promise<{ tracker: { client_id: string; status: string; pending_items: string[] }[]; outbox: Record<string, number> }>` | `GET /clients` | — | `{"tracker": TrackerEntry[], "outbox": dict[str, int]}` |

#### Direct Endpoint Calls Outside `lib/api.ts` (Currently Inline in Components)

| Caller File | Endpoint & Method | Request / Body | Verified Backend Behavior (`app.py`) |
|---|---|---|---|
| `src/App.tsx` (lines 94–97) | `POST http://127.0.0.1:8642/tally/open-ledger-form` | Empty body | Sleeps 5s, runs `scripts/rehearsal_runner.py --runs 1 --navigation-only` under `asyncio.Lock()`. Returns `200 {"message": "Ledger Creation form reached."}`, `409` if locked or failed (`detail`), `504` on 300s timeout |
| `src/App.tsx` (line 201) | `GET http://127.0.0.1:8642/sample-workbook` | Anchor download (`<a href=...>`) | `FileResponse` for `data/local/excel/client_01_computation.xlsx`; `404` if not generated yet (`build_default_app()`) |
| `src/features/command/CommandBar.tsx` (lines 42–45) | `POST http://127.0.0.1:8642/voice/transcribe` | Raw streamed `Blob` (`MediaRecorder` audio) | Max 10 MB (`413`), non-empty (`400`), Whisper model check (`503` if `model.bin` missing). Returns `200 {"text": string}` |

### 2.2 `apps/desktop/src/lib/ws.ts`

```ts
export function connectJobEvents(
  jobId: string,
  onEvent: (event: StepEvent) => void,
  onDone?: () => void,
): () => void
```

- **Endpoint:** `ws://127.0.0.1:8642/ws`
- **Protocol Handshake & Teardown:**
  1. Server validates `websocket.headers.get("origin") in [None, *origins]` (else closes `1008`), accepts connection, and immediately emits `{"kind": "hello"}`.
  2. Client `onopen` sends `JSON.stringify({ job_id: jobId })`.
  3. Server verifies `job_id in jobs` (else closes `1008`), polls `JobRecord.events` every `0.05s`, sending each `StepEvent` JSON until `record.finished && index >= len(events)`.
  4. Server emits `{"kind": "stream_complete"}` and closes socket cleanly.
  5. Client `onmessage`: drops `kind === "hello"`; on `kind === "stream_complete"` sets `closed = true`, closes socket, calls `onDone?.()`; otherwise forwards event to `onEvent(data)`.
  6. Client `onclose`: if `!closed`, sets `closed = true`, emits synthetic `StepEvent`:
     ```ts
     { kind: "error", step: 0, title: "Feed disconnected", detail: "Check the backend terminal.", ts: new Date().toISOString() }
     ```
     and calls `onDone?.()`.
  7. Returned disposer `() => void`: calls `socket.close()` if `!closed`. *(Note: calling the disposer while open currently triggers `onclose` with `closed === false`, emitting the synthetic `"Feed disconnected"` error event.)*

#### Exhaustive WebSocket / `StepEvent` Event Types

- **WS Control Frames (filtered in `ws.ts`):**
  - `{"kind": "hello"}` — server greeting
  - `{"job_id": string}` — client subscription request
  - `{"kind": "stream_complete"}` — server end-of-stream marker
- **Streamed `StepEvent` Payload (`services/agent/niti/core/events.py`):**
  ```ts
  { kind: string; step: number; title: string; detail: string | null; ts: string }
  ```
- **Observed `kind` Vocabulary Across Backend & UI:**

| `kind` Value | Emitted By | `step` | `title` / `detail` Payload | UI `Feed.tsx` `KIND_LABELS` Mapping |
|---|---|---|---|---|
| `"plan"` | `niti/core/loop.py` | `0` | `"Step plan"` / `plan.content[:500]` | `"PLAN"` |
| `"step_started"` | `niti/core/events.py` (`EVENT_KINDS`) | `>= 0` | Reserved (not currently emitted) | `"STEP"` |
| `"tool_call"` | `niti/core/loop.py` | `1..N` | `call.name` / `json.dumps(call.arguments)[:400]` | `"TOOL"` |
| `"tool_result"` | `niti/core/loop.py`, `api/app.py:/sample-run` | `1..N` | `call.name` or mismatch `row["field"]` / `_summarize(result.data)` or `"error: ..."` | `"RESULT"` |
| `"step_done"` | `niti/core/events.py` (`EVENT_KINDS`) | `>= 0` | Reserved (not currently emitted) | Fallback `"STEP_DONE"` (not in `KIND_LABELS`) |
| `"approval_required"` | `niti/core/loop.py` | `1..N` | `"Approval needed: <tool>"` / `json.dumps(call.arguments)[:400]` | `"APPROVAL"` |
| `"reflected"` | `niti/core/events.py` (`EVENT_KINDS`) | `>= 0` | Reserved (not currently emitted) | Fallback `"REFLECTED"` (not in `KIND_LABELS`) |
| `"vision_action"` | `niti/operators/vision.py` | `0` | `subgoal.name` / JSON `{ action, x, y, target_description, reason, step }` | `"VISION"` |
| `"vision_checkpoint"` | `niti/operators/vision.py` | `0` | `subgoal.name` / `"Gateway already visible"` \| `"checkpoint pass"` \| `"checkpoint failed; Esc recovery"` | `"CHECK"` |
| `"vision_repair"` | `niti/operators/vision.py` | `0` | `subgoal.name` / `"invalid action: <err>"` | Fallback `"VISION_REPAIR"` (not in `KIND_LABELS`) |
| `"error"` | `loop.py`, `app.py`, `ws.ts` | `0..N` | `"Step budget exceeded"` \| `"Job interrupted"` \| `"Feed disconnected"` | `"ERROR"` |
| `"job_done"` | `loop.py`, `api/app.py:/sample-run` | `0..N` | `"Job done"` \| `"Draft workbook ready"` / summary or workbook filename | `"DONE"` |

### 2.3 `apps/desktop/src/lib/format.ts`

Mirrors `services/agent/niti/formatting.py` (`format_inr`).

```ts
export function formatInr(amount: number): string
export function formatDateIN(value: Date | string): string
```

- `formatInr(amount)`: Indian lakh/crore grouping (`3` trailing digits, then `2`-digit groups) on `Math.floor(Math.abs(amount))`. Currently tested in `format.test.ts` and unused in UI components.
- `formatDateIN(value)`: zero-padded `DD/MM/YYYY` using local `Date` methods (`getDate()`, `getMonth() + 1`, `getFullYear()`).

### 2.4 Tauri IPC `invoke()` & Window / Browser APIs

- **Tauri `invoke()` Commands:** **None.** `@tauri-apps/api` is not installed, `src/` contains zero `invoke` or `__TAURI*` references, and `apps/desktop/src-tauri/src/main.rs` defines no `#[tauri::command]` handlers.
- **Rust Sidecar Lifecycle (`src-tauri/src/main.rs`):** Spawns `<exe_dir>/niti-sidecar serve`, polls `http://127.0.0.1:8642/health` every `200ms` (30s timeout), stores `SidecarHandle(Child)`, and terminates the child on `tauri::RunEvent::Exit`.
- **Browser / WebView APIs Currently Used:**
  - `fetch()` and `WebSocket` targeting `127.0.0.1:8642` (`api.ts`, `ws.ts`, `App.tsx`, `CommandBar.tsx`)
  - `navigator.mediaDevices.getUserMedia({ audio: true })`, `MediaRecorder`, `Blob` (`src/features/command/CommandBar.tsx`)
  - `location.pathname`, `location.search`, `location.hash`, `location.replace("/welcome.html")` (`apps/desktop/index.html` inline script `#niti-landing-route`)

---

## 3. Existing 3D Rubik's Cube Inventory

### File Inventory
- **Cube Markup, Styles & Animation:** `apps/desktop/public/welcome.html` (lines 7–398; DOM `<div class="scene" aria-hidden="true"><div class="layer-cube">...</div></div>` at lines 395–397)
- **Referenced Assets (`apps/desktop/public/`):**
  - `public/niti-emblem.svg` (`345x330` cropped `viewBox="152 45 345 330"`, referenced on front tiles of column 3 and `body::before` before being overridden)
  - `public/niti-emblem-glow.svg` (`345x330` cropped `viewBox="152 45 345 330"`, applied on `body::before` by `#niti-midnight-swatch`)
  - *(Note: `public/niti-ledger-light.svg` is NOT part of the cube; it is mounted in `src/styles.css` on `#root main > div:first-child::before`.)*
- **Mounting & Routing:**
  - Mounted **only** in standalone static `apps/desktop/public/welcome.html`.
  - **Not mounted anywhere in React (`src/`).**
  - Entry routing in `apps/desktop/index.html` (`<script id="niti-landing-route">`): visiting `/` with no search/hash immediately runs `location.replace("/welcome.html")`. Clicking `<a class="open" href="/?workspace=1">` in `welcome.html` navigates back to `/?workspace=1` to boot `src/main.tsx`.

### Implementation, Props & Animation Details
- **Technology:** Pure HTML + CSS 3D transforms (`perspective: 1050px`, `transform-style: preserve-3d`, `backface-visibility: hidden`). Zero Three.js, React Three Fiber, Drei, `<canvas>`, or WebGL code exists.
- **Geometry Structure:**
  - `.layer-cube` (`--size: clamp(155px, 19vw, 280px)`, `--tile: calc(var(--size) / 3)`)
  - 3 horizontal slice layers (`.slice.slice-0`, `.slice.slice-1`, `.slice.slice-2` at `top: 0%`, `33.33333%`, `66.66667%`)
  - 9 `<span class="tile">` cubies per slice (`27` cubies total) positioned across `X in [-100%, 0%, 100%]` and `Z in [-1, 0, 1]` via `translate3d(...)`
  - 6 `<i class="tile-face tf-{front,back,right,left,top,bottom}">` per tile (`162` DOM face elements total), offset by `calc(var(--tile) * 0.485)`
  - Legacy unused `.cube` / `.face` / `@keyframes turn` rules remain in the first `<style>` block (lines 79–118).
- **Materials Cascade (4 `<style>` blocks in `welcome.html`):**
  1. `#niti-layer-motion`: base 3×3×3 geometry + `niti-top` / `niti-middle` / `niti-orbit` keyframes.
  2. `#niti-silver-finish`: strips inline `/niti-emblem.svg` backgrounds from `.tf-front`, adds inset bevel border glints (`.tile-face::after` + `niti-rim-glint`).
  3. `#niti-banner-stage`: overrides cube pose (`niti-low-orbit`), sets dark metallic gradients across tiles, adds staggered perforated-metal textures (`.slice-0 .tile:nth-child(6) .tf-front` & `.slice-1 .tile:nth-child(8) .tf-right`) and animated brushed-silver light sweep (`.slice-1 .tile:nth-child(6) .tf-front`, `niti-brushed-light`).
  4. `#niti-midnight-swatch`: switches page canvas to `#020420` and `body::before` emblem to `/niti-emblem-glow.svg` with `mix-blend-mode: screen`.
- **Props Interface:** None (static HTML document).
- **Animation Loop Mechanism:** Pure CSS `@keyframes` (`niti-low-orbit` `15s`, `niti-top` `10s`, `niti-middle` `10s`, `niti-rim-glint` `7s`, `niti-brushed-light` `10s`), halted under `@media (prefers-reduced-motion: reduce)`.
- **User Interactions & State Inputs:** None. `.scene` sets `aria-hidden="true"` and `pointer-events: none`; there is no drag, orbit, hover, click, or agent/WebSocket state coupling.

---

## 4. Feature & State Routing Map

### Feature Module Inventory

| Module / File | Public Symbol & Props Interface | Responsibility & External Dependencies |
|---|---|---|
| `src/App.tsx` | `default function App()` | Top-level shell, `Tab` switcher, all global state, 2s sidecar poller, sample run, Tally launcher, WebSocket job stream |
| `src/features/onboarding/Onboarding.tsx` | `Onboarding({ data, onInstall, installing = false }: { data: Recommendation \| null; onInstall: () => void; installing?: boolean })` | Renders hardware scan, recommended text/vision model, optional tier warning, `"Install models"` button |
| `src/features/command/CommandBar.tsx` | `CommandBar({ onSubmit, busy = false }: { onSubmit: (instruction: string) => void; busy?: boolean })` | Instruction input (`#niti-instruction`), `MediaRecorder` mic button (`POST /voice/transcribe`), `"Run"` submit button |
| `src/features/feed/Feed.tsx` | `Feed({ events }: { events: StepEvent[] })` | Activity feed mapping `StepEvent.kind` via `KIND_LABELS` (`PLAN`, `STEP`, `TOOL`, `RESULT`, `APPROVAL`, `VISION`, `CHECK`, `ERROR`, `DONE`) |
| `src/features/approvals/Approvals.tsx` | `Approvals({ items, onResolve }: { items: PendingApproval[]; onResolve: (id: string, decision: "approve" \| "edit" \| "reject") => void })` | Approval queue list with JSON args preview and `"Approve"` / `"Reject"` buttons (`"edit"` has no UI trigger yet) |
| `src/features/clients/Clients.tsx` | `TrackerRow` interface + `Clients({ rows }: { rows: TrackerRow[] })` | Client compliance tracker table (`Client`, `Status`, `Pending`) |
| `src/features/audit/Audit.tsx` | `Audit({ data, onVerify }: { data: AuditInfo \| null; onVerify: () => void })` | Hash-chain status badge (`CHAIN VERIFIED` / `TAMPER DETECTED`), `"Verify integrity"` button, sequential audit entries |
| `src/features/status/StatusBar.tsx` | `StatusBar({ status }: { status: StatusInfo \| null })` | Bottom footer showing connecting / online / offline+outbox status and active model name |

### View Switching & Routing Flow
- **Landing Gate:** `index.html` `#niti-landing-route` routes bare `/` -> `/welcome.html`; clicking `"Open Niti ->"` loads `/?workspace=1` and mounts React `App`.
- **Workspace Tabs:** Managed via local state `const [tab, setTab] = useState<Tab>("feed")` (`"feed" | "approvals" | "clients" | "audit"`). Not synced to URL or history.
- **Imperative Tab Jumps:** `runSample()` and `startJob()` both call `setTab("feed")` immediately on trigger.
- **Persistent Above-Tab Panels:** `"Run Sharma sample (no model)"` button + conditional `"Download draft workbook"` link, `"Open Ledger Creation in Tally"` button + `role="status"` message, `CommandBar`, and `{recommendation && <Onboarding ... />}` stay mounted above whichever tab is active.

### Shared State & Sidecar Health / Approvals Data Flow
- **State Store Location:** 100% centralized inside `App.tsx` `useState` hooks (no Context, Zustand, or Redux):
  - `status: StatusInfo | null`
  - `recommendation: Recommendation | null`
  - `events: StepEvent[]`
  - `approvals: PendingApproval[]`
  - `audit: AuditInfo | null`
  - `tracker: TrackerRow[]` (note: duplicated type definition in `App.tsx` and `Clients.tsx`)
  - `tab: Tab`, `busy: boolean`, `notice: string`, `workbook: boolean`, `tallyOpening: boolean`, `tallyMessage: string`
  - Derived disable flag: `controlsBusy = busy || tallyOpening`
- **Local Feature State Only (`CommandBar.tsx`):** `value: string`, `micState: "idle" | "starting" | "recording" | "transcribing"`, `micError: string`, `recorder: useRef<MediaRecorder | null>`.
- **Sidecar Polling (`App.tsx` lines 43–59):**
  - `refreshSidecars()` runs immediately on mount and every `2000ms` via `setInterval`, awaiting `api.status()`, `api.approvals()`, `api.audit()`, and `api.clients()` sequentially.
  - Any fetch failure inside `refreshSidecars()` sets `status` to `null` (rendering `"Connecting to Niti..."` in `StatusBar`), leaving `approvals`, `audit`, and `tracker` at their last successful values.
  - `api.recommendation()` is called once on mount; if it fails or stays `null`, `<Onboarding>` is skipped entirely (`{recommendation && <Onboarding ... />}` — so `Onboarding`'s internal `"Scanning hardware..."` null-branch is never reached from `App.tsx`).
- **Approvals Flow:** `approvals.length` renders inline on the `"approvals"` nav button (`approvals (N)`). Clicking `"Approve"` or `"Reject"` in `Approvals.tsx` calls `resolveApproval(id, decision)` -> `api.resolveApproval(id, decision)` -> immediately refreshes `setApprovals(await api.approvals())`.
- **Job Execution Flow:** `startJob(instruction)` hardcodes `clientId = "client_01"`, opens `connectJobEvents(job_id, ...)` to append live `StepEvent`s, unlocks `busy` and calls `refreshSidecars()` in `onDone`, and schedules `setTimeout(stop, 10 * 60 * 1000)` without unmount cleanup.

---

## 5. Test Contract Matrix

All tests run under Vitest + jsdom (`globals: true`). No `data-testid` attributes, no `vi.mock(...)` module mocks, and no `getByRole` selectors exist in the current test suite.

| Test File | Tests | Exact Selectors / Queries | Exact Text / Regex Assertions | Mocked / Spied Contracts | Refactor Guardrails |
|---|---|---|---|---|---|
| `src/lib/format.test.ts` | 2 | N/A (pure functions) | `formatInr(0, 500, 14200, 150000, 1240000, 10000000)` -> `"0"`, `"500"`, `"14,200"`, `"1,50,000"`, `"12,40,000"`, `"1,00,00,000"`; `formatDateIN(new Date(2026,11,6))` -> `"06/12/2026"`, `(2026,0,9)` -> `"09/01/2026"` | None | Keep exact lakh/crore grouping & `DD/MM/YYYY` formatting |
| `src/features/onboarding/Onboarding.test.tsx` | 3 | `screen.getByText(...)` | `/RTX 2050/`, `/4 GB VRAM/`, `/qwen3:4b \+ qwen2.5vl:3b/`, `/Low-resource machine/`, `"Install models"` (clicked via `.click()`) | `onInstall = vi.fn()` (`toHaveBeenCalledOnce()`) | Keep hardware specs + `"<text_model> + <vision_model>"` on one text node; keep `"Install models"` button label |
| `src/features/feed/Feed.test.tsx` | 2 | `screen.getByText(...)`, `screen.getAllByText(...)` | `"PLAN"`, `"TOOL"`, `"RESULT"`, `"Step plan"`, `"parse.form16"` (assert length `2`), `/Waiting for a job/` | None | Keep exact `KIND_LABELS` text (`PLAN`, `TOOL`, `RESULT`) and waiting empty-state phrase |
| `src/features/status/StatusBar.test.tsx` | 3 | `screen.getByText(...)`, `screen.queryByText(...)` | `/Offline · 1 in outbox/`, `"Online"`, `queryByText(/outbox/) === null`, `/Connecting/` | None | **Critical:** `Offline · 1 in outbox` must stay in a **single DOM text node** (`getByText` fails if split across sibling `<span>`s!) |
| `src/features/approvals/Approvals.test.tsx` | 3 | `screen.getByText(...)`, `fireEvent.click(...)` | `"outbox.queue_email"`, `/alpha@example.test/`, `"Approve"`, `"Reject"`, `/Nothing waiting/` | `onResolve = vi.fn()` (`toHaveBeenCalledWith("abc123", "approve")` and `"reject"`) | Keep `arguments` JSON rendered in DOM (not hidden behind collapsed toggle by default); keep `"Approve"` / `"Reject"` button text |

**Untested Modules (Zero Test Coverage Today):** `src/App.tsx`, `src/lib/api.ts`, `src/lib/ws.ts`, `src/features/command/CommandBar.tsx`, `src/features/clients/Clients.tsx`, `src/features/audit/Audit.tsx`, `public/welcome.html`.

---

## 6. Baseline Verification Output

All verification commands were executed inside `apps/desktop` against untouched source/config/CSS/test files on `feat/corporate-ui`.

### Command Results

1. **Typecheck (`npx tsc --noEmit`)**
   - **Exit Code:** `0`
   - **Result:** Passed with `0` errors and `0` warnings.

2. **Unit & Component Tests (`npm test` -> `vitest run`)**
   - **Exit Code:** `0` (Vitest `v2.1.9`, duration `3.66s`)
   - **Test Files:** `5 passed (5)`
     - `src/lib/format.test.ts` (`2 tests`)
     - `src/features/onboarding/Onboarding.test.tsx` (`3 tests`)
     - `src/features/feed/Feed.test.tsx` (`2 tests`)
     - `src/features/status/StatusBar.test.tsx` (`3 tests`)
     - `src/features/approvals/Approvals.test.tsx` (`3 tests`)
   - **Total Tests:** `13 passed (13)`

3. **Production Build (`npm run build` -> `tsc -b && vite build`)**
   - **Exit Code:** `0` (Vite `v6.4.6`, built in `2.12s`, `38 modules transformed`)
   - **Emitted Bundle:**
     - `dist/index.html` (`0.66 kB | gzip: 0.39 kB`)
     - `dist/assets/index-DDectHWI.css` (`16.95 kB | gzip: 4.48 kB`)
     - `dist/assets/index-fExCnGiQ.js` (`237.50 kB | gzip: 73.81 kB`)
     - Plus static `public/*` assets (`welcome.html`, `niti-emblem.svg`, `niti-emblem-glow.svg`, `niti-ledger-light.svg`)

### Pre-existing Warnings, Traps & Anomalies Observed
- **Force-Tracked `apps/desktop/dist/`:** Although `.gitignore` lists `apps/desktop/dist/`, commit `24a0ffe` force-committed `dist/index.html`, `dist/assets/index-4F_ccAob.css`, and `dist/assets/index-dNTwWfvb.js`. Running `npm run build` clears and regenerates `dist/`, leaving git status with `D` on the two old asset hashes and `M` on `dist/index.html`.
- **Toolchain Lock/NodeModules Mismatch:** `node_modules/` contains Vite 6 (`6.4.6`) & Vitest 2 (`2.1.9`) while `package.json`/`package-lock.json` specify Vite 8 (`^8.4.1`) & Vitest 5 (`^5.1.2`).
- **Fragile CSS Coupling (`src/styles.css`):** Relies on structural `#root > div > header`, `#root main > div:first-child::before`, `#root main button[class*="bg-sky-"]`, and raw hex overrides inside `@theme` / CSS rules. Refactoring layout markup without migrating `styles.css` will break visual styling.
- **Bypassed `api.ts` Calls:** `App.tsx` (`/tally/open-ledger-form`, `/sample-workbook`) and `CommandBar.tsx` (`/voice/transcribe`) hardcode `http://127.0.0.1:8642/...` instead of using `src/lib/api.ts`.

---

## 7. Target Modular Architecture & Rules (Locked for Phases 1 to 6)

### File-to-Layer Migration Map

| Current File(s) | Target Layer & Path(s) | Migration Notes |
|---|---|---|
| `src/lib/api.ts` | `src/lib/api.ts` | **Freeze existing exports/types/routes.** Add typed wrappers for `tallyOpenLedgerForm()`, `sampleWorkbookUrl()`, and `transcribeVoice(audioBlob)` to remove raw URLs from components. |
| `src/lib/ws.ts` | `src/lib/ws.ts` | **Freeze `connectJobEvents` signature.** Fix clean-disposer behavior only if backwards-compatible; expose optional status/connection hooks in `shared` or feature hooks. |
| `src/lib/format.ts`, `format.test.ts` | `src/lib/format.ts`, `src/lib/format.test.ts` | **Frozen.** Wire `formatInr` / `formatDateIN` into financial & audit UI views. |
| *(New)* | `src/lib/shortcuts.ts` | Keyboard shortcut definitions & event bindings (command focus, tab navigation, modal/drawer dismiss). |
| `src/styles.css` | `src/styles/tokens.css`, `src/styles/fonts.css`, `src/styles/global.css` | Replace slate `@theme` hacks & `#root > div` structural selectors with semantic **Obsidian & Warm Stone** tokens, locally bundled `@font-face` fonts, and accessible focus/reduced-motion base styles. |
| *(New)* | `src/shared/motion/presets.ts`, `src/shared/motion/index.ts` | Centralized Framer Motion (`motion`) spring & transition presets obeying `prefers-reduced-motion`. |
| *(New)* | `src/shared/ui/{Button,Badge,Card,Drawer,DataTable,Kbd,Skeleton}.tsx` | Pure, token-driven corporate UI primitives (`zero` raw hexes, `zero` feature imports). |
| `src/App.tsx` *(chrome)* | `src/shared/layout/{AppShell,TitleBar,NavRail,InspectionDrawer}.tsx` | Extract top bar, navigation rail, main viewport container, and slide-over inspection drawer out of `App.tsx`. |
| `public/welcome.html`, `index.html` *(landing route)* | `src/entities/cube/{RubiksCube.tsx,materials.ts,cubeStateAdapter.ts,vramGuard.ts}` | Replace uncoupled static CSS cube (`welcome.html`) with isolated 3D cube entity driven by `StepEvent` / sidecar state via `cubeStateAdapter.ts` and protected by `vramGuard.ts` (VRAM / `prefers-reduced-motion` / WebGL capability check with graceful CSS/SVG fallback). |
| `src/features/approvals/Approvals.tsx` | `src/features/approvals/{Approvals.tsx,components/*,hooks/*}` | Keep public `export function Approvals({ items, onResolve })` signature & `Approvals.test.tsx` text/button contracts intact. |
| `src/features/audit/Audit.tsx` | `src/features/audit/{Audit.tsx,components/*,hooks/*}` | Keep public `export function Audit({ data, onVerify })` signature intact. |
| `src/features/clients/Clients.tsx` | `src/features/clients/{Clients.tsx,components/*,hooks/*}` | Keep public `export function Clients({ rows })` & `export interface TrackerRow` (single source of truth imported by `App.tsx`). |
| `src/features/command/CommandBar.tsx` | `src/features/command/{CommandBar.tsx,components/*,hooks/useVoiceRecorder.ts}` | Keep public `export function CommandBar({ onSubmit, busy })` signature & `#niti-instruction` input ID; extract `MediaRecorder` + `/voice/transcribe` into hook. |
| `src/features/feed/Feed.tsx` | `src/features/feed/{Feed.tsx,components/*,hooks/*}` | Keep public `export function Feed({ events })` & `Feed.test.tsx` `KIND_LABELS` (`PLAN`, `TOOL`, `RESULT`) + waiting text intact; add missing `KIND_LABELS` (`STEP_DONE`, `REFLECTED`, `VISION_REPAIR`) if needed without breaking existing labels. |
| `src/features/onboarding/Onboarding.tsx` | `src/features/onboarding/{Onboarding.tsx,components/*,hooks/*}` | Keep public `export function Onboarding({ data, onInstall, installing })` & `Onboarding.test.tsx` hardware/model strings intact. |
| `src/features/status/StatusBar.tsx` | `src/features/status/{StatusBar.tsx,components/*,hooks/*}` | Keep public `export function StatusBar({ status })` & single text node `"Offline · N in outbox"` intact. |
| `src/App.tsx` *(orchestration)* | `src/App.tsx` + `src/features/*/hooks/*` (or app hooks) | Thin composition root wiring sidecar polling, job WebSocket stream, Tally trigger, and layout shell. |

### Non-Negotiable Architecture Rules (Phases 1–6)
1. **100% Offline-First:** Zero external CDN URLs, Google Fonts links, remote scripts, or remote HDRI/environment maps. Fonts (`.woff2`), icons, shaders, and materials must be bundled locally inside `apps/desktop`. Only `127.0.0.1:8642` (sidecar HTTP/WS) may be contacted at runtime.
2. **Zero Raw Hex Values Inside Components:** All colors in `.ts` / `.tsx` files must resolve through semantic Obsidian & Warm Stone CSS tokens (`var(--...)` / Tailwind v4 `@theme` classes defined in `src/styles/tokens.css`). Raw `#...` literals are prohibited outside `src/styles/tokens.css` (and 3D material/SVG token constants mapped cleanly in `entities/cube/materials.ts` or token readers).
3. **Strict TypeScript Purity:** Zero `any` types, zero `@ts-ignore` or `@ts-expect-error` suppressions, and `npx tsc --noEmit` must exit `0` after every phase.
4. **Zero Mutations to `services/agent/`:** All Python backend routes, Pydantic models (`extra="forbid"`), WebSocket framing, and SQLite/audit/outbox behaviors remain untouched.
5. **Test Contract Preservation:** All 5 existing test suites (`13` tests) must pass at every phase without weakening assertions, removing required strings/ARIA roles, or breaking single-node text matchers (`Offline · 1 in outbox`, `qwen3:4b + qwen2.5vl:3b`).
