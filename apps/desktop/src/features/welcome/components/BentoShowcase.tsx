import { Calculator, Lock, ShieldCheck, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { smoothEase, snappySpring } from "../../../shared/motion";
import { Badge, DecryptedText, Kbd, SpotlightCard } from "../../../shared/ui";
import { cn } from "../../../shared/ui/cn";

interface BentoTabSpec {
  id: "math" | "governance" | "audit";
  tabLabel: string;
  badge: string;
  badgeTone: "verified" | "approval" | "accent";
  headline: string;
  description: string;
  bullets: readonly string[];
  icon: LucideIcon;
}

const BENTO_TABS: readonly BentoTabSpec[] = [
  {
    id: "math",
    tabLabel: "Zero LLM Math",
    badge: "ADR-0004",
    badgeTone: "verified",
    headline: "Deterministic Python Decimal Tax Engine",
    description:
      "The local Ollama model selects tools and reconciles workflow state, while every INR figure, slab threshold, Section 80C/80D cap, and 234B/234C calculation executes deterministically in Python.",
    bullets: [
      "Old vs. New Regime (u/s 115BAC) side-by-side audit",
      "Formula-driven .xlsx computation sheets ready for review",
    ],
    icon: Calculator,
  },
  {
    id: "governance",
    tabLabel: "Partner Governance",
    badge: "HUMAN GATE",
    badgeTone: "approval",
    headline: "Maildir Follow-Ups & Tally ERP Partner Control",
    description:
      "No client email leaves the firm and no Tally ledger entry is committed autonomously. Every external or state-mutating action pauses cleanly in your Approval Queue.",
    bullets: [
      "One-key partner authorization (A Accept / R Decline)",
      "Idempotent local outbox staging before any SMTP dispatch",
    ],
    icon: Lock,
  },
  {
    id: "audit",
    tabLabel: "SHA-256 Chain",
    badge: "ICAI AUDIT",
    badgeTone: "accent",
    headline: "Cryptographic Working-Paper Provenance",
    description:
      "Every parsed Form 16 PDF, AIS savings interest variance, approval decision, and exported artifact links sequentially via SHA-256 hashes in the local append-only audit ledger (audit.jsonl).",
    bullets: [
      "Instant tamper-verification across all session tool calls",
      "Zero third-party cloud egress or external model telemetry",
    ],
    icon: ShieldCheck,
  },
] as const;

export function BentoShowcase() {
  const [activeId, setActiveId] = useState<BentoTabSpec["id"]>("math");
  const prefersReducedMotion = useReducedMotion();

  const current =
    BENTO_TABS.find((tab) => tab.id === activeId) ?? BENTO_TABS[0];
  const Icon = current.icon;

  return (
    <div id="welcome-governance" className="scroll-mt-20">
      {/* Discrete LayoutId Pill Tabs */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Core workstation pillars"
          className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] p-1 shadow-[var(--niti-specular-top)]"
        >
          {BENTO_TABS.map((tab) => {
            const active = tab.id === current.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveId(tab.id)}
                className={cn(
                  "relative cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none",
                  active
                    ? "text-[var(--niti-text-primary)]"
                    : "text-[var(--niti-text-secondary)] hover:text-[var(--niti-text-primary)]",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="bento-tab-pill"
                    transition={snappySpring}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-full border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)] shadow-[var(--niti-specular-top)]"
                  />
                ) : null}
                <span className="relative z-[1]">{tab.tabLabel}</span>
              </button>
            );
          })}
        </div>

        <span className="font-mono-tabular text-[11px] text-[var(--niti-text-tertiary)]">
          Obsidian Dark · Warm Archival Paper
        </span>
      </div>

      {/* Unified Symmetrical Tab Stage */}
      <SpotlightCard registrationTicks className="overflow-hidden p-6 sm:p-7">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: 6 }
            }
            animate={{ opacity: 1, y: 0 }}
            exit={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }
            }
            transition={{ duration: 0.2, ease: smoothEase }}
            className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1.15fr_0.85fr]"
          >
            <div>
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-canvas)] text-[var(--accent-viridian)]">
                  <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <Badge tone={current.badgeTone} mono>
                  {current.badge}
                </Badge>
              </div>

              <h3 className="font-display-swiss mt-4 text-xl font-semibold text-[var(--niti-text-primary)] sm:text-2xl">
                {current.headline}
              </h3>

              <p className="mt-2.5 text-xs leading-relaxed text-[var(--niti-text-secondary)] sm:text-[13px]">
                {current.description}
              </p>

              <ul className="mt-4 flex flex-col gap-1.5 border-t border-[var(--niti-hairline)] pt-3.5 text-xs text-[var(--niti-text-secondary)]">
                {current.bullets.map((line) => (
                  <li key={line} className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-1 w-1 rounded-full bg-[var(--accent-brass)]"
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-canvas)] p-4 sm:p-5">
              {current.id === "math" ? (
                <div className="font-mono-tabular flex flex-col gap-3 text-xs">
                  <div className="flex items-center justify-between border-b border-[var(--niti-hairline)] pb-2">
                    <span className="text-[var(--niti-text-tertiary)]">
                      COMPUTATION TRACE
                    </span>
                    <span className="text-[var(--accent-viridian)]">
                      FY 2025-26
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--niti-text-secondary)]">
                      AIS Interest Delta
                    </span>
                    <span className="text-[var(--niti-text-primary)]">
                      ₹14,200
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--niti-text-secondary)]">
                      Chapter VI-A Check
                    </span>
                    <span className="text-[var(--niti-text-primary)]">
                      ₹1,50,000
                    </span>
                  </div>
                  <div className="mt-1 rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 py-2 text-[11px] text-[var(--accent-viridian)]">
                    <DecryptedText text="₹14,200 · Old vs. New Regime · FY 2025-26" />
                  </div>
                </div>
              ) : current.id === "governance" ? (
                <div className="font-mono-tabular flex flex-col gap-3 text-xs">
                  <div className="flex items-center justify-between border-b border-[var(--niti-hairline)] pb-2">
                    <span className="text-[var(--niti-text-tertiary)]">
                      APPROVAL QUEUE GATE
                    </span>
                    <span className="text-[var(--accent-brass)]">PAUSED</span>
                  </div>
                  <p className="font-sans text-xs text-[var(--niti-text-secondary)]">
                    Pending sign-off: Client follow-up draft for AIS savings
                    interest gap.
                  </p>
                  <div className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 py-2 text-[11px] text-[var(--niti-text-secondary)]">
                    <Kbd>A</Kbd>
                    <span>Accept gate</span>
                    <span aria-hidden="true" className="mx-1 opacity-40">
                      ·
                    </span>
                    <Kbd>R</Kbd>
                    <span>Decline</span>
                  </div>
                </div>
              ) : (
                <div className="font-mono-tabular flex flex-col gap-3 text-xs">
                  <div className="flex items-center justify-between border-b border-[var(--niti-hairline)] pb-2">
                    <span className="text-[var(--niti-text-tertiary)]">
                      CRYPTOGRAPHIC SEAL
                    </span>
                    <span className="text-[var(--accent-viridian)]">
                      CHAIN VERIFIED
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--niti-text-secondary)]">
                      Linked Blocks
                    </span>
                    <span className="text-[var(--niti-text-primary)]">
                      #001 to #008
                    </span>
                  </div>
                  <div className="rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 py-2 text-[11px] text-[var(--niti-text-secondary)]">
                    <span className="text-[var(--niti-text-tertiary)]">
                      head:{" "}
                    </span>
                    <DecryptedText
                      text="9f8a4c21...d84e01b7"
                      className="text-[var(--niti-text-primary)]"
                    />
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </SpotlightCard>
    </div>
  );
}
