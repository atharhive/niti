import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

export interface CardProps extends HTMLAttributes<HTMLElement> {
  header?: ReactNode;
  footer?: ReactNode;
  specular?: boolean;
  elevated?: boolean;
  padded?: boolean;
  bodyClassName?: string;
}

export interface CardSlotProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function CardHeader({ className, children, ...rest }: CardSlotProps) {
  return (
    <header
      className={cn(
        "flex items-center justify-between gap-3 border-b border-[var(--niti-hairline)] px-4 py-3 text-sm font-medium text-[var(--niti-text-primary)]",
        className,
      )}
      {...rest}
    >
      {children}
    </header>
  );
}

export function CardBody({ className, children, ...rest }: CardSlotProps) {
  return (
    <div className={cn("p-4", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({ className, children, ...rest }: CardSlotProps) {
  return (
    <footer
      className={cn(
        "flex items-center justify-between gap-3 border-t border-[var(--niti-hairline)] px-4 py-3 text-xs text-[var(--niti-text-secondary)]",
        className,
      )}
      {...rest}
    >
      {children}
    </footer>
  );
}

export function Card({
  header,
  footer,
  specular = true,
  elevated = false,
  padded = true,
  bodyClassName,
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <section
      className={cn(
        "overflow-hidden rounded-[var(--radius-lg)] border border-[var(--niti-hairline)] text-[var(--niti-text-primary)]",
        elevated
          ? "bg-[var(--niti-surface-elevated)]"
          : "bg-[var(--niti-surface)]",
        specular && "shadow-[var(--niti-specular-top)]",
        className,
      )}
      {...rest}
    >
      {header ? <CardHeader>{header}</CardHeader> : null}
      {children !== undefined && children !== null ? (
        padded ? (
          <CardBody className={bodyClassName}>{children}</CardBody>
        ) : (
          <div className={bodyClassName}>{children}</div>
        )
      ) : null}
      {footer ? <CardFooter>{footer}</CardFooter> : null}
    </section>
  );
}
