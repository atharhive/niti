import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { drawerSpring, smoothEase } from "../motion";
import { cn } from "./cn";

interface OriginOffset {
  readonly x: number;
  readonly y: number;
}

interface MorphingDialogContextValue {
  open: boolean;
  setOpen: (next: boolean) => void;
  closeDialog: () => void;
  titleId: string;
  descriptionId: string;
  triggerRef: RefObject<HTMLButtonElement | null>;
  originOffset: OriginOffset;
  captureOriginOffset: () => void;
}

const MorphingDialogContext = createContext<MorphingDialogContextValue | null>(
  null,
);

function useMorphingDialogContext(caller: string): MorphingDialogContextValue {
  const ctx = useContext(MorphingDialogContext);
  if (!ctx) {
    throw new Error(`${caller} must be used inside <MorphingDialog>.`);
  }
  return ctx;
}

export interface MorphingDialogProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}

export function MorphingDialog({
  open: controlledOpen,
  onOpenChange,
  children,
}: MorphingDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const [originOffset, setOriginOffset] = useState<OriginOffset>({
    x: 0,
    y: 0,
  });
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const titleId = useId();
  const descriptionId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const prevOpenRef = useRef(open);

  const captureOriginOffset = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") {
      setOriginOffset({ x: 0, y: 0 });
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setOriginOffset({ x: 0, y: 0 });
      return;
    }
    const dx = rect.left + rect.width / 2 - window.innerWidth / 2;
    const dy = rect.top + rect.height / 2 - window.innerHeight / 2;
    setOriginOffset({
      x: Math.round(dx * 0.32),
      y: Math.round(dy * 0.32),
    });
  }, []);

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setUncontrolledOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  const closeDialog = useCallback(() => {
    setOpen(false);
  }, [setOpen]);

  useEffect(() => {
    if (prevOpenRef.current && !open) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
    prevOpenRef.current = open;
  }, [open]);

  return (
    <MorphingDialogContext.Provider
      value={{
        open,
        setOpen,
        closeDialog,
        titleId,
        descriptionId,
        triggerRef,
        originOffset,
        captureOriginOffset,
      }}
    >
      {children}
    </MorphingDialogContext.Provider>
  );
}

export interface MorphingDialogTriggerProps {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function MorphingDialogTrigger({
  children,
  className,
  ariaLabel,
}: MorphingDialogTriggerProps) {
  const { open, setOpen, triggerRef, captureOriginOffset } =
    useMorphingDialogContext("MorphingDialogTrigger");

  return (
    <button
      ref={triggerRef}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={ariaLabel}
      onClick={() => {
        captureOriginOffset();
        setOpen(true);
      }}
      className={cn(
        "cursor-pointer text-left transition-transform duration-150 ease-out active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none",
        open && "opacity-75",
        className,
      )}
    >
      {children}
    </button>
  );
}

export interface MorphingDialogContentProps {
  children: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  badge?: ReactNode;
  footer?: ReactNode;
  closeLabel?: string;
  className?: string;
}

export function MorphingDialogContent({
  children,
  title,
  description,
  badge,
  footer,
  closeLabel = "Close inspection dialog",
  className,
}: MorphingDialogContentProps) {
  const { open, closeDialog, titleId, descriptionId, originOffset } =
    useMorphingDialogContext("MorphingDialogContent");
  const prefersReducedMotion = Boolean(useReducedMotion());
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;

    const focusTimer = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeDialog();
        return;
      }

      if (event.key === "Tab" && surfaceRef.current) {
        const focusables = Array.from(
          surfaceRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === first || !surfaceRef.current.contains(active)) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last || !surfaceRef.current.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeDialog, open]);

  const portalBody = (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="morph-dialog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14, ease: smoothEase } }}
          transition={{ duration: 0.18, ease: smoothEase }}
          onClick={closeDialog}
          onWheel={(event) => event.stopPropagation()}
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center touch-none bg-[var(--niti-backdrop)] p-4 backdrop-blur-[6px] sm:p-6"
        >
          <motion.div
            ref={surfaceRef}
            key="morph-dialog-surface"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            onClick={(event) => event.stopPropagation()}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : {
                    opacity: 0,
                    x: originOffset.x,
                    y: originOffset.y,
                    scale: 0.92,
                    filter: "blur(6px)",
                  }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : {
                    opacity: 1,
                    x: 0,
                    y: 0,
                    scale: 1,
                    filter: "blur(0px)",
                  }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.1 } }
                : {
                    opacity: 0,
                    x: originOffset.x * 0.5,
                    y: originOffset.y * 0.5,
                    scale: 0.96,
                    filter: "blur(4px)",
                    transition: { duration: 0.14, ease: smoothEase },
                  }
            }
            transition={
              prefersReducedMotion ? { duration: 0.12 } : drawerSpring
            }
            className={cn(
              "relative z-[1] flex max-h-[88vh] w-full max-w-[740px] flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)] text-[var(--niti-text-primary)] shadow-[var(--niti-specular-top),var(--niti-shadow-elevated)]",
              className,
            )}
          >
            <header className="flex items-start justify-between gap-4 border-b border-[var(--niti-hairline)] px-5 py-4 sm:px-6">
              <div className="min-w-0">
                {badge ? <div className="mb-1.5">{badge}</div> : null}
                <h2
                  id={titleId}
                  className="font-display-swiss text-lg font-semibold tracking-[-0.02em] text-[var(--niti-text-primary)] sm:text-xl"
                >
                  {title}
                </h2>
                {description ? (
                  <p
                    id={descriptionId}
                    className="mt-1 text-xs leading-relaxed text-[var(--niti-text-secondary)]"
                  >
                    {description}
                  </p>
                ) : null}
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                aria-label={closeLabel}
                onClick={closeDialog}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-btn-secondary-bg)] text-[var(--niti-text-secondary)] transition-[transform,background-color,color] duration-150 ease-out hover:bg-[var(--niti-btn-secondary-hover)] hover:text-[var(--niti-text-primary)] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
              >
                <X size={15} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </header>

            <div className="niti-scrollbar flex-1 touch-pan-y overscroll-contain overflow-y-auto px-5 py-5 sm:px-6">
              {children}
            </div>

            {footer ? (
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-5 py-3.5 sm:px-6">
                {footer}
              </footer>
            ) : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document !== "undefined") {
    return createPortal(portalBody, document.body);
  }
  return portalBody;
}
