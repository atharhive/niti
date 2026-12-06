import { useInView, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "./cn";

export interface DecryptedTextProps {
  text: string;
  speedMs?: number;
  className?: string;
}

const GLYPHS = "0123456789ABCDEF₹XYZ";

export function DecryptedText({
  text,
  speedMs = 28,
  className,
}: DecryptedTextProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const isInView = useInView(ref, { once: true, amount: 0.4 });
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(text);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const runScramble = useCallback(() => {
    if (prefersReducedMotion) {
      setDisplay(text);
      return;
    }

    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    let step = 0;
    const totalChars = text.length;
    timerRef.current = setInterval(() => {
      step += 1;
      const resolvedCount = Math.floor((step / 12) * totalChars);

      const next = Array.from(text)
        .map((char, idx) => {
          if (idx < resolvedCount || char === " " || char === "·") {
            return char;
          }
          return GLYPHS[(idx + step) % GLYPHS.length] ?? char;
        })
        .join("");

      setDisplay(next);

      if (resolvedCount >= totalChars) {
        if (timerRef.current !== null) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setDisplay(text);
      }
    }, speedMs);
  }, [prefersReducedMotion, speedMs, text]);

  useEffect(() => {
    setDisplay(text);
    if (isInView && !prefersReducedMotion) {
      runScramble();
    }
    return () => {
      if (timerRef.current !== null) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isInView, prefersReducedMotion, runScramble, text]);

  return (
    <span
      ref={ref}
      onMouseEnter={runScramble}
      className={cn("font-mono-tabular inline-block", className)}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{display}</span>
    </span>
  );
}
