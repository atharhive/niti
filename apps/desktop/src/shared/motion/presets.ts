import type { Transition } from "motion/react";

export const snappySpring = {
  type: "spring",
  stiffness: 420,
  damping: 34,
  mass: 0.8,
} as const satisfies Transition;

export const drawerSpring = {
  type: "spring",
  stiffness: 320,
  damping: 32,
  mass: 0.9,
} as const satisfies Transition;

export const smoothEase = [0.22, 1, 0.36, 1] as const;

export const smoothTransition = {
  duration: 0.22,
  ease: smoothEase,
} as const satisfies Transition;

const ROW_STAGGER_STEP_S = 0.03;
const ROW_STAGGER_MAX_TOTAL_S = 0.24;

/**
 * Compute a staggered transition for list/table rows, capping per-row
 * increment at 0.03s and total cumulative stagger delay at 0.24s.
 */
export function staggerRow(index: number, totalRows?: number): Transition {
  const safeIndex = Math.max(0, index);
  const step =
    totalRows && totalRows > 1
      ? Math.min(ROW_STAGGER_STEP_S, ROW_STAGGER_MAX_TOTAL_S / (totalRows - 1))
      : ROW_STAGGER_STEP_S;
  const delay = Math.min(safeIndex * step, ROW_STAGGER_MAX_TOTAL_S);

  return {
    duration: 0.22,
    ease: smoothEase,
    delay,
  };
}
