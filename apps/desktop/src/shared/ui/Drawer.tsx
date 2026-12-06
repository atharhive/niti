import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, type ReactNode } from "react";
import { drawerSpring, smoothEase } from "../motion";
import { Button } from "./Button";
import { cn } from "./cn";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  widthClassName?: string;
  closeLabel?: string;
  children: ReactNode;
}

export function Drawer({
  open,
  onClose,
  title,
  description,
  footer,
  widthClassName = "w-full max-w-[460px]",
  closeLabel = "Close panel",
  children,
}: DrawerProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[var(--z-drawer-backdrop)] flex justify-end">
          <motion.div
            key="niti-drawer-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: smoothEase }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--niti-backdrop)] backdrop-blur-[2px]"
          />

          <motion.aside
            key="niti-drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-describedby={description ? descriptionId : undefined}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={drawerSpring}
            className={cn(
              "relative z-[var(--z-drawer)] flex h-full flex-col border-l border-[var(--niti-hairline)]",
              "bg-[var(--niti-surface-elevated)] text-[var(--niti-text-primary)]",
              "shadow-[var(--niti-specular-top),var(--niti-shadow-elevated)]",
              widthClassName,
            )}
          >
            <header className="flex items-start justify-between gap-4 border-b border-[var(--niti-hairline)] px-5 py-4">
              <div className="min-w-0">
                {title ? (
                  <h2
                    id={titleId}
                    className="text-sm font-semibold tracking-[-0.01em] text-[var(--niti-text-primary)]"
                  >
                    {title}
                  </h2>
                ) : null}
                {description ? (
                  <p
                    id={descriptionId}
                    className="mt-1 text-xs leading-relaxed text-[var(--niti-text-secondary)]"
                  >
                    {description}
                  </p>
                ) : null}
              </div>

              <Button
                variant="icon"
                size="sm"
                onClick={onClose}
                aria-label={closeLabel}
              >
                <X size={15} strokeWidth={1.5} aria-hidden="true" />
              </Button>
            </header>

            <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

            {footer ? (
              <footer className="flex items-center justify-end gap-2 border-t border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-5 py-3">
                {footer}
              </footer>
            ) : null}
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
