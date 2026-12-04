# Research Notes: ByteDance UI-TARS-desktop (for Niti vision operator)

Source: `https://github.com/bytedance/UI-TARS-desktop` (read-only clone, depth 1).
Studied 2026-12-04. Never built/run. Relevant because it is the reference
open-source GUI agent with the exact loop Niti is building: screenshot → VLM →
structured action → execute → re-screenshot.

Stack note: UI-TARS-desktop v1.0 is **Electron** (not Tauri) + `nut-js`
(screenshot/mouse/keyboard). The repo is a monorepo with TWO agent generations:

- **v1.0** — `packages/ui-tars/*` (SDK + operators + Electron app `apps/ui-tars`).
  Explicit `while(true)` operator loop. This is the closest reference for Niti.
- **v2.0** — `multimodal/gui-agent/*` (operator abstraction, action parser,
  agent-sdk, operators). Rebuilt on `@tarko/agent`; loop delegated to a
  tool-call engine. Cleaner abstractions, worth reading for design ideas.

---

## 1. Architecture: the operator loop

### v1.0 loop (packages/ui-tars/sdk/src/GUIAgent.ts — the explicit reference)
1. Init session id (UUID) + conversation log + status state machine
   (INIT/RUNNING/PAUSE/END/CALL_USER/ERROR/USER_STOPPED).
2. `while(true)` with three guard checks each turn: pause (wait on resume
   promise), stop/abort signal, and two budget guards —
   `loopCnt >= MAX_LOOP_COUNT` (100) and `snapshotErrCnt >= 10`.
3. **Screenshot** via `operator.screenshot()`, wrapped in `async-retry`
   (minTimeout 5000ms). Decode with Jimp to get real width/height; if base64
   empty or undecodable → treat as invalid: `loopCnt -= 1` (don't burn budget),
   `snapshotErrCnt += 1`, sleep 1s, retry.
4. **Assemble VLM request**: system prompt + optional history + sliding window
   of images (MAX_IMAGE_LENGTH = 5). Older screenshots are dropped from the
   front when the window overflows (`processVlmParams`).
5. **Model invoke** with `async-retry` (minTimeout 30s, `bail` on user-abort).
   Empty prediction → `continue` (re-loop). Tracks `previousResponseId` and
   sends `X-Session-Id` header for server-side session continuity.
6. **Parse prediction** to typed `PredictionParsed[]` (thought/reflection +
   action_type + action_inputs).
7. **Execute** each parsed action via `operator.execute(...)`, also wrapped in
   `async-retry` (minTimeout 5000). `finished` → status END, `call_user` →
   status CALL_USER (both break the loop).
8. `onData` callback streams each conversation entry (screenshot + thought/action)
   to the renderer; final `onError`/status emitted in `finally`.

### v2.0 loop (multimodal/gui-agent/agent-sdk/src/GUIAgent.ts)
Loop driven by the `@tarko/agent` iteration engine + a minimal tool-call engine:
- Model is instructed (prompt engineering, no native tool schema) to output
  `<tool_call>{"name":"operator","arguments":{...}}</tool_call>` OR the
  `Thought: ...\nAction: ...` text format; the engine regex-parses it.
- After every tool call, `onAfterToolCall` sleeps `loopIntervalInMs` (default
  500ms), re-screenshots, and injects the new image as an `environment_input`
  event so the model sees the post-action state next turn.
- Coordinates are normalized *before* execution (`normalizeActionCoords`).

Both generations share the same idea: the screenshot is the environment
observation; the action is the only write; the next screenshot is the
verification (there is NO explicit template-match checkpoint — see §5).

---

## 2. Key files (one-line why each)

v1.0 (Electron app + SDK):
- `packages/ui-tars/sdk/src/GUIAgent.ts` — the explicit operator loop w/ pause/resume/stop, per-stage retry, snapshot-error counter, sliding image window (THE file for Niti).
- `packages/ui-tars/sdk/src/utils.ts` — `parseBoxToScreenCoords` (normalized box → screen px, center-of-box) and `processVlmParams` (sliding image window).
- `packages/ui-tars/action-parser/src/actionParser.ts` — v1 parser: splits `Thought:`/`Action:`, extracts box numbers, `smartResizeForV15` bar-resolution math.
- `packages/ui-tars/sdk/src/constants.ts` — DEFAULT_FACTORS=[1000,1000], MAX_LOOP_COUNT=100, MAX_SNAPSHOT_ERR_CNT=10, MAX_IMAGE_LENGTH=5.
- `packages/ui-tars/operators/nut-js/src/index.ts` — desktop input execution (click/drag/type/hotkey/scroll) + HiDPI screenshot normalization.
- `apps/ui-tars/src/main/agent/operator.ts` — Electron-specific screenshot (desktopCapturer at logical size, JPEG 75, attaches scaleFactor) + Windows clipboard-paste for `type`.
- `apps/ui-tars/src/renderer/src/components/ThoughtChain/index.tsx` — how each step is shown to the user (Thought markdown + action chip w/ icon + inputs).
- `apps/ui-tars/src/renderer/src/components/ImageGallery/index.tsx` — screenshot gallery, each frame paired with its action chips + timing cost.
- `apps/ui-tars/src/renderer/src/hooks/useRunAgent.ts` — wires IPC → agent events → UI state (pause/resume/stop).

v2.0 (gui-agent package, cleaner abstractions):
- `multimodal/gui-agent/shared/src/base/operator.ts` — `Operator` abstract class: `screenshot()` / `execute()` / `screenContext()` / `supportedActions()`; wraps calls in try/catch returning `{status:'failed', errorMessage}` instead of throwing.
- `multimodal/gui-agent/shared/src/types/actions.ts` — full typed action space + `ACTION_METADATA` registry + `isSupportedActionType` guard.
- `multimodal/gui-agent/action-parser/src/ActionParserHelper.ts` — `parseCoordinates`: accepts `(x,y)`, `[x1,y1,x2,y2]`, `<point>x y</point>`; 4 numbers → centroid, 2 numbers → point.
- `multimodal/gui-agent/action-parser/src/FomatParsers.ts` — chain of format parsers (Thought/Action, XML, JSON tool_call) tried in order.
- `multimodal/gui-agent/operator-nutjs/src/NutJSOperator.ts` — v2 desktop operator; `calculateRealCoords` (normalized × screen dims).
- `multimodal/gui-agent/agent-sdk/src/prompts.ts` — system prompt templates per model version (action space, output format, "Thought:" notes).
- `multimodal/gui-agent/agent-sdk/src/defaultImpls.ts` — `defaultNormalizeCoords` (raw/1000 → normalized) and `defaultDetailCalculator` (image detail low/high thresholds).
- `multimodal/gui-agent/agent-sdk/src/ToolCallEngine.ts` — minimal prompt-engineered tool-call parsing; `finished` → stop, parse failure → error tool result fed back to model.

---

## 3. Action space + JSON schema shape

Defined in `multimodal/gui-agent/shared/src/types/actions.ts` (v2) and mirrored
in v1 `ACTION_SPACES` strings. Base shape:

```ts
interface BaseAction<T, I> { type: T; inputs: I; meta?: { toolHint?: string; comment?: string } }
interface Coordinates {
  raw?: { x: number; y: number };                 // pixels (as in screenshot)
  normalized?: { x: number; y: number };          // 0–1
  referenceBox?: { x1: number; y1: number; x2: number; y2: number };
  referenceSystem?: 'screen' | 'window' | 'browserPage' | string;
}
```

Operational action types (category → type):
- **mouse**: `click` `double_click` `right_click` `middle_click` `mouse_down`
  `mouse_up` `mouse_move` `drag` `scroll`
- **keyboard**: `type` `hotkey` `press` `release`
- **navigation**: `navigate` `navigate_back` (browser only)
- **mobile**: `long_press` `swipe` `home`/`press_home` `back`/`press_back` `open_app`
- **wait**: `wait`
- **system**: `finished` `call_user`
- (+ `screenshot`, handled specially)

Inputs (canonical examples):

```json
{"type":"click","inputs":{"point":{"raw":{"x":120,"y":40}}}}
{"type":"drag","inputs":{"start":{...},"end":{...},"direction":"down"}}
{"type":"scroll","inputs":{"point":{...},"direction":"up|down|left|right"}}
{"type":"type","inputs":{"content":"Invoice #123"}}
{"type":"hotkey","inputs":{"key":"ctrl c"}}
{"type":"press","inputs":{"key":"ctrl"}}            // hold
{"type":"release","inputs":{"key":"ctrl"}}          // release
{"type":"wait","inputs":{"time":5}}                 // seconds, optional
{"type":"finished","inputs":{"content":"done"}}
{"type":"call_user","inputs":{"content":"need help"}}
```

Prompt-side aliases the parser accepts: `left_click`/`left_single` → `click`,
`left_double` → `double_click`, `right_single` → `right_click`,
`left_click_drag`/`select` → `drag`, `move`/`move_to`/`hover` → `mouse_move`.

**Coordinate conventions:** model emits boxes/points in its *training* space,
NOT raw pixels. v1 `DEFAULT_FACTORS=[1000,1000]` → coordinates are normalized
[0,1] × 1000. `parseBoxToScreenCoords` takes the **centroid** of a box:
`x = round(((x1+x2)/2) * screenWidth * wFactor / wFactor)` (i.e. normalized ×
logical screen width). v1.5 uses a different scheme: `smartResizeForV15`
rounds the screenshot to a fixed "bar" resolution (multiple of 28, clamped to
min/max pixels) and the model outputs coords in that bar space. This is
model-training-specific — see §5.

---

## 4. Patterns Niti should adopt

**A. Normalize the screenshot to logical-pixel space at capture; let the VLM
emit normalized coordinates.** `NutJSOperator.screenshot()` divides the grabbed
(HiDPI-scaled) bitmap by `pixelDensity.scaleX/Y`, so the image dimensions equal
logical screen dimensions and `scaleFactor` is carried alongside. Model coords
then resolve to logical screen coords with no extra multiply at execution time.
For Niti (mss → pyautogui): mss returns physical pixels — either divide by the
OS DPI scale or capture via a logical-px API, and have qwen2.5vl return
normalized 0–1000 (or 0–1) coordinates. Keep the model's coordinate space
decoupled from physical pixels.

**B. Per-stage retry with distinct backoff + budget guards + self-correcting
errors.** `async-retry` with different `minTimeout` per stage (screenshot 5s,
model 30s, execute 5s); `bail` on user abort; snapshot-validity counter that
does NOT consume loop budget on invalid frames; empty-prediction re-loop; max
loop cap; `finished`/`call_user` as first-class terminal actions. In v2,
`screenshot()`/`execute()` never throw — they return `{status:'failed',
errorMessage}` so the failure is fed back to the model to self-correct. This is
the single most valuable reliability idea for a local-model operator.

**C. Strict, validated single-action JSON contract + deterministic input
execution.** Typed action union + `isSupportedActionType` guard; validate
before execute; reject unknown actions loudly. Input side: fast mouse
(`mouseSpeed=3600`) then a short settle (`sleep(100)`) before click; keyboard
`type` strips trailing newline and presses Enter to submit; on Windows type via
clipboard paste (Ctrl+V) then restore the original clipboard (avoids IME/special
char loss). Prompt explicitly says "summarize next action + its target element
in one sentence" — that sentence is your `target_description`/`reason` field.

---

## 5. Patterns Niti should reject

**A. The v1 free-text `Thought:\nAction: click(start_box='[x,y,...]')` parser.**
It exists only to support several differently-trained model versions and must
accept ~5 box syntaxes (`(x,y)`, `[x1,y1,x2,y2]`, `<point>x y</point>`,
`<|box_start|>...<|box_end|>`, `<bbox>...`). For Niti (one model,
qwen2.5vl:3b) this is pure fragility. Emit/require strict JSON instead — the
repo's own v2 `<tool_call>{...}</tool_call>` path already moved this direction.
Do not copy the regex-chain parser.

**B. The v1.5 "smart resize to a fixed bar resolution" scheme**
(`smartResizeForV15`, factor-of-28 rounding, min/max pixel clamps). That is
baked into a specific model's training pipeline; with a local model you control
the image you send, so just send a fixed, consistent resolution and calibrate
your prompt to it. Copying their bar math adds complexity with zero benefit.

**C. Multi-action-per-step + fixed loop sleep + no explicit checkpoint.**
The v1.5/20B prompts explicitly allow "multiple actions in one step separated by
blank lines", and both generations rely solely on the *next VLM screenshot* as
verification (no template-match). For an accounting app (Tally) that is unsafe:
batch actions break the screenshot→verify→act invariant and blur error
attribution. Reject multi-action steps; keep one action per screenshot; and add
the checkpoint (template match) step they lack. Also do not hard-code their
`loopIntervalInMs=500` + `sleep(1000)` snapshot backoff as-is — make waits
state-aware.

**D. Screenshot as a hidden side-effect of the tool-call.** v2 injects the
re-screenshot in `onAfterToolCall` (screenshot is implicit, after the action).
Keep screenshot an explicit, first-class loop step (as v1 does) so your
checkpoint/verify logic has a clear place to hook in.

---

## 6. License

Apache-2.0. Root `LICENSE` = Apache License 2.0; all source files carry
`SPDX-License-Identifier: Apache-2.0` headers. Safe to study, adapt ideas, and
copy patterns with attribution. No copyleft obligations.
