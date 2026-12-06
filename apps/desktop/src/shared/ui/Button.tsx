import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "icon";
export type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "border-[var(--niti-btn-primary-border)] bg-[var(--niti-btn-primary-bg)] text-[var(--niti-btn-primary-text)] shadow-[var(--niti-btn-primary-shadow)] hover:brightness-95",
  secondary:
    "border-[var(--niti-btn-secondary-border)] bg-[var(--niti-btn-secondary-bg)] text-[var(--niti-text-primary)] shadow-[var(--niti-specular-top)] hover:bg-[var(--niti-btn-secondary-hover)]",
  ghost:
    "border-transparent bg-transparent text-[var(--niti-text-secondary)] hover:border-[var(--niti-hairline)] hover:bg-[var(--niti-btn-secondary-bg)] hover:text-[var(--niti-text-primary)]",
  danger:
    "border-[var(--niti-alert-border)] bg-[var(--niti-alert-soft)] text-[var(--niti-alert-text)] hover:bg-[var(--niti-alert-hover)]",
  icon:
    "border-[var(--niti-hairline)] bg-[var(--niti-btn-secondary-bg)] text-[var(--niti-text-secondary)] shadow-[var(--niti-specular-top)] hover:border-[var(--niti-hairline-strong)] hover:bg-[var(--niti-btn-secondary-hover)] hover:text-[var(--niti-text-primary)]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-7 px-2.5 text-xs gap-1.5 rounded-[var(--radius-sm)]",
  md: "h-[34px] px-3.5 text-[13px] gap-2 rounded-[var(--radius-md)]",
};

const ICON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-7 w-7 p-0 rounded-[var(--radius-sm)]",
  md: "h-[34px] w-[34px] p-0 rounded-[var(--radius-md)]",
};

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);
  const sizeClasses =
    variant === "icon" ? ICON_SIZE_CLASSES[size] : SIZE_CLASSES[size];

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex shrink-0 items-center justify-center border font-medium whitespace-nowrap select-none",
        "transition-[transform,background-color,border-color,color,box-shadow,filter] duration-150 ease-out",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--niti-canvas)]",
        "enabled:cursor-pointer enabled:active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        VARIANT_CLASSES[variant],
        sizeClasses,
        className,
      )}
      {...rest}
    >
      {loading ? (
        <Loader2
          size={size === "sm" ? 13 : 14}
          strokeWidth={1.5}
          className="animate-spin"
          aria-hidden="true"
        />
      ) : (
        leftIcon
      )}
      {children}
      {!loading ? rightIcon : null}
    </button>
  );
}
