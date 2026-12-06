import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "./cn";

export interface RichPopoverSpec {
  readonly label: string;
  readonly value: string;
}

export interface RichPopoverProps {
  triggerLabel: ReactNode;
  triggerIcon?: ReactNode;
  triggerAriaLabel?: string;
  eyebrow?: string;
  title: string;
  description: string;
  specs?: readonly RichPopoverSpec[];
  footerNote?: string;
  align?: "left" | "center" | "right";
  side?: "top" | "bottom";
  variant?: "pill" | "inline";
  className?: string;
  popoverClassName?: string;
}

const STRONG_EASE_OUT = [0.23, 1, 0.32, 1] as const;
const VIEWPORT_GUTTER_PX = 12;

function resolveOrigin(
  side: "top" | "bottom",
  align: "left" | "center" | "right",
): string {
  const vertical = side === "bottom" ? "top" : "bottom";
  const horizontal =
    align === "left" ? "left" : align === "right" ? "right" : "center";
  return `${vertical} ${horizontal}`;
}

export function RichPopover({
  triggerLabel,
  triggerIcon,
  triggerAriaLabel,
  eyebrow,
  title,
  description,
  specs,
  footerNote,
  align = "left",
  side = "bottom",
  variant = "pill",
  className,
  popoverClassName,
}: RichPopoverProps) {
  const [open, setOpen] = useState(false);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [shiftX, setShiftX] = useState(0);
  const [dynamicOrigin, setDynamicOrigin] = useState<string | null>(null);
  const popoverId = useId();
  const titleId = useId();

  const closeAndRestore = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const updateViewportBounds = useCallback(() => {
    if (typeof window === "undefined") return;
    const triggerEl = triggerRef.current;
    const popEl = popoverRef.current;
    if (!triggerEl || !popEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const popRect = popEl.getBoundingClientRect();
    if (triggerRect.width <= 0 || popRect.width <= 0) {
      setShiftX(0);
      setDynamicOrigin(null);
      return;
    }

    const vw = window.innerWidth;
    const maxWidth = vw - VIEWPORT_GUTTER_PX * 2;
    const width = Math.min(popRect.width, maxWidth);

    let desiredLeft = triggerRect.left;
    if (align === "center") {
      desiredLeft = triggerRect.left + triggerRect.width / 2 - width / 2;
    } else if (align === "right") {
      desiredLeft = triggerRect.right - width;
    }

    const clampedLeft = Math.max(
      VIEWPORT_GUTTER_PX,
      Math.min(desiredLeft, vw - VIEWPORT_GUTTER_PX - width),
    );
    const nextShiftX = Math.round(clampedLeft - triggerRect.left);
    const triggerCenter = triggerRect.left + triggerRect.width / 2;
    const originX = Math.max(12, Math.min(width - 12, triggerCenter - clampedLeft));
    const originY = side === "bottom" ? "0px" : "100%";

    setShiftX(nextShiftX);
    setDynamicOrigin(`${Math.round(originX)}px ${originY}`);
  }, [align, side]);

  useLayoutEffect(() => {
    if (!open) {
      setShiftX(0);
      setDynamicOrigin(null);
      return undefined;
    }
    updateViewportBounds();
    window.addEventListener("resize", updateViewportBounds);
    return () => window.removeEventListener("resize", updateViewportBounds);
  }, [open, updateViewportBounds]);

  useEffect(() => {
    if (!open) return undefined;

    function handlePointerDown(event: PointerEvent | MouseEvent) {
      const target = event.target;
      if (
        containerRef.current &&
        target instanceof Node &&
        !containerRef.current.contains(target)
      ) {
        closeAndRestore(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeAndRestore(true);
      }
    }

    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeAndRestore, open]);

  const transformOrigin = dynamicOrigin ?? resolveOrigin(side, align);
  const sideClasses = side === "bottom" ? "top-full mt-2" : "bottom-full mb-2";
  const staticAlignClass =
    dynamicOrigin !== null
      ? "left-0"
      : align === "right"
        ? "right-0"
        : align === "center"
          ? "left-1/2 -translate-x-1/2"
          : "left-0";

  return (
    <div ref={containerRef} className={cn("relative inline-flex", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? popoverId : undefined}
        aria-label={triggerAriaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "group inline-flex cursor-pointer items-center gap-1.5 transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none",
          variant === "inline"
            ? cn(
                "rounded-[var(--radius-xs)] py-0.5 text-[12px] font-medium",
                open
                  ? "text-[var(--niti-text-primary)]"
                  : "text-[var(--niti-text-secondary)] hover:text-[var(--niti-text-primary)]",
              )
            : cn(
                "font-mono-tabular rounded-full border px-3 py-1.5 text-[11px]",
                open
                  ? "border-[var(--accent-viridian-border)] bg-[var(--accent-viridian-soft)] text-[var(--niti-text-primary)]"
                  : "border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] text-[var(--niti-text-secondary)] hover:border-[var(--niti-silver-border)] hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)]",
              ),
        )}
      >
        {triggerIcon ? (
          <span
            className={cn(
              "shrink-0 transition-opacity duration-150",
              variant === "inline"
                ? open
                  ? "text-[var(--accent-viridian)] opacity-100"
                  : "text-[var(--accent-viridian)] opacity-75 group-hover:opacity-100"
                : "text-[var(--accent-viridian)]",
            )}
          >
            {triggerIcon}
          </span>
        ) : null}
        <span
          className={cn(
            variant === "inline" &&
              "border-b border-dashed pb-px transition-colors duration-150",
            variant === "inline" &&
              (open
                ? "border-[var(--accent-viridian)]"
                : "border-[var(--niti-hairline-strong)] group-hover:border-[var(--accent-viridian-border)]"),
          )}
        >
          {triggerLabel}
        </span>
        {variant === "pill" ? (
          <ChevronDown
            size={11}
            strokeWidth={1.6}
            aria-hidden="true"
            className={cn(
              "text-[var(--niti-text-tertiary)] transition-transform duration-150 ease-out",
              open && "rotate-180 text-[var(--accent-viridian)]",
            )}
          />
        ) : null}
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            ref={popoverRef}
            id={popoverId}
            role="dialog"
            aria-modal="false"
            aria-labelledby={titleId}
            style={{
              transformOrigin,
              left: dynamicOrigin !== null ? `${shiftX}px` : undefined,
            }}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    scale: 0.95,
                    y: side === "bottom" ? -4 : 4,
                    filter: "blur(8px)",
                  }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0, filter: "blur(0px)" }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    scale: 0.96,
                    y: side === "bottom" ? -3 : 3,
                    filter: "blur(4px)",
                  }
            }
            transition={{ duration: 0.18, ease: STRONG_EASE_OUT }}
            className={cn(
              "absolute z-[var(--z-popover)] w-[290px] max-w-[calc(100vw-1.5rem)] rounded-[var(--radius-lg)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)]/98 p-4 text-left shadow-[var(--niti-specular-top),var(--niti-dock-shadow)] backdrop-blur-2xl sm:w-[320px]",
              sideClasses,
              staticAlignClass,
              popoverClassName,
            )}
          >
            {eyebrow ? (
              <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--accent-brass)]">
                {eyebrow}
              </p>
            ) : null}

            <h3
              id={titleId}
              className="font-display-swiss mt-1 text-sm font-semibold tracking-[-0.015em] text-[var(--niti-text-primary)]"
            >
              {title}
            </h3>

            <p className="mt-1.5 text-xs leading-relaxed text-[var(--niti-text-secondary)]">
              {description}
            </p>

            {specs && specs.length > 0 ? (
              <dl className="font-mono-tabular mt-3 flex flex-col gap-1.5 border-t border-[var(--niti-hairline)] pt-2.5 text-[11px]">
                {specs.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-3"
                  >
                    <dt className="text-[var(--niti-text-tertiary)]">
                      {item.label}
                    </dt>
                    <dd className="font-medium text-[var(--niti-text-primary)]">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            {footerNote ? (
              <p className="font-mono-tabular mt-3 border-t border-[var(--niti-hairline)] pt-2 text-[10px] text-[var(--accent-viridian)]">
                {footerNote}
              </p>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
