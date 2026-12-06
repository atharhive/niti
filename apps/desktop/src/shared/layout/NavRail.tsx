import {
  Activity,
  FileCheck2,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { SHORTCUT_CHORDS, type ShortcutSection } from "../../lib/shortcuts";
import { snappySpring } from "../motion";
import { Badge, Kbd } from "../ui";
import { cn } from "../ui/cn";

export type NavSectionId = ShortcutSection;

export interface NavItem {
  id: NavSectionId;
  label: string;
  icon: LucideIcon;
  shortcut: string;
}

export const NAV_ITEMS: readonly NavItem[] = [
  {
    id: "feed",
    label: "Feed",
    icon: Activity,
    shortcut: SHORTCUT_CHORDS.feed,
  },
  {
    id: "approvals",
    label: "Approvals",
    icon: ShieldCheck,
    shortcut: SHORTCUT_CHORDS.approvals,
  },
  {
    id: "clients",
    label: "Clients",
    icon: Users,
    shortcut: SHORTCUT_CHORDS.clients,
  },
  {
    id: "audit",
    label: "Audit",
    icon: FileCheck2,
    shortcut: SHORTCUT_CHORDS.audit,
  },
];

export interface NavRailProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  approvalsCount?: number;
  cubeSlot?: ReactNode;
}

export function NavRail({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  approvalsCount = 0,
  cubeSlot,
}: NavRailProps) {
  return (
    <motion.aside
      aria-label="Primary navigation"
      initial={false}
      animate={{ width: collapsed ? 64 : 220 }}
      transition={snappySpring}
      className="flex h-full shrink-0 flex-col overflow-hidden border-r border-[var(--niti-hairline)] bg-[var(--niti-surface)] select-none"
    >
      <div
        data-slot="cube-slot"
        className={cn(
          "border-b border-[var(--niti-hairline)] transition-[padding] duration-150",
          collapsed ? "px-2 py-3" : "px-3 py-3",
        )}
      >
        {cubeSlot ? (
          cubeSlot
        ) : (
          <div
            className={cn(
              "flex items-center rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] shadow-[var(--niti-specular-top)]",
              collapsed ? "h-10 justify-center" : "h-12 gap-3 px-3",
            )}
          >
            <span
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--niti-silver-border)] bg-[var(--niti-silver-soft)] text-[11px] font-semibold tracking-[-0.02em] text-[var(--niti-silver)]"
              aria-hidden="true"
            >
              NI
            </span>
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold tracking-[-0.01em] text-[var(--niti-text-primary)]">
                  Local CA Desk
                </p>
                <p className="font-mono-tabular truncate text-[10px] tracking-[0.04em] uppercase text-[var(--niti-text-tertiary)]">
                  Sovereign Node
                </p>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-2 py-3">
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
              title={
                collapsed ? `${item.label} (${item.shortcut})` : undefined
              }
              className={cn(
                "relative flex h-9 cursor-pointer items-center rounded-[var(--radius-md)] text-sm font-medium transition-colors duration-150",
                "focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none active:scale-[0.98]",
                collapsed ? "justify-center px-0" : "justify-between px-2.5",
                isActive
                  ? "text-[var(--niti-text-primary)]"
                  : "text-[var(--niti-text-secondary)] hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)]",
              )}
            >
              {isActive ? (
                <motion.span
                  layoutId="active-nav-pill"
                  transition={snappySpring}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)] shadow-[var(--niti-specular-top)]"
                >
                  <span className="absolute top-2 bottom-2 left-0 w-[2px] rounded-full bg-[var(--niti-accent)]" />
                </motion.span>
              ) : null}

              <span
                className={cn(
                  "relative z-[1] flex items-center gap-2.5",
                  collapsed && "justify-center",
                )}
              >
                <Icon
                  size={16}
                  strokeWidth={1.5}
                  aria-hidden="true"
                  className={cn(
                    "shrink-0 transition-colors duration-150",
                    isActive
                      ? "text-[var(--niti-accent)]"
                      : "text-[var(--niti-text-secondary)]",
                  )}
                />
                {!collapsed ? (
                  <span className="truncate">{item.label}</span>
                ) : null}
              </span>

              {!collapsed ? (
                <span className="relative z-[1] flex items-center gap-1.5">
                  {showApprovalCount ? (
                    <Badge tone="approval" mono>
                      {approvalsCount}
                    </Badge>
                  ) : (
                    <Kbd size="sm" className="opacity-70">
                      {item.shortcut}
                    </Kbd>
                  )}
                </span>
              ) : showApprovalCount ? (
                <span
                  aria-hidden="true"
                  className="font-mono-tabular absolute top-1 right-1 z-[1] inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--niti-approval)] px-1 text-[9px] font-semibold text-[var(--niti-accent-ink)]"
                >
                  {approvalsCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[var(--niti-hairline)] p-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? "Expand navigation rail" : "Collapse navigation rail"}
          aria-expanded={!collapsed}
          className={cn(
            "flex h-8 w-full cursor-pointer items-center rounded-[var(--radius-sm)] text-xs font-medium text-[var(--niti-text-secondary)] transition-colors duration-150",
            "hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none",
            collapsed ? "justify-center px-0" : "gap-2 px-2.5",
          )}
        >
          {collapsed ? (
            <PanelLeftOpen size={15} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <>
              <PanelLeftClose size={15} strokeWidth={1.5} aria-hidden="true" />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </motion.aside>
  );
}
