import { CheckCircle2, Cpu, Lock, ShieldAlert } from "lucide-react";
import type { Recommendation, StatusInfo } from "../../lib/api";
import { Badge } from "../../shared/ui";
import { cn } from "../../shared/ui/cn";

export interface StatusBarProps {
  status: StatusInfo | null;
  hardware?: Recommendation["hardware"] | null;
  pendingApprovals?: number;
  onApprovalsClick?: () => void;
}

function formatHardwareTelemetry(
  hardware: Recommendation["hardware"],
): string | null {
  if (hardware.vram_gb !== null && hardware.vram_gb > 0) {
    return `${hardware.gpu_model ?? "GPU"} · ${hardware.vram_gb} GB VRAM`;
  }
  if (hardware.total_ram_gb > 0) {
    return `${hardware.gpu_model ?? "CPU"} · ${hardware.total_ram_gb} GB RAM`;
  }
  return hardware.gpu_model;
}

export function StatusBar({
  status,
  hardware = null,
  pendingApprovals = 0,
  onApprovalsClick,
}: StatusBarProps) {
  if (!status) {
    return (
      <footer className="font-mono-tabular flex h-7 shrink-0 items-center justify-between gap-4 border-t border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 text-[11px] text-[var(--niti-text-secondary)]">
        <div className="flex items-center gap-2.5">
          <Badge tone="neutral" dot mono className="h-5 py-0 text-[10px]">
            Connecting to Niti...
          </Badge>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--niti-text-tertiary)]">
          <Lock size={10} strokeWidth={1.5} aria-hidden="true" />
          <span>Local Offline Mode</span>
        </span>
      </footer>
    );
  }

  const hardwareLabel = hardware ? formatHardwareTelemetry(hardware) : null;
  const offlineLabel =
    status.outbox_pending > 0
      ? `Offline · ${status.outbox_pending} in outbox`
      : "Offline";

  return (
    <footer className="font-mono-tabular flex h-7 shrink-0 items-center justify-between gap-4 overflow-x-auto border-t border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 text-[11px] text-[var(--niti-text-secondary)]">
      <div className="flex shrink-0 items-center gap-2.5">
        {status.online ? (
          <Badge tone="verified" dot mono className="h-5 py-0 text-[10px]">
            Online
          </Badge>
        ) : (
          <Badge tone="approval" dot mono className="h-5 py-0 text-[10px]">
            {offlineLabel}
          </Badge>
        )}

        <span
          aria-label="Local Offline Mode"
          className="hidden items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] px-1.5 py-0.5 text-[10px] text-[var(--niti-text-secondary)] sm:inline-flex"
        >
          <Lock size={10} strokeWidth={1.5} aria-hidden="true" />
          <span>Local Offline Mode</span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <span className="inline-flex items-center gap-1.5 text-[var(--niti-text-secondary)]">
          <Cpu size={11} strokeWidth={1.5} aria-hidden="true" />
          <span>Model: {status.model}</span>
        </span>

        {hardwareLabel ? (
          <span className="hidden border-l border-[var(--niti-hairline)] pl-3 text-[var(--niti-text-tertiary)] md:inline">
            {hardwareLabel}
          </span>
        ) : null}

        <button
          type="button"
          onClick={onApprovalsClick}
          disabled={!onApprovalsClick}
          className={cn(
            "inline-flex h-5 items-center gap-1.5 rounded-[var(--radius-xs)] border px-2 text-[10px] font-medium transition-colors duration-150",
            "focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none",
            onApprovalsClick
              ? "cursor-pointer hover:border-[var(--niti-hairline-strong)]"
              : "cursor-default",
            pendingApprovals > 0
              ? "border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] text-[var(--niti-approval-text)]"
              : "border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] text-[var(--niti-text-secondary)]",
          )}
        >
          {pendingApprovals > 0 ? (
            <ShieldAlert size={11} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <CheckCircle2 size={11} strokeWidth={1.5} aria-hidden="true" />
          )}
          <span>Pending Approvals: {pendingApprovals}</span>
        </button>
      </div>
    </footer>
  );
}
