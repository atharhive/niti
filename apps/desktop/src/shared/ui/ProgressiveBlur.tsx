import { cn } from "./cn";

export interface ProgressiveBlurProps {
  direction?: "top" | "bottom";
  heightClassName?: string;
  className?: string;
}

const LAYER_STOPS = [
  { blurPx: 1.5, stopStart: 0, stopMid: 38, stopEnd: 62 },
  { blurPx: 3.5, stopStart: 22, stopMid: 58, stopEnd: 82 },
  { blurPx: 7, stopStart: 48, stopMid: 80, stopEnd: 100 },
] as const;

export function ProgressiveBlur({
  direction = "bottom",
  heightClassName = "h-16",
  className,
}: ProgressiveBlurProps) {
  const angle = direction === "bottom" ? "to bottom" : "to top";

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-0 z-[var(--z-sticky)] select-none",
        direction === "bottom" ? "bottom-0" : "top-0",
        heightClassName,
        className,
      )}
    >
      {LAYER_STOPS.map((layer) => {
        const mask = `linear-gradient(${angle}, transparent ${layer.stopStart}%, black ${layer.stopMid}%, black ${layer.stopEnd}%)`;
        return (
          <div
            key={layer.blurPx}
            className="absolute inset-0"
            style={{
              backdropFilter: `blur(${layer.blurPx}px)`,
              WebkitBackdropFilter: `blur(${layer.blurPx}px)`,
              maskImage: mask,
              WebkitMaskImage: mask,
            }}
          />
        );
      })}
      <div
        className="absolute inset-0"
        style={{
          background:
            direction === "bottom"
              ? "linear-gradient(to bottom, transparent 0%, var(--niti-canvas) 96%)"
              : "linear-gradient(to top, transparent 0%, var(--niti-canvas) 96%)",
          opacity: 0.72,
        }}
      />
    </div>
  );
}
