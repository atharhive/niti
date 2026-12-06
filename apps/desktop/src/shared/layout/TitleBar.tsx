import {
  ChevronDown,
  Download,
  FileSpreadsheet,
  Minus,
  Monitor,
  Play,
  Square,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../ui/cn";
import {
  closeWindow,
  isTauriRuntime,
  minimizeWindow,
  toggleMaximizeWindow,
} from "./tauriWindow";

export interface TitleBarDemoActions {
  busy?: boolean;
  tallyOpening?: boolean;
  workbookReady?: boolean;
  workbookHref?: string;
  onRunSample: () => void;
  onOpenTally: () => void;
}

export interface TitleBarProps {
  sectionLabel: string;
  demoActions?: TitleBarDemoActions;
  showWindowControls?: boolean;
}

export function TitleBar({
  sectionLabel,
  demoActions,
  showWindowControls,
}: TitleBarProps) {
  const renderWindowControls = showWindowControls ?? isTauriRuntime();
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const demoMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!demoMenuOpen) return;

    function handlePointerDown(event: MouseEvent) {
      if (
        demoMenuRef.current &&
        event.target instanceof Node &&
        !demoMenuRef.current.contains(event.target)
      ) {
        setDemoMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDemoMenuOpen(false);
      }
    }

    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [demoMenuOpen]);

  return (
    <header
      data-tauri-drag-region=""
      className="relative z-[var(--z-popover)] flex h-11 shrink-0 items-center justify-between gap-4 bg-transparent px-5 select-none"
    >
      <div
        data-tauri-drag-region=""
        className="flex min-w-0 items-center gap-2 text-xs"
      >
        <span
          data-tauri-drag-region=""
          className="text-[13px] font-semibold tracking-[-0.02em] text-[var(--niti-text-primary)]"
        >
          Niti
        </span>
        <span
          data-tauri-drag-region=""
          className="text-[var(--niti-text-tertiary)]"
          aria-hidden="true"
        >
          /
        </span>
        <span
          data-tauri-drag-region=""
          className="truncate text-[var(--niti-text-secondary)]"
        >
          {sectionLabel}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        {demoActions ? (
          <div ref={demoMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setDemoMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={demoMenuOpen}
              className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-[var(--niti-text-secondary)] transition-colors duration-150 hover:bg-[var(--niti-btn-secondary-bg)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
            >
              <Play size={11} strokeWidth={1.5} aria-hidden="true" />
              <span>Quick Demo</span>
              <ChevronDown
                size={12}
                strokeWidth={1.5}
                aria-hidden="true"
                className={cn(
                  "transition-transform duration-150",
                  demoMenuOpen && "rotate-180",
                )}
              />
            </button>

            {demoMenuOpen ? (
              <div
                role="menu"
                aria-label="Quick Demo actions"
                className="absolute top-full right-0 z-[var(--z-popover)] mt-1.5 w-64 rounded-[var(--radius-lg)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)] p-1.5 shadow-[var(--niti-specular-top),var(--niti-shadow-elevated)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  disabled={demoActions.busy}
                  onClick={() => {
                    setDemoMenuOpen(false);
                    demoActions.onRunSample();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs font-medium text-[var(--niti-text-primary)] transition-colors hover:bg-[var(--niti-surface-hover)] disabled:pointer-events-none disabled:opacity-50"
                >
                  <FileSpreadsheet
                    size={14}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="shrink-0 text-[var(--niti-accent)]"
                  />
                  <span>Run Sharma sample (no model)</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  disabled={demoActions.busy}
                  onClick={() => {
                    setDemoMenuOpen(false);
                    demoActions.onOpenTally();
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs font-medium text-[var(--niti-text-primary)] transition-colors hover:bg-[var(--niti-surface-hover)] disabled:pointer-events-none disabled:opacity-50"
                >
                  <Monitor
                    size={14}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="shrink-0 text-[var(--niti-silver)]"
                  />
                  <span>
                    {demoActions.tallyOpening
                      ? "Opening Tally form…"
                      : "Open Ledger Creation in Tally"}
                  </span>
                </button>

                {demoActions.workbookReady && demoActions.workbookHref ? (
                  <a
                    role="menuitem"
                    href={demoActions.workbookHref}
                    onClick={() => setDemoMenuOpen(false)}
                    className="mt-1 flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] border-t border-[var(--niti-hairline)] px-2.5 pt-2.5 pb-2 text-xs font-medium text-[var(--niti-accent-text)] transition-colors hover:bg-[var(--niti-surface-hover)]"
                  >
                    <Download
                      size={14}
                      strokeWidth={1.5}
                      aria-hidden="true"
                      className="shrink-0"
                    />
                    <span>Download draft workbook</span>
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {renderWindowControls ? (
          <div
            className="ml-1 flex items-center gap-0.5 pl-1.5"
            aria-label="Window controls"
          >
            <button
              type="button"
              onClick={() => void minimizeWindow()}
              aria-label="Minimize window"
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--niti-text-secondary)] transition-colors duration-150 hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
            >
              <Minus size={13} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void toggleMaximizeWindow()}
              aria-label="Toggle maximize window"
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--niti-text-secondary)] transition-colors duration-150 hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
            >
              <Square size={11} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => void closeWindow()}
              aria-label="Close window"
              className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--niti-text-secondary)] transition-colors duration-150 hover:bg-[var(--niti-alert-soft)] hover:text-[var(--niti-alert-text)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
            >
              <X size={13} strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
