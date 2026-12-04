# Research Note: janhq/jan — hardware detection, model hub download UX, engine/model lifecycle

- Source: https://github.com/janhq/jan — commit `49a84bd` (2026-11-18), read-only `--depth 1` clone in `/tmp/research/`. Nothing was built or executed.
- Scope per assignment: ONLY (1) hardware detection page, (2) model hub download + progress UX, (3) engine/model lifecycle management.

## License — checked FIRST

**Apache-2.0** (`LICENSE`, "Copyright 2025 Menlo Research"). Verified across the tree: `packages/extension-api/LICENSE` (Apache-2.0), `src-tauri/resources/LICENSE` (Apache-2.0), and every relevant `package.json` (`core`, `web-app`, `llamacpp-extension`, `download-extension`) declares `"license": "Apache-2.0"`. **Not AGPL** — so the "patterns-only-no-code" restriction does not apply at this HEAD. (Jan was AGPL-3.0 in earlier years; that is no longer the shipped license.) We still treat this as a *patterns* reference: Jan's engines live in Rust/Tauri plugins while Niti's backend is a FastAPI sidecar, so direct code reuse is mostly inapplicable anyway. If any code is ever copied, Apache-2.0 notice/attribution obligations apply.

## Architecture summary (what's relevant to the three focus areas)

Tauri v2 app: `src-tauri/` (Rust core — invoke commands, a downloads manager, custom plugins incl. `tauri-plugin-hardware-api` and `tauri-plugin-llamacpp-api`), `web-app/` (React + TanStack Router/Query + zustand), `extensions/` (TS modules loaded by an extension host and providing services into a registry: `llamacpp-extension`, `download-extension`, rag/vector-db), `packages/extension-api` (typed extension contract = `@janhq/core`).

ServiceHub pattern in the web app: `web-app/src/services/<domain>/{types,default,tauri}.ts` — a typed interface, a no-op web fallback (`default.ts` returns nulls), and a Tauri impl that invokes Rust commands (camelCase route → snake_case command, `lib/service.ts`). Events flow on named channels: downloads emit per-task on `download-{taskId}` (emitted from `src-tauri/src/core/downloads/helpers.rs:433`).

## Key files

| Path | Why it matters |
|---|---|
| `web-app/src/services/hardware/tauri.ts` | Hardware service impl over the hardware plugin; static facts vs live usage separated. |
| `web-app/src/services/hardware/types.ts` | `HardwareService` contract incl. `reconcileLlamacppDevices(): 'unchanged'|'restarted'|'busy'`. |
| `web-app/src/routes/settings/hardware.tsx` | The hardware page: GPU groups, backend chips, per-GPU usage meters, engine reconcile. |
| `web-app/src/routes/system-monitor.tsx` | Secondary-window CPU/RAM/GPU monitor; 5 s usage polling; capability-aware data source. |
| `web-app/src/routes/hub/index.tsx` | Hub catalog page: virtualized list, Fuse.js search, quant tier chips, sort options. |
| `web-app/src/routes/hub/$modelId.tsx` | Model detail page: variants, README render, download trigger with resume params. |
| `web-app/src/containers/ModelDownloadAction.tsx` | Per-row download button state machine (download → progress → "use model"). |
| `web-app/src/containers/DownloadManegement.tsx` | Header popover: all downloads, overall progress, pause/resume/cancel per item. |
| `web-app/src/hooks/useDownloadEvents.ts` | App-lifetime bridge: download events → store + classified error toasts. |
| `web-app/src/hooks/useDownloadStore.ts` | zustand download store; persists *only paused* downloads + resume params. |
| `extensions/download-extension/src/index.ts` | Wraps the Rust download manager: per-task progress subscription, keyring HF token. |
| `extensions/llamacpp-extension/src/index.ts` | Engine lifecycle surface: engine start/stop/restart/reload, model load/unload, readiness. |
| `extensions/llamacpp-extension/src/readiness.ts` | Pure readiness logic: GPU-offload check, embedding-vector validation. |
| `extensions/llamacpp-extension/src/load-mode.ts` | Validated enum settings + legacy-value migration exemplar. |
| `web-app/src/services/models/default.ts` | Model service: delegates to `EngineManager`, catalog fetch, HF repo → catalog conversion. |

## Focus 1 — Hardware detection page

- Detection is a **custom Tauri plugin** (`@janhq/tauri-plugin-hardware-api`): `getSystemInfo()` returns static facts (CPU name/cores/arch, total RAM, GPU list with driver, Vulkan info, NVIDIA compute capability); `getSystemUsage()` returns live CPU/RAM; `refreshSystemInfo()` invalidates cached GPU detection (e.g. after Linux sleep/resume — comment in `types.ts`).
- Static vs live is deliberately split: the initial reading reports `cpu.usage: 0` and the UI fills usage by polling (`services/hardware/tauri.ts`).
- `settings/hardware.tsx` groups devices: one physical GPU enumerates as several backend ids (CUDA0 + Vulkan0), so it groups by name, pairs per-backend entries by index, sorts by backend priority (`cuda > hip > rocm > sycl > metal > vulkan > opencl`), and shows a backend chip + VRAM usage meter per group; switching active device calls `reconcileLlamacppDevices()` which **restarts the engine** unless a model is loading/generating (`busy`).
- `system-monitor.tsx` is a secondary window: it polls `getSystemUsage()` on a 5 s `setInterval` and takes GPU data from the hardware plugin, not the llamacpp extension — with an inline comment explaining that extensions don't load in secondary windows, so data must come from capability-scoped plugins.

**Adopt:** static-once + polled-usage split; tri-state engine reconcile on device change; capability-aware secondary windows; cache invalidation after resume.
**Reject:** blind 5 s polling is fine for a monitor page but Niti's vision overlay should be event/WS-driven from its own backend; 705-line single-file route component.

## Focus 2 — Model hub download + progress UX

- Catalog: `hub/index.tsx` fetches a remote catalog JSON; also imports any HF repo (`fetchHuggingFaceRepo` in `services/models/default.ts`, token-aware, `convertHfRepoToCatalogModel`). List is **virtualized** (`@tanstack/react-virtual`), searched with Fuse.js (threshold 0.3, `ignoreLocation`, keys model_name/developer/quant ids), quant variants tagged Large/Balanced/Small by regex on the quant name.
- Starting a download (`ModelDownloadAction.tsx` / `$modelId.tsx`): add model id to an optimistic `localDownloadingModels` set *before* any progress event can arrive, stash `resumeParams` (path, mmproj, HF token), then `serviceHub.models().pullModelWithMetadata(...)`. Row shows icon → inline Progress+percent → "New chat" once present in the provider's model list.
- Progress plumbing: Rust downloads manager emits on `download-{taskId}`; `download-extension` subscribes per task with a proper unsubscribe-in-finally; `useDownloadEvents.ts` bridges `DownloadEvent.onFileDownloadUpdate/Error/Success/Stopped/…` into the store — and is mounted **app-lifetime**, with a comment documenting the bug where mounting it only with the popover left downloads running invisible.
- Error UX is classified, not generic: 401 → "token required" toast with Open Settings action; 403 → license; 429 → rate limit; otherwise `classifyDownloadError` maps proxy/TLS/DNS causes, else points at logs. Each toast has an action button.
- Pause/resume: pause keeps the entry with partial progress; resume *re-issues* the pull using stored `resumeParams` (relies on ranged/resumable download); `useDownloadStore` persists **only paused downloads** through a storage adapter — in-flight progress intentionally dies with the process.
- `DownloadManegement.tsx` popover aggregates all downloads: overall progress = Σtransferred/Σtotal (app-update download included), plus per-item pause/cancel.

**Adopt:** per-task event channels; optimistic pre-event "downloading" flag; classified, actionable error toasts; paused-only persistence with explicit rationale; overall-progress aggregation; subscribe/unsubscribe hygiene.
**Reject:** resume-by-re-pull (Niti should track byte offsets); progress state in localStorage rather than the backend DB (Niti has SQLite); relying on the UI being mounted to learn download state.

## Focus 3 — Engine/model lifecycle management

- Engines are **bundled, not downloaded** — llama.cpp ships pinned inside the app, exposed through `@janhq/tauri-plugin-llamacpp-api`: `startEngine/stopEngine/beginEngineRestart/endEngineRestart/reloadEngineModels/loadLlamaModel/unloadLlamaModel/getEngineInfo/getEngineVersion/engineDevices`. The extension registers an `AIEngine` into `EngineManager` (provider-keyed registry from `@janhq/core`); `services/models/default.ts` delegates list/get/context-limit to it.
- **Settings mutation taxonomy:** `PRESET_AFFECTING_KEYS` set — mutating any of those requires an engine preset reload; other keys are cosmetic. Clear rule, enforced in one place (`llamacpp-extension/src/index.ts`).
- `readiness.ts` is pure, side-effect-free decision logic kept out of the extension class "so it is testable without a router, backend install, or Tauri". `evaluateGpuOffload` compares *hardware* GPU count vs *engine-enumerated* devices: a GPU present but unseen by the engine means silent CPU fallback — the observed device list beats any configured backend name. Also validates probe embeddings (missing/empty/nonFinite/degenerate) before persisting anything.
- Migration hygiene exemplars: `load-mode.ts` validates the enum against llama.cpp's accepted values and converts legacy `mlock`/`no_mmap` checkboxes into `load_mode` only when the user never chose one; legacy GPU-layers=100 default is *swept back out* (it pinned offload and OOMed small GPUs), each sweep guarded by a named, versioned localStorage key.
- Device reconciliation (`reconcileEngineDevices`) restarts the engine when the machine's device set changed since the engine started, refusing (`busy`) while a model is loading/generating.

**Adopt:** pure readiness-check module; observed-over-declared backend detection; versioned, named migration keys with "only if user never chose" guards; provider-keyed engine registry; explicit "which settings need a reload" set; restart-refuses-when-busy.
**Reject:** a 3,366-line single extension file (split by concern); localStorage as the system of record (Niti: SQLite via FastAPI); untyped `SettingComponentProps[]` arrays as a settings schema (Niti: SQLModel + pydantic).

## License note

Apache-2.0 (Menlo Research) at the studied HEAD, confirmed across root, `packages/extension-api`, `src-tauri/resources`, and all extension packages. Not AGPL — no patterns-only constraint; treated as pattern reference regardless. Copying actual code would require Apache-2.0 notice compliance; this note copies no code, only file paths and behavior descriptions.
