import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export interface KbdProps extends HTMLAttributes<HTMLElement> {
  size?: "sm" | "md";
  children: ReactNode;
}

const SIZE_CLASSES: Record<"sm" | "md", string> = {
  sm: "h-5 min-w-[1.25rem] px-1.5 text-[10px]",
  md: "h-6 min-w-[1.5rem] px-2 text-[11px]",
};

export function Kbd({
  size = "sm",
  className,
  children,
  ...rest
}: KbdProps) {
  return (
    <kbd
      className={cn(
        "font-mono-tabular inline-flex items-center justify-center rounded-[var(--radius-xs)] border border-[var(--niti-hairline-strong)]",
        "bg-[var(--niti-surface-elevated)] leading-none font-medium text-[var(--niti-text-secondary)]",
        "shadow-[inset_0_-1px_0_var(--niti-hairline-strong)] select-none",
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      {children}
    </kbd>
  );
}
