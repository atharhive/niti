import { Moon, Search, Sun } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { snappySpring } from "../motion";
import { RollingNumber } from "../ui";
import { cn } from "../ui/cn";
import { NAV_ITEMS, type NavSectionId } from "./navRegistry";
import type { ThemeMode } from "./theme";

export interface SpatialDockProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  onCommandTrigger: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  approvalsCount?: number;
  cubeSlot?: ReactNode;
}

export function SpatialDock({
  activeSection,
  onSelectSection,
  onCommandTrigger,
  theme,
  onToggleTheme,
  approvalsCount = 0,
  cubeSlot,
}: SpatialDockProps) {
  const isObsidian = theme === "obsidian";

  return (
    <div className="pointer-events-none fixed bottom-[42px] left-1/2 z-[var(--z-popover)] -translate-x-1/2 px-3">
      <nav
        aria-label="Primary dock navigation"
        className="pointer-events-auto flex items-center gap-1 rounded-full border border-[var(--niti-dock-border)] bg-[var(--niti-dock-bg)] p-1.5 shadow-[var(--niti-specular-top),var(--niti-dock-shadow)] backdrop-blur-[20px] select-none"
      >
        <button
          type="button"
          onClick={() => onSelectSection("feed")}
          aria-label="Niti Workbench · Return to Feed"
          title="Niti Workbench"
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none active:scale-95"
        >
          {cubeSlot ? (
            cubeSlot
          ) : (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[var(--niti-accent)]"
            />
          )}
        </button>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px shrink-0 bg-[var(--niti-hairline-strong)]"
        />

        <div className="flex items-center gap-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const showApprovalCount =
              item.id === "approvals" && approvalsCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={isActive ? "page" : undefined}
                aria-label={
                  showApprovalCount
                    ? `${item.label} (${approvalsCount} pending)`
                    : item.label
                }
                title={`${item.label} (${item.shortcut})`}
                className={cn(
                  "group relative flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors duration-150",
                  "focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none active:scale-[0.97]",
                  isActive
                    ? "text-[var(--niti-text-primary)]"
                    : "text-[var(--niti-text-secondary)] hover:text-[var(--niti-text-primary)]",
                )}
              >
                {isActive ? (
                  <motion.span
                    layoutId="dock-active-pill"
                    transition={snappySpring}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)] shadow-[var(--niti-specular-top)]"
                  />
                ) : null}

                <Icon
                  size={14}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className={cn(
                    "relative z-[1] shrink-0 transition-transform duration-150 group-hover:-translate-y-[1.5px]",
                    isActive
                      ? "text-[var(--niti-accent)]"
                      : "text-[var(--niti-text-secondary)] group-hover:text-[var(--niti-text-primary)]",
                  )}
                />

                <span className="relative z-[1] hidden sm:inline">
                  {item.label}
                </span>

                {showApprovalCount ? (
                  <span className="relative z-[1] inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] px-1 text-[10px] font-semibold text-[var(--niti-approval-text)]">
                    <RollingNumber value={approvalsCount} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <span
          aria-hidden="true"
          className="mx-1 h-4 w-px shrink-0 bg-[var(--niti-hairline-strong)]"
        />

        <button
          type="button"
          onClick={onCommandTrigger}
          aria-label="Open Command Palette"
          title="Command Palette (Ctrl K)"
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-xs text-[var(--niti-text-secondary)] transition-colors duration-150 hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none active:scale-[0.97]"
        >
          <Search size={13} strokeWidth={1.5} aria-hidden="true" />
          <span className="font-mono-tabular hidden text-[10px] text-[var(--niti-text-tertiary)] md:inline">
            Ctrl K
          </span>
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
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--niti-text-secondary)] transition-colors duration-150 hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none active:scale-[0.97]"
        >
          {isObsidian ? (
            <Sun size={14} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Moon size={14} strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
      </nav>
    </div>
  );
}
