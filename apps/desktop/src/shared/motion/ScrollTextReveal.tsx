import {
  motion,
  useMotionTemplate,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useRef, type RefObject } from "react";
import { cn } from "../ui/cn";

export interface ScrollTextRevealProps {
  text: string;
  containerRef?: RefObject<HTMLElement | null>;
  highlightWords?: readonly string[];
  className?: string;
}

function RevealWord({
  word,
  progress,
  range,
  highlight,
}: {
  word: string;
  progress: MotionValue<number>;
  range: [number, number];
  highlight: boolean;
}) {
  const [start, end] = range;
  const mid = start + (end - start) * 0.55;

  const opacity = useTransform(progress, [start, end], [0.14, 1]);
  const y = useTransform(progress, [start, end], [10, 0]);
  const blurPx = useTransform(progress, [start, end], [2.5, 0]);
  const filter = useMotionTemplate`blur(${blurPx}px)`;

  const scale = useTransform(
    progress,
    [start, mid, end],
    highlight ? [1, 1.025, 1] : [1, 1, 1],
  );
  const color = useTransform(
    progress,
    [start, mid, end],
    highlight
      ? [
          "var(--niti-text-secondary)",
          "var(--accent-viridian)",
          "var(--accent-viridian)",
        ]
      : [
          "var(--niti-text-secondary)",
          "var(--niti-text-primary)",
          "var(--niti-text-primary)",
        ],
  );
  const underlineScaleX = useTransform(progress, [mid, end], [0, 1]);

  return (
    <motion.span
      style={{ opacity, y, filter, scale, color }}
      className={cn(
        "relative mr-[0.26em] inline-block will-change-[transform,opacity,filter]",
        highlight ? "pb-1 font-bold" : "font-medium",
      )}
    >
      {word}
      {highlight ? (
        <motion.span
          aria-hidden="true"
          style={{ scaleX: underlineScaleX }}
          className="pointer-events-none absolute right-0 bottom-0 left-0 h-[2px] origin-left rounded-full bg-[var(--accent-brass)]"
        />
      ) : null}
    </motion.span>
  );
}

export function ScrollTextReveal({
  text,
  containerRef,
  highlightWords = [],
  className,
}: ScrollTextRevealProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: wrapperRef,
    container: containerRef,
    offset: ["start 0.86", "end 0.44"],
  });

  const railScaleY = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 30,
    restDelta: 0.001,
  });

  const words = text.trim().split(/\s+/);
  const highlightSet = new Set(
    highlightWords.map((w) => w.replace(/[.,;:!?]+$/, "").toLowerCase()),
  );

  if (prefersReducedMotion) {
    return (
      <div ref={wrapperRef} className="relative pl-5 sm:pl-7">
        <div
          aria-hidden="true"
          className="absolute top-1 bottom-1 left-0 w-[2px] overflow-hidden rounded-full bg-[var(--niti-hairline)]"
        >
          <div className="h-full w-full bg-gradient-to-b from-[var(--accent-viridian)] to-[var(--accent-brass)]" />
        </div>

        <p
          className={cn(
            "font-display-swiss text-[30px] leading-[1.24] font-medium sm:text-[42px]",
            className,
          )}
        >
          {words.map((word, idx) => {
            const clean = word.replace(/[.,;:!?]+$/, "").toLowerCase();
            const highlight = highlightSet.has(clean);
            return (
              <span
                key={`${idx}-${word}`}
                className={cn(
                  "relative mr-[0.26em] inline-block",
                  highlight
                    ? "pb-1 font-bold text-[var(--accent-viridian)] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:rounded-full after:bg-[var(--accent-brass)]"
                    : "text-[var(--niti-text-primary)]",
                )}
              >
                {word}
              </span>
            );
          })}
        </p>
      </div>
    );
  }

  return (
    <div ref={wrapperRef} className="relative pl-5 sm:pl-7">
      <div
        aria-hidden="true"
        className="absolute top-1 bottom-1 left-0 w-[2px] overflow-hidden rounded-full bg-[var(--niti-hairline)]"
      >
        <motion.div
          style={{ scaleY: railScaleY }}
          className="h-full w-full origin-top rounded-full bg-gradient-to-b from-[var(--accent-viridian)] to-[var(--accent-brass)]"
        />
      </div>

      <p
        className={cn(
          "font-display-swiss text-[30px] leading-[1.24] sm:text-[42px]",
          className,
        )}
      >
        {words.map((word, idx) => {
          const start = (idx / words.length) * 0.8;
          const end = Math.min(1, start + 0.2);
          const clean = word.replace(/[.,;:!?]+$/, "").toLowerCase();
          return (
            <RevealWord
              key={`${idx}-${word}`}
              word={word}
              progress={scrollYProgress}
              range={[start, end]}
              highlight={highlightSet.has(clean)}
            />
          );
        })}
      </p>
    </div>
  );
}
