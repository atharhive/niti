import { Calculator, FileWarning, MailCheck, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { smoothEase, snappySpring } from "../motion";
import { Badge } from "./Badge";
import { DecryptedText } from "./DecryptedText";
import { Kbd } from "./Kbd";
import { SpotlightCard } from "./SpotlightCard";
import { cn } from "./cn";

export interface AccordionOSItem {
  id: string;
  index: string;
  title: string;
  tag: string;
  summary: string;
}

export const DEFAULT_CA_ACCORDION_ITEMS: readonly AccordionOSItem[] = [
  {
    id: "deductions",
    index: "01",
    title: "80C / 80D / 80TTA",
    tag: "Decimal Regime Math",
    summary:
      "Statutory Chapter VI-A ceiling checks and Old vs. New (u/s 115BAC) slab comparison run inside deterministic Python scripts.",
  },
  {
    id: "triage",
    index: "02",
    title: "AIS vs. Bank Triage",
    tag: "Cross-Document Audit",
    summary:
      "Detects missing savings interest, FD TDS credits, and Form 16 Part B mismatches automatically before portal upload.",
  },
  {
    id: "hitl",
    index: "03",
    title: "Maildir + Partner HITL",
    tag: "Outbound Control Gate",
    summary:
      "Client clarification emails and Tally ERP ledger entries pause in the Partner Desk until explicitly signed off.",
  },
  {
    id: "icai",
    index: "04",
    title: "ICAI Working Paper",
    tag: "SHA-256 Hash Chain",
    summary:
      "Every local extraction, variance delta, and generated Excel sheet appends an immutable SHA-256 record for audit readiness.",
  },
] as const;

export interface AccordionOSProps {
  items?: readonly AccordionOSItem[];
  autoplayMs?: number;
  className?: string;
}

function StageArtifact({ activeId }: { activeId: string }) {
  if (activeId === "deductions") {
    return (
      <div className="flex h-full flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--niti-text-primary)]">
            <Calculator
              size={15}
              strokeWidth={1.5}
              aria-hidden="true"
              className="text-[var(--accent-viridian)]"
            />
            <span>Section 80C / 80D Ceiling Calculator</span>
          </span>
          <Badge tone="verified" mono>
            PYTHON DECIMAL
          </Badge>
        </div>

        <div className="font-mono-tabular grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3">
            <p className="text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
              Old Regime (Ch. VI-A)
            </p>
            <p className="mt-1 text-base font-medium text-[var(--niti-text-primary)]">
              ₹10,45,000
            </p>
            <p className="mt-1 text-[11px] text-[var(--niti-text-secondary)]">
              80C ₹1,50,000 · 80D ₹25,000
            </p>
          </div>
          <div className="rounded-[var(--radius-md)] border border-[var(--accent-viridian-border)] bg-[var(--accent-viridian-soft)] p-3">
            <p className="text-[10px] tracking-[0.06em] uppercase text-[var(--accent-viridian)]">
              New Regime (u/s 115BAC)
            </p>
            <p className="mt-1 text-base font-medium text-[var(--niti-text-primary)]">
              ₹11,65,000
            </p>
            <p className="mt-1 text-[11px] text-[var(--accent-viridian)]">
              80TTA ₹10,000 check · Optimal
            </p>
          </div>
        </div>

        <div className="font-mono-tabular flex items-center justify-between border-t border-[var(--niti-hairline)] pt-3 text-[11px] text-[var(--niti-text-secondary)]">
          <span>Zero LLM arithmetic</span>
          <span className="text-[var(--accent-brass)]">Net delta: ₹18,400 saved</span>
        </div>
      </div>
    );
  }

  if (activeId === "triage") {
    return (
      <div className="flex h-full flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--niti-text-primary)]">
            <FileWarning
              size={15}
              strokeWidth={1.5}
              aria-hidden="true"
              className="text-[var(--accent-brass)]"
            />
            <span>AIS vs. Form 16 Interest Delta</span>
          </span>
          <Badge tone="approval" dot mono>
            1 VARIANCE
          </Badge>
        </div>

        <div className="font-mono-tabular flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] px-3 py-2">
            <span className="text-[var(--niti-text-secondary)]">
              Employer Form 16 Part B
            </span>
            <span className="text-[var(--niti-text-primary)]">₹0</span>
          </div>
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] px-3 py-2">
            <span className="text-[var(--niti-text-secondary)]">
              ITD AIS / Bank Passbook
            </span>
            <span className="text-[var(--niti-text-primary)]">₹14,200</span>
          </div>
          <div className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] px-3 py-2">
            <span className="font-medium text-[var(--niti-approval-text)]">
              Savings Interest Variance Flag
            </span>
            <span className="font-semibold text-[var(--accent-brass)]">
              +₹14,200
            </span>
          </div>
        </div>

        <div className="font-mono-tabular flex items-center justify-between border-t border-[var(--niti-hairline)] pt-3 text-[11px] text-[var(--niti-text-secondary)]">
          <span>Prevents u/s 143(1) notice</span>
          <span className="text-[var(--accent-viridian)]">Ready for Maildir draft</span>
        </div>
      </div>
    );
  }

  if (activeId === "hitl") {
    return (
      <div className="flex h-full flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--niti-text-primary)]">
            <MailCheck
              size={15}
              strokeWidth={1.5}
              aria-hidden="true"
              className="text-[var(--accent-brass)]"
            />
            <span>Partner Sign-Off Outbox Preview</span>
          </span>
          <Badge tone="approval" mono>
            OUTBOX HOLD
          </Badge>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3.5 text-xs">
          <p className="font-mono-tabular text-[11px] text-[var(--niti-text-tertiary)]">
            To: sharma.family@example.local
          </p>
          <p className="mt-1 font-medium text-[var(--niti-text-primary)]">
            Subject: AY 2026-27 Savings Interest Variance (₹14,200)
          </p>
          <p className="mt-2 leading-relaxed text-[var(--niti-text-secondary)]">
            Please confirm your HDFC savings interest certificate so we can
            finalize the ITR-1 computation before portal submission.
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--niti-hairline)] pt-3 text-[11px] text-[var(--niti-text-secondary)]">
          <span className="inline-flex items-center gap-1.5">
            <Kbd>A</Kbd>
            <span>Approve</span>
            <span aria-hidden="true" className="mx-1 opacity-40">
              ·
            </span>
            <Kbd>R</Kbd>
            <span>Reject</span>
          </span>
          <span className="font-mono-tabular text-[var(--accent-viridian)]">
            Idempotent gate
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--niti-text-primary)]">
          <ShieldCheck
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
            className="text-[var(--accent-viridian)]"
          />
          <span>SHA-256 Cryptographic Block Seal</span>
        </span>
        <Badge tone="verified" dot mono>
          CHAIN VERIFIED
        </Badge>
      </div>

      <div className="font-mono-tabular flex flex-col gap-1.5 text-[11px]">
        {[
          { seq: "#001", op: "pdf.extract_form16", hash: "4a18...c90e" },
          { seq: "#002", op: "tax.reconcile", hash: "7b32...e419" },
          { seq: "#003", op: "excel.build_computation", hash: "9f8a...01b7" },
        ].map((block) => (
          <div
            key={block.seq}
            className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] px-3 py-2"
          >
            <span className="flex items-center gap-2 text-[var(--niti-text-primary)]">
              <span className="text-[var(--niti-text-tertiary)]">
                {block.seq}
              </span>
              <span>{block.op}</span>
            </span>
            <span className="text-[var(--accent-viridian)]">{block.hash}</span>
          </div>
        ))}
      </div>

      <div className="font-mono-tabular flex items-center justify-between border-t border-[var(--niti-hairline)] pt-3 text-[11px] text-[var(--niti-text-secondary)]">
        <span>head:</span>
        <DecryptedText
          text="9f8a4c21...d84e01b7"
          className="text-[var(--niti-text-primary)]"
        />
      </div>
    </div>
  );
}

export function AccordionOS({
  items = DEFAULT_CA_ACCORDION_ITEMS,
  autoplayMs = 5200,
  className,
}: AccordionOSProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? "");
  const [pausedByHover, setPausedByHover] = useState(false);
  const [manualLock, setManualLock] = useState(false);

  const isAutoPlaying =
    !prefersReducedMotion && !pausedByHover && !manualLock && autoplayMs > 0;

  useEffect(() => {
    if (!isAutoPlaying || items.length <= 1) return undefined;

    const timer = setInterval(() => {
      setActiveId((curr) => {
        const idx = items.findIndex((item) => item.id === curr);
        const nextIdx = (idx + 1) % items.length;
        return items[nextIdx]?.id ?? curr;
      });
    }, autoplayMs);

    return () => clearInterval(timer);
  }, [autoplayMs, isAutoPlaying, items]);

  return (
    <div
      onMouseEnter={() => setPausedByHover(true)}
      onMouseLeave={() => setPausedByHover(false)}
      className={cn(
        "grid grid-cols-1 items-stretch gap-8 lg:grid-cols-[1fr_1.15fr]",
        className,
      )}
    >
      {/* Left Column: Borderless Hairline Editorial Index */}
      <div
        role="tablist"
        aria-label="CA workflow checkpoints"
        className="flex flex-col divide-y divide-[var(--niti-hairline)] border-y border-[var(--niti-hairline-strong)]"
      >
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <div key={item.id} className="relative">
              {isActive ? (
                <motion.div
                  key={`${item.id}-${isAutoPlaying ? "auto" : "static"}`}
                  aria-hidden="true"
                  initial={{ scaleX: isAutoPlaying ? 0 : 1 }}
                  animate={{ scaleX: 1 }}
                  transition={
                    isAutoPlaying
                      ? { duration: autoplayMs / 1000, ease: "linear" }
                      : { duration: 0.25, ease: smoothEase }
                  }
                  className="pointer-events-none absolute top-0 right-0 left-0 h-[1.5px] origin-left bg-gradient-to-r from-[var(--accent-viridian)] to-[var(--accent-brass)]"
                />
              ) : null}

              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                onMouseEnter={() => setActiveId(item.id)}
                onClick={() => {
                  setManualLock(true);
                  setActiveId(item.id);
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left transition-colors focus-visible:outline-none"
              >
                <div className="flex min-w-0 items-baseline gap-3.5">
                  <span
                    className={cn(
                      "font-mono-tabular text-[11px] font-medium transition-colors",
                      isActive
                        ? "text-[var(--accent-brass)]"
                        : "text-[var(--niti-text-tertiary)]",
                    )}
                  >
                    {item.index}
                  </span>
                  <span
                    className={cn(
                      "font-display-swiss text-base transition-colors sm:text-[17px]",
                      isActive
                        ? "font-semibold text-[var(--niti-text-primary)]"
                        : "font-normal text-[var(--niti-text-secondary)] hover:text-[var(--niti-text-primary)]",
                    )}
                  >
                    {item.title}
                  </span>
                </div>

                <span
                  className={cn(
                    "font-mono-tabular shrink-0 text-[10px] tracking-[0.04em] uppercase transition-colors",
                    isActive
                      ? "text-[var(--accent-viridian)]"
                      : "text-[var(--niti-text-tertiary)]",
                  )}
                >
                  {item.tag}
                </span>
              </button>

              <AnimatePresence initial={false}>
                {isActive ? (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: smoothEase }}
                    className="overflow-hidden"
                  >
                    <p className="pb-4 pl-8 text-xs leading-relaxed text-[var(--niti-text-secondary)]">
                      {item.summary}
                    </p>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          );
        })}
      </div>

      {/* Right Column: Live Morphing CA Stage (Equal Height) */}
      <SpotlightCard
        registrationTicks
        aria-label="Live CA checkpoint preview"
        className="flex h-full min-h-[290px] flex-col justify-between p-5 sm:p-6"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={activeId}
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: 8, filter: "blur(4px)" }
            }
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: -6, filter: "blur(3px)" }
            }
            transition={snappySpring}
            className="h-full"
          >
            <StageArtifact activeId={activeId} />
          </motion.div>
        </AnimatePresence>
      </SpotlightCard>
    </div>
  );
}
