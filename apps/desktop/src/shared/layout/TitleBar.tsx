import { Minus, Moon, Square, Sun, Terminal, X } from "lucide-react";
import { Kbd } from "../ui";
import {
  closeWindow,
  isTauriRuntime,
  minimizeWindow,
  toggleMaximizeWindow,
} from "./tauriWindow";
import type { ThemeMode } from "./theme";

export interface TitleBarProps {
  sectionLabel: string;
  onCommandTrigger: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  showWindowControls?: boolean;
}

export function TitleBar({
  sectionLabel,
  onCommandTrigger,
  theme,
  onToggleTheme,
  showWindowControls,
}: TitleBarProps) {
  const renderWindowControls = showWindowControls ?? isTauriRuntime();
  const isObsidian = theme === "obsidian";

  return (
    <header
      data-tauri-drag-region=""
      className="flex h-9 shrink-0 items-center justify-between gap-3 border-b border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 select-none"
    >
      <div
        data-tauri-drag-region=""
        className="flex min-w-0 items-center gap-2 text-xs"
      >
        <span
          data-tauri-drag-region=""
          className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--niti-accent-border)] bg-[var(--niti-accent-soft)] text-[10px] font-semibold text-[var(--niti-accent-text)]"
          aria-hidden="true"
        >
          N
        </span>
        <span
          data-tauri-drag-region=""
          className="font-semibold tracking-[-0.01em] text-[var(--niti-text-primary)]"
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
          className="hidden text-[var(--niti-text-secondary)] sm:inline"
        >
          Workstation
        </span>
        <span
          data-tauri-drag-region=""
          className="hidden text-[var(--niti-text-tertiary)] sm:inline"
          aria-hidden="true"
        >
          /
        </span>
        <span
          data-tauri-drag-region=""
          className="truncate font-medium text-[var(--niti-text-primary)]"
        >
          {sectionLabel}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onCommandTrigger}
          aria-label="Focus Command Bar"
          className="inline-flex h-6 cursor-pointer items-center gap-2 rounded-full border border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] px-2.5 text-[11px] font-medium text-[var(--niti-text-secondary)] shadow-[var(--niti-specular-top)] transition-[border-color,color,background-color] duration-150 hover:border-[var(--niti-hairline-strong)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none active:scale-[0.98]"
        >
          <Terminal size={12} strokeWidth={1.5} aria-hidden="true" />
          <span>Command</span>
          <Kbd size="sm">Ctrl K</Kbd>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={
            isObsidian
              ? "Switch to Warm Stone light theme"
              : "Switch to Obsidian dark theme"
          }
          title={
            isObsidian ? "Warm Stone (Daytime)" : "Obsidian Graphite (Dark)"
          }
          className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] px-2 text-[11px] font-medium text-[var(--niti-text-secondary)] shadow-[var(--niti-specular-top)] transition-[border-color,color,background-color] duration-150 hover:border-[var(--niti-hairline-strong)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none active:scale-[0.98]"
        >
          {isObsidian ? (
            <Sun size={13} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Moon size={13} strokeWidth={1.5} aria-hidden="true" />
          )}
          <span className="hidden md:inline">
            {isObsidian ? "Stone" : "Obsidian"}
          </span>
        </button>

        {renderWindowControls ? (
          <div
            className="ml-1 flex items-center gap-0.5 border-l border-[var(--niti-hairline)] pl-1.5"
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
