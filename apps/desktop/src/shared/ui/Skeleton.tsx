import type { CSSProperties, HTMLAttributes } from "react";
import { cn } from "./cn";

export type SkeletonVariant = "line" | "block" | "circle";

export interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  variant?: SkeletonVariant;
  width?: string | number;
  height?: string | number;
}

const VARIANT_CLASSES: Record<SkeletonVariant, string> = {
  line: "h-3.5 w-full rounded-[var(--radius-xs)]",
  block: "h-20 w-full rounded-[var(--radius-md)]",
  circle: "h-9 w-9 rounded-full",
};

export function Skeleton({
  variant = "line",
  width,
  height,
  style,
  className,
  ...rest
}: SkeletonProps) {
  const inlineStyle: CSSProperties = {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
    ...style,
  };

  return (
    <div
      aria-hidden="true"
      style={inlineStyle}
      className={cn(
        "niti-skeleton-shimmer shrink-0",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...rest}
    />
  );
}
