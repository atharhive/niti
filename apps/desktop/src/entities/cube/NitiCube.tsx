import { RotateCcw, Shuffle, Sparkles } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useRef, type CSSProperties } from "react";
import { cn } from "../../shared/ui/cn";
import {
  FACE_KEYS,
  toMatrix3d,
  type CubieState,
} from "./cubeMath";
import "./niti-cube.css";
import type { CubeAgentState, NitiCubeProps } from "./types";
import { useRubiksPhysics } from "./useRubiksPhysics";

const STATE_LABELS: Record<CubeAgentState, string> = {
  idle: "Runtime Idle",
  working: "Agent Executing",
  approval: "Approval Required",
  verified: "Verified Complete",
  error: "Attention Required",
};

function renderCubie(
  cubie: CubieState,
  tileSize: number,
  onStickerPointerDown: (
    cubieId: number,
    faceKey: (typeof FACE_KEYS)[number],
    event: React.PointerEvent<HTMLElement>,
  ) => void,
) {
  return (
    <div
      key={cubie.id}
      className="niti-cubie"
      style={{ transform: toMatrix3d(cubie, tileSize) }}
    >
      {FACE_KEYS.map((faceKey) => {
        const sticker = cubie.stickers[faceKey];
        return (
          <i
            key={faceKey}
            data-outer={sticker ? "true" : undefined}
            className={`niti-cubie-face niti-cf-${faceKey}`}
          >
            {sticker ? (
              <span
                data-sticker={sticker}
                onPointerDown={(e) =>
                  onStickerPointerDown(cubie.id, faceKey, e)
                }
                className="niti-sticker"
              />
            ) : null}
          </i>
        );
      })}
    </div>
  );
}

export function NitiCube({
  variant = "hero",
  state = "idle",
  paused = false,
  sizePx,
  interactive,
  showControls,
  introSolveSequence = false,
  onIntroSolveComplete,
  scrollSolveProgress,
  forceMotion = false,
  initialSequence = "solved",
  className,
}: NitiCubeProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const effectiveReducedMotion = forceMotion ? false : prefersReducedMotion;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const coreRef = useRef<HTMLDivElement | null>(null);
  const pivotRef = useRef<HTMLDivElement | null>(null);

  const defaultSize = variant === "docked" ? 30 : 192;
  const resolvedSize = sizePx ?? defaultSize;
  const tileSize = Number((resolvedSize / 3).toFixed(2));
  const isCompact = resolvedSize < 80;
  const isLargeHero = variant === "hero" && !isCompact;
  const isIntroSolve = introSolveSequence || initialSequence === "intro-solve";
  const hasScrollSolve = !isIntroSolve && scrollSolveProgress !== undefined;
  const requestedInteractive = isIntroSolve
    ? false
    : (interactive ?? isLargeHero);

  const physics = useRubiksPhysics({
    variant,
    agentState: state,
    paused,
    reducedMotion: effectiveReducedMotion,
    interactive: requestedInteractive,
    introSolveSequence: isIntroSolve,
    onIntroSolveComplete,
    scrollSolveProgress,
    initialSequence,
    stageRef,
    coreRef,
    pivotRef,
  });

  const canInteract = hasScrollSolve
    ? requestedInteractive && physics.scrollLocked
    : requestedInteractive;
  const displayControls = isIntroSolve
    ? false
    : hasScrollSolve
      ? (showControls ?? isLargeHero) && physics.scrollLocked
      : (showControls ?? (isLargeHero && canInteract));

  const label = `Niti 3D Cube: ${STATE_LABELS[state]}`;
  const sceneStyle = {
    "--cube-tile": `${tileSize}px`,
  } as CSSProperties;

  const { activeSlice, cubeState } = physics;
  const staticCubies = activeSlice
    ? cubeState.cubies.filter(
        (c) => c.pos[activeSlice.axis] !== activeSlice.layer,
      )
    : cubeState.cubies;
  const pivotCubies = activeSlice
    ? cubeState.cubies.filter(
        (c) => c.pos[activeSlice.axis] === activeSlice.layer,
      )
    : [];

  return (
    <div
      className={cn(
        "group/cube relative flex flex-col items-center",
        className,
      )}
    >
      <div className="relative flex w-full items-center justify-center">
        {variant === "hero" && !isCompact ? (
          <div aria-hidden="true" className="niti-cube-floor-shadow" />
        ) : null}

        <div
          ref={stageRef}
          data-variant={variant}
          data-compact={isCompact ? "true" : undefined}
          data-state={state}
          data-paused={paused ? "true" : "false"}
          data-interactive={canInteract ? "true" : "false"}
          data-interacting={physics.isInteracting ? "true" : "false"}
          data-solved={physics.isSolved ? "true" : "false"}
          data-intro-solve={isIntroSolve ? "true" : undefined}
          data-scroll-locked={
            hasScrollSolve ? (physics.scrollLocked ? "true" : "false") : undefined
          }
          style={sceneStyle}
          aria-label={variant === "docked" ? label : "Interactive 3D Niti Cube"}
          title={variant === "docked" ? label : undefined}
          onContextMenu={canInteract ? (e) => e.preventDefault() : undefined}
          onPointerDown={physics.onStagePointerDown}
          onPointerMove={physics.onStagePointerMove}
          onPointerUp={physics.onStagePointerUp}
          onPointerCancel={physics.onStagePointerUp}
          className={cn(
            "niti-cube-scene",
            canInteract && "w-full cursor-grab active:cursor-grabbing",
          )}
        >
          <div className="niti-cube-ambient">
            <div
              ref={coreRef}
              className="niti-cube-core"
              style={{ transform: physics.initialTransform }}
            >
              {staticCubies.map((cubie) =>
                renderCubie(cubie, tileSize, physics.onStickerPointerDown),
              )}

              {activeSlice ? (
                <div ref={pivotRef} className="niti-slice-pivot">
                  {pivotCubies.map((cubie) =>
                    renderCubie(cubie, tileSize, physics.onStickerPointerDown),
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {displayControls ? (
        <div className="mt-2.5 flex flex-col items-center gap-2">
          <div className="font-mono-tabular flex items-center gap-1.5 text-[11px] opacity-0 transition-opacity duration-200 group-hover/cube:opacity-100 focus-within:opacity-100">
            <button
              type="button"
              onClick={physics.scramble}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-btn-secondary-bg)] px-2 text-[var(--niti-text-secondary)] transition-[transform,color,border-color] duration-150 hover:border-[var(--niti-hairline-strong)] hover:text-[var(--niti-text-primary)] active:scale-[0.97]"
            >
              <Shuffle size={10} strokeWidth={1.5} aria-hidden="true" />
              <span>Scramble</span>
            </button>
            <button
              type="button"
              onClick={physics.solve}
              disabled={physics.isSolved && cubeState.history.length === 0}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-btn-secondary-bg)] px-2 text-[var(--niti-text-secondary)] transition-[transform,color,border-color] duration-150 hover:border-[var(--niti-hairline-strong)] hover:text-[var(--niti-text-primary)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40"
            >
              <Sparkles size={10} strokeWidth={1.5} aria-hidden="true" />
              <span>Solve</span>
            </button>
            <button
              type="button"
              onClick={physics.reset}
              className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-btn-secondary-bg)] px-2 text-[var(--niti-text-secondary)] transition-[transform,color,border-color] duration-150 hover:border-[var(--niti-hairline-strong)] hover:text-[var(--niti-text-primary)] active:scale-[0.97]"
            >
              <RotateCcw size={10} strokeWidth={1.5} aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <p className="font-mono-tabular text-[11px] text-[var(--niti-text-tertiary)]">
            Drag any face to twist · Drag outside to orbit
          </p>
        </div>
      ) : null}
    </div>
  );
}
