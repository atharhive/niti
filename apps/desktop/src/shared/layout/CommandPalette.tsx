import {
  CornerDownLeft,
  Cpu,
  FileSpreadsheet,
  Monitor,
  Search,
  Sparkles,
  SunMoon,
  Terminal,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { snappySpring, smoothEase } from "../motion";
import { Kbd } from "../ui";
import { cn } from "../ui/cn";
import { NAV_ITEMS, type NavSectionId } from "./navRegistry";

export interface SlashSkillCommand {
  command: string;
  description: string;
  instruction: string;
}

export const SLASH_COMMANDS: readonly SlashSkillCommand[] = [
  {
    command: "/itr-prep",
    description: "Assemble complete FY 2025-26 ITR computation workbook",
    instruction:
      "Prepare the complete FY 2025-26 ITR computation workbook for client_01",
  },
  {
    command: "/reconcile-ais",
    description: "Cross-check Form 16 Part B against AIS & savings interest",
    instruction:
      "Reconcile Form 16, AIS/TIS, and bank interest statements for client_01",
  },
  {
    command: "/tally-entry",
    description: "Verify and prepare Tally ERP ledger journal entries",
    instruction:
      "Prepare a verified Tally ERP ledger journal entry for client_01",
  },
  {
    command: "/client-followup",
    description: "Draft approval-gated Maildir follow-up for variances",
    instruction:
      "Draft an approval-gated follow-up email for open discrepancies on client_01",
  },
  {
    command: "/tracker-update",
    description: "Refresh local SQLite client filing tracker status",
    instruction:
      "Update client filing tracker status across tracked client folders",
  },
] as const;

const JUMP_LABELS: Record<NavSectionId, string> = {
  feed: "Go to Feed",
  approvals: "Go to Approvals",
  clients: "Go to Clients",
  audit: "Go to Audit",
};

interface PaletteEntry {
  key: string;
  section: "custom" | "slash" | "navigate" | "actions";
  label: string;
  subtitle?: string;
  shortcut?: string;
  icon: LucideIcon;
  disabled: boolean;
  run: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onSubmitInstruction: (instruction: string) => void;
  onNavigate: (section: NavSectionId) => void;
  onRunSample: () => void;
  onOpenTally: () => void;
  onOpenRuntime: () => void;
  onToggleTheme: () => void;
  busy?: boolean;
}

export function CommandPalette({
  open,
  onClose,
  onSubmitInstruction,
  onNavigate,
  onRunSample,
  onOpenTally,
  onOpenRuntime,
  onToggleTheme,
  busy = false,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setActiveIndex(0);
      return;
    }

    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    function handleGlobalKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    }

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, [open, onClose]);

  const trimmed = query.trim();
  const normalized = trimmed.toLowerCase();
  const isSlashQuery = trimmed.startsWith("/");

  const entries = useMemo<PaletteEntry[]>(() => {
    const list: PaletteEntry[] = [];

    if (trimmed.length > 0 && !isSlashQuery) {
      list.push({
        key: "custom-instruction",
        section: "custom",
        label: `Run instruction: "${trimmed}"`,
        icon: CornerDownLeft,
        disabled: busy,
        run: () => onSubmitInstruction(trimmed),
      });
    }

    for (const skill of SLASH_COMMANDS) {
      const matches =
        normalized.length === 0 ||
        skill.command.toLowerCase().includes(normalized) ||
        skill.description.toLowerCase().includes(normalized);
      if (matches) {
        list.push({
          key: `slash-${skill.command}`,
          section: "slash",
          label: skill.command,
          subtitle: skill.description,
          icon: Terminal,
          disabled: busy,
          run: () => onSubmitInstruction(skill.instruction),
        });
      }
    }

    for (const nav of NAV_ITEMS) {
      const jumpLabel = JUMP_LABELS[nav.id];
      const matches =
        normalized.length === 0 ||
        jumpLabel.toLowerCase().includes(normalized) ||
        nav.label.toLowerCase().includes(normalized);
      if (matches) {
        list.push({
          key: `nav-${nav.id}`,
          section: "navigate",
          label: jumpLabel,
          shortcut: nav.shortcut,
          icon: nav.icon,
          disabled: false,
          run: () => onNavigate(nav.id),
        });
      }
    }

    const demoActions: Array<{
      id: string;
      label: string;
      subtitle: string;
      icon: LucideIcon;
      disabled: boolean;
      run: () => void;
    }> = [
      {
        id: "sample",
        label: "Run Sharma sample",
        subtitle: "Execute local offline ITR-1 fixture",
        icon: FileSpreadsheet,
        disabled: busy,
        run: onRunSample,
      },
      {
        id: "tally",
        label: "Open Ledger Creation in Tally",
        subtitle: "Navigate to Ledger Creation screen via ScreenPilot",
        icon: Monitor,
        disabled: busy,
        run: onOpenTally,
      },
      {
        id: "runtime",
        label: "Local Runtime & Models",
        subtitle: "Inspect GPU/VRAM tier and Ollama stack",
        icon: Cpu,
        disabled: false,
        run: onOpenRuntime,
      },
      {
        id: "theme",
        label: "Toggle Obsidian / Warm Stone Theme",
        subtitle: "Switch between Obsidian dark and Warm Stone surfaces",
        icon: SunMoon,
        disabled: false,
        run: onToggleTheme,
      },
    ];

    for (const action of demoActions) {
      const matches =
        normalized.length === 0 ||
        action.label.toLowerCase().includes(normalized) ||
        action.subtitle.toLowerCase().includes(normalized);
      if (matches) {
        list.push({
          key: `action-${action.id}`,
          section: "actions",
          label: action.label,
          subtitle: action.subtitle,
          icon: action.icon,
          disabled: action.disabled,
          run: action.run,
        });
      }
    }

    if (trimmed.length > 0 && isSlashQuery && list.length === 0) {
      list.push({
        key: "custom-slash-fallback",
        section: "custom",
        label: `Run instruction: "${trimmed}"`,
        icon: Sparkles,
        disabled: busy,
        run: () => onSubmitInstruction(trimmed),
      });
    }

    return list;
  }, [
    busy,
    isSlashQuery,
    normalized,
    onNavigate,
    onOpenRuntime,
    onOpenTally,
    onRunSample,
    onSubmitInstruction,
    onToggleTheme,
    trimmed,
  ]);

  const safeIndex =
    entries.length === 0 ? -1 : Math.min(activeIndex, entries.length - 1);

  useEffect(() => {
    setActiveIndex(0);
  }, [normalized]);

  useEffect(() => {
    if (safeIndex < 0) return;
    const target = itemRefs.current[safeIndex];
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest" });
    }
  }, [safeIndex]);

  function executeEntry(entry: PaletteEntry | undefined) {
    if (!entry || entry.disabled) return;
    entry.run();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (entries.length > 0 && safeIndex >= 0) {
      executeEntry(entries[safeIndex]);
      return;
    }
    if (!trimmed || busy) return;
    onSubmitInstruction(trimmed);
    onClose();
  }

  function handleDialogKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (entries.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % entries.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + entries.length) % entries.length);
    }
  }

  const groupedSections: Array<{
    section: PaletteEntry["section"];
    heading: string;
    items: Array<{ entry: PaletteEntry; index: number }>;
  }> = [
    { section: "custom", heading: "", items: [] },
    { section: "slash", heading: "Slash Skills", items: [] },
    { section: "navigate", heading: "Navigate", items: [] },
    { section: "actions", heading: "Quick Actions", items: [] },
  ];

  entries.forEach((entry, idx) => {
    const bucket = groupedSections.find((g) => g.section === entry.section);
    if (bucket) {
      bucket.items.push({ entry, index: idx });
    }
  });

  itemRefs.current = [];

  return (
    <AnimatePresence>
      {open ? (
        <div
          className="fixed inset-0 z-[var(--z-modal)] flex items-start justify-center px-4 pt-[12vh]"
          onKeyDown={handleDialogKeyDown}
        >
          <motion.div
            key="niti-palette-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: smoothEase }}
            onClick={onClose}
            className="fixed inset-0 bg-[var(--niti-backdrop)] backdrop-blur-sm"
          />

          <motion.div
            key="niti-palette-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Command Palette"
            initial={{ opacity: 0, scale: 0.98, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -6 }}
            transition={snappySpring}
            className="relative z-[1] w-full max-w-[600px] overflow-hidden rounded-2xl border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)]/92 backdrop-blur-xl shadow-[var(--niti-specular-top),var(--niti-shadow-elevated)]"
          >
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2.5 border-b border-[var(--niti-hairline)] px-4 py-3.5"
            >
              <Search
                size={15}
                strokeWidth={1.5}
                aria-hidden="true"
                className="shrink-0 text-[var(--niti-text-tertiary)]"
              />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type an agent instruction, /slash skill, or jump..."
                aria-activedescendant={
                  safeIndex >= 0 ? `palette-item-${safeIndex}` : undefined
                }
                className="w-full bg-transparent text-sm text-[var(--niti-text-primary)] placeholder:text-[var(--niti-text-tertiary)] focus:outline-none"
              />
              <Kbd>ESC</Kbd>
            </form>

            <div
              role="listbox"
              aria-label="Command results"
              className="niti-scrollbar max-h-[370px] overflow-y-auto p-2"
            >
              {groupedSections.map((group) => {
                if (group.items.length === 0) return null;
                return (
                  <div key={group.section} className="mb-2 last:mb-0">
                    {group.heading ? (
                      <p className="font-mono-tabular px-2.5 py-1 text-[10px] font-medium tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                        {group.heading}
                      </p>
                    ) : null}

                    {group.items.map(({ entry, index }) => {
                      const Icon = entry.icon;
                      const isActive = index === safeIndex;

                      return (
                        <button
                          key={entry.key}
                          id={`palette-item-${index}`}
                          ref={(el) => {
                            itemRefs.current[index] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          disabled={entry.disabled}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => executeEntry(entry)}
                          className={cn(
                            "flex w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-md)] px-2.5 py-2 text-left text-xs transition-colors duration-100 disabled:pointer-events-none disabled:opacity-50",
                            isActive
                              ? "border border-[var(--niti-accent-border)] bg-[var(--niti-accent-soft)] text-[var(--niti-text-primary)]"
                              : "border border-transparent text-[var(--niti-text-primary)] hover:bg-[var(--niti-surface-hover)]",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              size={14}
                              strokeWidth={1.5}
                              aria-hidden="true"
                              className={cn(
                                "shrink-0",
                                isActive
                                  ? "text-[var(--niti-accent)]"
                                  : "text-[var(--niti-text-secondary)]",
                              )}
                            />
                            <span className="min-w-0">
                              <span
                                className={cn(
                                  "block truncate font-medium",
                                  entry.section === "slash" &&
                                    "font-mono-tabular",
                                )}
                              >
                                {entry.label}
                              </span>
                              {entry.subtitle ? (
                                <span className="block truncate text-[11px] text-[var(--niti-text-secondary)]">
                                  {entry.subtitle}
                                </span>
                              ) : null}
                            </span>
                          </span>

                          {entry.shortcut ? (
                            <span className="font-mono-tabular shrink-0 text-[11px] text-[var(--niti-text-tertiary)]">
                              {entry.shortcut}
                            </span>
                          ) : isActive ? (
                            <CornerDownLeft
                              size={12}
                              strokeWidth={1.5}
                              aria-hidden="true"
                              className="shrink-0 text-[var(--niti-accent)]"
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <footer className="flex items-center justify-between border-t border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-4 py-2 text-[10px] text-[var(--niti-text-tertiary)]">
              <span className="inline-flex items-center gap-1.5">
                <Kbd>Up/Down</Kbd>
                <span>Select</span>
                <span aria-hidden="true">·</span>
                <Kbd>Enter</Kbd>
                <span>Run</span>
              </span>
              <span className="font-mono-tabular">
                Local Workstation Palette
              </span>
            </footer>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
