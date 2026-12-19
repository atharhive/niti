import type { Recommendation, StatusInfo } from "../../lib/api";
import { cn } from "../../shared/ui/cn";

export interface StatusBarProps {
  status: StatusInfo | null;
  hardware?: Recommendation["hardware"] | null;
  pendingApprovals?: number;
  onApprovalsClick?: () => void;
  onRuntimeClick?: () => void;
}

function formatHardwareTelemetry(
  hardware: Recommendation["hardware"],
): string | null {
  if (hardware.vram_gb !== null && hardware.vram_gb > 0) {
    return `${hardware.vram_gb} GB VRAM`;
  }
  if (hardware.total_ram_gb > 0) {
    return `${hardware.total_ram_gb} GB RAM`;
  }
  return null;
}

export function StatusBar({
  status,
  hardware = null,
  pendingApprovals = 0,
  onApprovalsClick,
  onRuntimeClick,
}: StatusBarProps) {
  if (!status) {
    return (
      <footer className="font-mono-tabular relative z-[var(--z-sticky)] flex h-[26px] shrink-0 items-center justify-between gap-4 border-t border-[var(--niti-hairline)] bg-[var(--niti-canvas)]/90 px-4 text-[11px] text-[var(--niti-text-secondary)] backdrop-blur-sm">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--niti-text-tertiary)]"
          />
          <span>Connecting to Niti...</span>
        </div>
        <span className="text-[var(--niti-text-tertiary)]">Local Mode</span>
      </footer>
    );
  }

  const hardwareLabel = hardware ? formatHardwareTelemetry(hardware) : null;
  const isAirGapped = status.network_mode === "air_gapped";
  const offlineLabel = isAirGapped
    ? status.outbox_pending > 0
      ? `Air-Gapped · Zero Egress · ${status.outbox_pending} in outbox`
      : "Air-Gapped · Zero Egress"
    : status.outbox_pending > 0
      ? `Offline · ${status.outbox_pending} in outbox`
      : "Offline";
  const modelText = hardwareLabel
    ? `Model: ${status.model} (${hardwareLabel})`
    : `Model: ${status.model}`;

  return (
    <footer className="font-mono-tabular relative z-[var(--z-sticky)] flex h-[26px] shrink-0 items-center justify-between gap-4 overflow-x-auto border-t border-[var(--niti-hairline)] bg-[var(--niti-canvas)]/90 px-4 text-[11px] text-[var(--niti-text-secondary)] backdrop-blur-sm">
      <div className="flex shrink-0 items-center gap-2">
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            status.online
              ? "bg-[var(--niti-verified)]"
              : isAirGapped
                ? "bg-[var(--niti-verified)]"
                : "bg-[var(--niti-approval)]",
          )}
        />
        {status.online ? (
          <span className="text-[var(--niti-text-primary)]">
            {status.network_mode === "outbound_permitted" ? "Outbound Relay Ready" : "Online"}
          </span>
        ) : (
          <span
            className={
              isAirGapped
                ? "text-[var(--niti-verified-text)]"
                : "text-[var(--niti-approval-text)]"
            }
          >
            {offlineLabel}
          </span>
        )}
        <span aria-hidden="true" className="text-[var(--niti-text-tertiary)]">
          ·
        </span>
        <span className="hidden text-[var(--niti-text-tertiary)] sm:inline">
          Local Mode
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {onRuntimeClick ? (
          <button
            type="button"
            onClick={onRuntimeClick}
            className="cursor-pointer text-[var(--niti-text-secondary)] transition-colors duration-150 hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none"
          >
            {modelText}
          </button>
        ) : (
          <span className="text-[var(--niti-text-secondary)]">{modelText}</span>
        )}

        <span aria-hidden="true" className="text-[var(--niti-text-tertiary)]">
          ·
        </span>

        <button
          type="button"
          onClick={onApprovalsClick}
          disabled={!onApprovalsClick}
          className={cn(
            "inline-flex items-center gap-1.5 transition-colors duration-150",
            "focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none",
            onApprovalsClick
              ? "cursor-pointer hover:text-[var(--niti-text-primary)]"
              : "cursor-default",
            pendingApprovals > 0
              ? "text-[var(--niti-approval-text)]"
              : "text-[var(--niti-text-secondary)]",
          )}
        >
          <span>Pending Approvals: {pendingApprovals}</span>
        </button>
      </div>
    </footer>
  );
}
