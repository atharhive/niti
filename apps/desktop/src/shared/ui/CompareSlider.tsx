import { GripVertical } from "lucide-react";
import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cn } from "./cn";

export interface CompareSliderProps {
  beforeLabel: string;
  afterLabel: string;
  beforeContent: ReactNode;
  afterContent: ReactNode;
  defaultPosition?: number;
  className?: string;
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, value));
}

export function CompareSlider({
  beforeLabel,
  afterLabel,
  beforeContent,
  afterContent,
  defaultPosition = 50,
  className,
}: CompareSliderProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);
  const [position, setPosition] = useState<number>(() =>
    clampPct(defaultPosition),
  );

  const updateFromClientX = useCallback((clientX: number) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(clampPct(pct));
  }, []);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    draggingRef.current = true;
    setDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore in jsdom
    }
    updateFromClientX(event.clientX);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    updateFromClientX(event.clientX);
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore in jsdom
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setPosition((p) => clampPct(p - 5));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setPosition((p) => clampPct(p + 5));
    } else if (event.key === "Home") {
      event.preventDefault();
      setPosition(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setPosition(100);
    }
  }

  const rounded = Math.round(position);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-[var(--radius-lg)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] shadow-[var(--niti-specular-top)]",
        className,
      )}
    >
      {/* Header Quick-Snap Controls & Active Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] px-4 py-2.5 sm:px-5">
        <div className="font-mono-tabular flex flex-wrap items-center gap-3 text-[10px] tracking-[0.06em] uppercase">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 transition-opacity",
              rounded === 0
                ? "text-[var(--niti-text-tertiary)] opacity-55"
                : "text-[var(--accent-brass)]",
            )}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[var(--accent-brass)]"
            />
            <span>{beforeLabel}</span>
          </span>
          <span aria-hidden="true" className="text-[var(--niti-hairline-strong)]">
            /
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 transition-opacity",
              rounded === 100
                ? "text-[var(--niti-text-tertiary)] opacity-55"
                : "text-[var(--accent-viridian)]",
            )}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full bg-[var(--accent-viridian)]"
            />
            <span>{afterLabel}</span>
          </span>
        </div>

        <div className="font-mono-tabular flex flex-wrap items-center gap-1 text-[10px]">
          {(
            [
              { label: "View Before (100%)", target: 100 },
              { label: "50 / 50 Split", target: 50 },
              { label: "View After (100%)", target: 0 },
            ] as const
          ).map((snap) => {
            const active = Math.abs(rounded - snap.target) <= 2;
            return (
              <button
                key={snap.label}
                type="button"
                onClick={() => {
                  draggingRef.current = false;
                  setDragging(false);
                  setPosition(snap.target);
                }}
                className={cn(
                  "cursor-pointer rounded-full border px-2.5 py-1 transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none",
                  active
                    ? "border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] text-[var(--niti-text-primary)]"
                    : "border-transparent text-[var(--niti-text-secondary)] hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)]",
                )}
              >
                {snap.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Clip-Path Viewport (Full-Width Layers, Zero Reflow) */}
      <div
        ref={stageRef}
        role="slider"
        tabIndex={0}
        aria-label={`Compare ${beforeLabel} and ${afterLabel}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={rounded}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className="relative min-h-[380px] w-full cursor-ew-resize overflow-hidden select-none focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:ring-inset focus-visible:outline-none sm:min-h-[260px]"
      >
        {/* Base Layer: After (Full Width 100%, Untouched Flow) */}
        <div className="absolute inset-0 flex h-full w-full items-center bg-[var(--niti-surface-elevated)]">
          {afterContent}
        </div>

        {/* Overlay Layer: Before (Full Width 100%, Clipped via inset) */}
        <div
          aria-hidden="true"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
          className={cn(
            "pointer-events-none absolute inset-0 flex h-full w-full items-center bg-[var(--niti-canvas)]",
            dragging
              ? "transition-none"
              : "transition-[clip-path] duration-200 ease-out",
          )}
        >
          {beforeContent}
        </div>

        {/* Vertical Divider Line + Brass Handle */}
        <div
          aria-hidden="true"
          style={{ left: `${position}%` }}
          className={cn(
            "pointer-events-none absolute top-0 bottom-0 z-[5] w-[1.5px] -translate-x-1/2 bg-[var(--accent-brass)]",
            dragging
              ? "transition-none"
              : "transition-[left] duration-200 ease-out",
          )}
        >
          <span className="absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--accent-brass-border)] bg-[var(--niti-surface-elevated)] text-[var(--niti-text-primary)] shadow-[var(--niti-shadow-elevated)]">
            <GripVertical size={14} strokeWidth={1.5} />
          </span>
        </div>
      </div>
    </div>
  );
}
