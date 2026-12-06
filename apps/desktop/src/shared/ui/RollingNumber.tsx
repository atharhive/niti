import { motion, useReducedMotion } from "motion/react";
import { snappySpring } from "../motion";
import { cn } from "./cn";

export interface RollingNumberProps {
  value: number;
  format?: (value: number) => string;
  className?: string;
}

const DIGIT_STRIP = "0\n1\n2\n3\n4\n5\n6\n7\n8\n9";
const DIGIT_ROW_HEIGHT_EM = 1.15;

function DigitWheel({ digit }: { digit: number }) {
  const prefersReducedMotion = useReducedMotion();
  const safeDigit = Number.isFinite(digit)
    ? Math.max(0, Math.min(9, Math.trunc(digit)))
    : 0;

  return (
    <span className="relative inline-flex h-[1.15em] w-[1ch] items-start overflow-hidden align-bottom">
      <motion.span
        initial={false}
        animate={{ y: `-${safeDigit * DIGIT_ROW_HEIGHT_EM}em` }}
        transition={prefersReducedMotion ? { duration: 0 } : snappySpring}
        className="block h-[11.5em] w-[1ch] shrink-0 whitespace-pre text-center leading-[1.15em]"
      >
        {DIGIT_STRIP}
      </motion.span>
    </span>
  );
}

export function RollingNumber({
  value,
  format,
  className,
}: RollingNumberProps) {
  const formatted = format ? format(value) : String(value);
  const chars = Array.from(formatted);

  return (
    <span
      className={cn(
        "font-mono-tabular relative inline-flex items-baseline leading-none",
        className,
      )}
    >
      <span className="sr-only">{formatted}</span>
      <span aria-hidden="true" className="inline-flex items-baseline">
        {chars.map((char, idx) => {
          const fromRight = chars.length - idx;
          if (char >= "0" && char <= "9") {
            return (
              <DigitWheel key={`d-${fromRight}`} digit={Number(char)} />
            );
          }
          return (
            <span key={`s-${fromRight}-${char}`} className="leading-[1.15em]">
              {char}
            </span>
          );
        })}
      </span>
    </span>
  );
}
