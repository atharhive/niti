import { ArrowUpRight, FileSpreadsheet, Lock, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { formatInr } from "../../../lib/format";
import {
  Badge,
  Button,
  Kbd,
  MorphingDialog,
  MorphingDialogContent,
  MorphingDialogTrigger,
} from "../../../shared/ui";
import { cn } from "../../../shared/ui/cn";

export interface SharmaAuditDialogProps {
  onRunSample?: () => void;
  onEnterWorkspace?: () => void;
  triggerVariant?: "card" | "inline" | "strip";
  compact?: boolean;
  className?: string;
}

export function SharmaAuditDialog({
  onRunSample,
  onEnterWorkspace,
  triggerVariant = "card",
  compact = false,
  className,
}: SharmaAuditDialogProps) {
  const [open, setOpen] = useState(false);

  return (
    <MorphingDialog open={open} onOpenChange={setOpen}>
      {triggerVariant === "inline" ? (
        <MorphingDialogTrigger
          ariaLabel="Inspect Sharma ITR-1 AIS variance breakdown"
          className={cn(
            "inline-flex h-[34px] items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--niti-btn-secondary-border)] bg-[var(--niti-btn-secondary-bg)] px-3.5 text-[13px] font-medium text-[var(--niti-text-primary)] shadow-[var(--niti-specular-top)] transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-[var(--niti-btn-secondary-hover)]",
            className,
          )}
        >
          <span>Inspect breakdown</span>
          <ArrowUpRight
            size={13}
            strokeWidth={1.6}
            aria-hidden="true"
            className="text-[var(--niti-text-secondary)]"
          />
        </MorphingDialogTrigger>
      ) : triggerVariant === "strip" ? (
        <MorphingDialogTrigger
          ariaLabel="Inspect Sharma ITR-1 AIS variance breakdown"
          className={cn(
            "group flex w-full items-center justify-between gap-4 border-t border-[var(--niti-hairline)] pt-3 text-left transition-colors duration-150 ease-out",
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2 text-xs text-[var(--niti-text-secondary)]">
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-brass)]"
            />
            <span className="truncate">
              <strong className="font-semibold text-[var(--niti-text-primary)]">
                +₹{formatInr(14200)} AIS variance
              </strong>{" "}
              flagged · Sharma ITR-1
            </span>
          </span>

          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--niti-text-secondary)] transition-colors duration-150 group-hover:text-[var(--accent-brass)]">
            <span>Inspect</span>
            <ArrowUpRight
              size={13}
              strokeWidth={1.6}
              aria-hidden="true"
              className="transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </span>
        </MorphingDialogTrigger>
      ) : (
        <MorphingDialogTrigger
          ariaLabel="Inspect Sharma ITR-1 AIS variance breakdown"
          className={cn(
            "group w-full rounded-[var(--radius-lg)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] shadow-[var(--niti-specular-top)] transition-[transform,background-color,border-color] duration-150 ease-out hover:-translate-y-px hover:border-[var(--niti-silver-border)] hover:bg-[var(--niti-surface-elevated)]",
            compact ? "px-3.5 py-2.5" : "px-4 py-3",
            className,
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]">
                <FileSpreadsheet
                  size={14}
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-[var(--niti-text-primary)]">
                  Sharma ITR-1 sample computation
                </p>
                <p className="truncate text-[11px] text-[var(--niti-text-secondary)]">
                  +₹{formatInr(14200)} AIS interest variance flagged
                </p>
              </div>
            </div>

            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--niti-text-secondary)] transition-colors group-hover:text-[var(--niti-text-primary)]">
              <span>Inspect</span>
              <ArrowUpRight size={13} strokeWidth={1.6} aria-hidden="true" />
            </span>
          </div>
        </MorphingDialogTrigger>
      )}

      <MorphingDialogContent
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="verified" dot mono>
              SHA-256 SEALED
            </Badge>
            <span className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
              FY 2025-26 · AY 2026-27 · client_01
            </span>
          </div>
        }
        title="Rajesh Sharma · Pre-Filing Variance & .xlsx Audit"
        description="Deterministic cross-check across Employer Form 16 Part B, ITD Annual Information Statement (AIS), and HDFC savings passbook credits computed in Python Decimal."
        footer={
          <>
            <div className="font-mono-tabular flex items-center gap-2 text-[11px] text-[var(--niti-text-tertiary)]">
              <Kbd>Esc</Kbd>
              <span>Close breakdown</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[var(--accent-viridian)]">
                <Lock size={11} strokeWidth={1.6} aria-hidden="true" />
                Zero Cloud Egress
              </span>
            </div>

            <div className="flex items-center gap-2">
              {onRunSample ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    onRunSample();
                  }}
                  leftIcon={
                    <FileSpreadsheet
                      size={13}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  }
                >
                  Run live Sharma sample
                </Button>
              ) : onEnterWorkspace ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setOpen(false);
                    onEnterWorkspace();
                  }}
                >
                  Open Workspace
                </Button>
              ) : null}
            </div>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {/* 3-Metric Summary Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3.5">
              <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                Form 16 Gross Salary
              </p>
              <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-[var(--niti-text-primary)]">
                ₹{formatInr(1240000)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--niti-text-secondary)]">
                Part B TDS credits verified
              </p>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] p-3.5">
              <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--accent-brass)]">
                AIS Interest Variance
              </p>
              <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-[var(--niti-approval-text)]">
                +₹{formatInr(14200)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--niti-text-secondary)]">
                u/s 80TTA ₹{formatInr(10000)} cap applied
              </p>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--accent-viridian-border)] bg-[var(--accent-viridian-soft)] p-3.5">
              <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--accent-viridian)]">
                Regime Tax Savings
              </p>
              <p className="font-mono-tabular mt-1.5 text-xl font-semibold text-[var(--niti-verified-text)]">
                ₹{formatInr(18400)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--niti-text-secondary)]">
                Old vs. New (u/s 115BAC) trace
              </p>
            </div>
          </div>

          {/* 2-Column Audit Breakdown */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-canvas)] p-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--niti-hairline)] pb-2.5">
                <span className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--accent-brass)]">
                  AIS vs. Form 16 Delta
                </span>
                <Badge tone="approval" mono>
                  HITL HELD
                </Badge>
              </div>

              <dl className="font-mono-tabular mt-3 flex flex-col gap-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--niti-text-secondary)]">
                    Employer Form 16 Other Income
                  </dt>
                  <dd className="text-[var(--niti-text-primary)]">
                    ₹{formatInr(0)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--niti-text-secondary)]">
                    ITD AIS / HDFC Passbook Interest
                  </dt>
                  <dd className="text-[var(--niti-text-primary)]">
                    ₹{formatInr(14200)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--niti-text-secondary)]">
                    Section 80TTA Exemption
                  </dt>
                  <dd className="text-[var(--accent-viridian)]">
                    -₹{formatInr(10000)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-[var(--niti-hairline)] pt-2 font-semibold">
                  <dt className="text-[var(--niti-text-primary)]">
                    Net Taxable Variance
                  </dt>
                  <dd className="text-[var(--accent-brass)]">
                    +₹{formatInr(4200)}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 py-2 text-[11px] leading-relaxed text-[var(--niti-text-secondary)]">
                Clarification draft queued to{" "}
                <span className="font-mono-tabular text-[var(--niti-text-primary)]">
                  sharma.family@example.local
                </span>{" "}
                awaiting partner approval before SMTP dispatch.
              </p>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-canvas)] p-4">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--niti-hairline)] pb-2.5">
                <span className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--accent-viridian)]">
                  client_01_computation.xlsx
                </span>
                <Badge tone="verified" mono>
                  PYTHON DECIMAL
                </Badge>
              </div>

              <dl className="font-mono-tabular mt-3 flex flex-col gap-2 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--niti-text-secondary)]">
                    Sec 80C Claimed (ELSS + PPF)
                  </dt>
                  <dd className="text-[var(--niti-text-primary)]">
                    ₹{formatInr(150000)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--niti-text-secondary)]">
                    Sec 80D Health Premium
                  </dt>
                  <dd className="text-[var(--niti-text-primary)]">
                    ₹{formatInr(25000)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--niti-text-secondary)]">
                    Old Regime Net Taxable
                  </dt>
                  <dd className="text-[var(--niti-text-primary)]">
                    ₹{formatInr(1045000)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-[var(--niti-hairline)] pt-2 font-semibold">
                  <dt className="text-[var(--niti-text-primary)]">
                    New Regime (u/s 115BAC)
                  </dt>
                  <dd className="text-[var(--accent-viridian)]">
                    ₹{formatInr(1165000)}
                  </dd>
                </div>
              </dl>

              <div className="font-mono-tabular mt-3 flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 py-2 text-[11px] text-[var(--niti-text-secondary)]">
                <span className="inline-flex items-center gap-1.5 text-[var(--accent-viridian)]">
                  <ShieldCheck size={13} strokeWidth={1.6} aria-hidden="true" />
                  Audit head
                </span>
                <span className="text-[var(--niti-text-primary)]">
                  9f8a4c21...d84e01b7
                </span>
              </div>
            </div>
          </div>
        </div>
      </MorphingDialogContent>
    </MorphingDialog>
  );
}
