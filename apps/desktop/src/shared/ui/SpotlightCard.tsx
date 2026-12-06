import {
  useCallback,
  useEffect,
  useRef,
  type HTMLAttributes,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cn } from "./cn";

export interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  registrationTicks?: boolean;
  specular?: boolean;
  children: ReactNode;
}

const TICK_POSITIONS = [
  "top-2 left-2",
  "top-2 right-2",
  "bottom-2 left-2",
  "bottom-2 right-2",
] as const;

export function SpotlightCard({
  registrationTicks = false,
  specular = true,
  className,
  children,
  onPointerMove,
  ...rest
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const coordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      onPointerMove?.(event);
      const node = cardRef.current;
      if (!node) return;
      const rect = node.getBoundingClientRect();
      coordsRef.current = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (!cardRef.current) return;
        cardRef.current.style.setProperty("--mx", `${coordsRef.current.x}px`);
        cardRef.current.style.setProperty("--my", `${coordsRef.current.y}px`);
      });
    },
    [onPointerMove],
  );

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      className={cn(
        "group/spotlight relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--niti-spotlight-border)] bg-[var(--niti-surface-elevated)]",
        specular && "shadow-[var(--niti-specular-top)]",
        className,
      )}
      {...rest}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-200 group-hover/spotlight:opacity-100"
        style={{
          background:
            "radial-gradient(360px circle at var(--mx, 50%) var(--my, 50%), var(--niti-spotlight-sheen), transparent 70%)",
        }}
      />

      <div
        aria-hidden="true"
        className="niti-spotlight-ring pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-200 group-hover/spotlight:opacity-100"
      />

      {registrationTicks
        ? TICK_POSITIONS.map((pos) => (
            <span
              key={pos}
              aria-hidden="true"
              className={cn(
                "font-mono-tabular pointer-events-none absolute z-[1] text-[10px] leading-none text-[var(--niti-text-primary)] opacity-15 select-none",
                pos,
              )}
            >
              +
            </span>
          ))
        : null}

      <div className="relative z-[2]">{children}</div>
    </div>
  );
}
