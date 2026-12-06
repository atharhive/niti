import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type BadgeTone = "verified" | "approval" | "alert" | "accent" | "neutral";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  mono?: boolean;
  dot?: boolean;
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  verified:
    "border-[var(--niti-verified-border)] bg-[var(--niti-verified-soft)] text-[var(--niti-verified-text)]",
  approval:
    "border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] text-[var(--niti-approval-text)]",
  alert:
    "border-[var(--niti-alert-border)] bg-[var(--niti-alert-soft)] text-[var(--niti-alert-text)]",
  accent:
    "border-[var(--niti-accent-border)] bg-[var(--niti-accent-soft)] text-[var(--niti-accent-text)]",
  neutral:
    "border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] text-[var(--niti-text-secondary)]",
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  verified: "bg-[var(--niti-verified)]",
  approval: "bg-[var(--niti-approval)]",
  alert: "bg-[var(--niti-alert)]",
  accent: "bg-[var(--niti-accent)]",
  neutral: "bg-[var(--niti-silver)]",
};

export function Badge({
  tone = "neutral",
  mono = false,
  dot = false,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap",
        mono && "font-mono-tabular tracking-[0.02em]",
        TONE_CLASSES[tone],
        className,
      )}
      {...rest}
    >
      {dot ? (
        <span
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOT_CLASSES[tone])}
          aria-hidden="true"
        />
      ) : null}
      {children}
    </span>
  );
}
