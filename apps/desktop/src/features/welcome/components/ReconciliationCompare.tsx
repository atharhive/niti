import { Badge, CompareSlider } from "../../../shared/ui";

export function ReconciliationCompare() {
  return (
    <CompareSlider
      beforeLabel="Before · Unreconciled Client Files"
      afterLabel="After · Niti Deterministic Reconciliation"
      defaultPosition={50}
      beforeContent={
        <div className="grid w-full grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <div className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                  Form 16 (Employer)
                </p>
                <Badge tone="neutral" mono>
                  Unchecked
                </Badge>
              </div>
              <p className="mt-2.5 text-sm font-medium text-[var(--niti-text-primary)]">
                Gross Salary Declared
              </p>
              <p className="font-mono-tabular mt-1 text-xl font-medium text-[var(--niti-text-primary)]">
                ₹12,40,000
              </p>
            </div>
            <p className="mt-3 text-xs text-[var(--niti-text-secondary)]">
              Other Income reported: ₹0 (Bank passbooks unlinked).
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--accent-brass)]">
                  AIS / Bank PDF Variance
                </p>
                <Badge tone="approval" dot mono>
                  Unreconciled
                </Badge>
              </div>
              <p className="mt-2.5 text-sm font-medium text-[var(--niti-text-primary)]">
                Savings Interest Missed
              </p>
              <p className="font-mono-tabular mt-1 text-xl font-medium text-[var(--niti-approval-text)]">
                ₹14,200 gap
              </p>
            </div>
            <p className="mt-3 text-xs text-[var(--niti-text-secondary)]">
              Risks automated Section 143(1) ITD demand notice.
            </p>
          </div>
        </div>
      }
      afterContent={
        <div className="grid w-full grid-cols-1 gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <div className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--accent-viridian-border)] bg-[var(--accent-viridian-soft)] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--accent-viridian)]">
                  tax.reconcile Output
                </p>
                <Badge tone="verified" dot mono>
                  Gap Flagged
                </Badge>
              </div>
              <p className="mt-2.5 text-sm font-medium text-[var(--niti-text-primary)]">
                Savings Interest Verified
              </p>
              <p className="font-mono-tabular mt-1 text-xl font-medium text-[var(--niti-text-primary)]">
                ₹14,200
              </p>
            </div>
            <p className="mt-3 text-xs text-[var(--niti-text-secondary)]">
              AIS interest added; Maildir follow-up queued for partner sign-off.
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] p-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                  excel.build_computation
                </p>
                <Badge tone="verified" mono>
                  SHA-256 Sealed
                </Badge>
              </div>
              <p className="mt-2.5 text-sm font-medium text-[var(--niti-text-primary)]">
                Old vs. New Regime Computed
              </p>
              <p className="font-mono-tabular mt-1 text-xl font-medium text-[var(--accent-viridian)]">
                client_01_computation.xlsx
              </p>
            </div>
            <p className="mt-3 text-xs text-[var(--niti-text-secondary)]">
              Chapter VI-A ₹1,50,000 compared deterministically in Python.
            </p>
          </div>
        </div>
      }
    />
  );
}
