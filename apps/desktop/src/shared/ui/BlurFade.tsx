import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { smoothEase } from "../motion";
import { cn } from "./cn";

export interface BlurFadeProps {
  children: ReactNode;
  delay?: number;
  duration?: number;
  yOffset?: number;
  blur?: string;
  inView?: boolean;
  className?: string;
}

export function BlurFade({
  children,
  delay = 0,
  duration = 0.22,
  yOffset = 8,
  blur = "6px",
  inView = false,
  className,
}: BlurFadeProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const clampedDuration = Math.min(0.25, Math.max(0.1, duration));

  const initialVariant = prefersReducedMotion
    ? { opacity: 0 }
    : { opacity: 0, y: yOffset, filter: `blur(${blur})` };

  const visibleVariant = prefersReducedMotion
    ? { opacity: 1 }
    : { opacity: 1, y: 0, filter: "blur(0px)" };

  if (inView) {
    return (
      <motion.div
        initial={initialVariant}
        whileInView={visibleVariant}
        viewport={{ once: true, amount: 0.2 }}
        transition={{
          duration: prefersReducedMotion ? 0.14 : clampedDuration,
          delay: prefersReducedMotion ? 0 : delay,
          ease: smoothEase,
        }}
        className={cn(className)}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={initialVariant}
      animate={visibleVariant}
      transition={{
        duration: prefersReducedMotion ? 0.14 : clampedDuration,
        delay: prefersReducedMotion ? 0 : delay,
        ease: smoothEase,
      }}
      className={cn(className)}
    >
      {children}
    </motion.div>
  );
}
