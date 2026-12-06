import { Cpu, Download, HardDrive, Loader2, ShieldAlert } from "lucide-react";
import type { Recommendation } from "../../lib/api";
import { Badge, Button, SpotlightCard } from "../../shared/ui";

function clampPct(value: number, max: number): number {
  if (max <= 0 || !Number.isFinite(value)) return 0;
  return Math.max(8, Math.min(100, Math.round((value / max) * 100)));
}

export function Onboarding({
  data,
  onInstall,
  installing = false,
}: {
  data: Recommendation | null;
  onInstall: () => void;
  installing?: boolean;
}) {
  if (!data) {
    return (
      <SpotlightCard registrationTicks className="px-4 py-5">
        <div className="flex items-center gap-2.5 text-xs text-[var(--niti-text-secondary)]">
          <Loader2
            size={14}
            strokeWidth={1.5}
            aria-hidden="true"
            className="animate-spin text-[var(--niti-highlight-cobalt)]"
          />
          <span>Scanning hardware...</span>
        </div>
      </SpotlightCard>
    );
  }

  const { hardware, recommendation } = data;
  const vramGb = hardware.vram_gb ?? 0;
  const ramGb = hardware.total_ram_gb ?? 0;
  const vramPct = clampPct(vramGb, 12);
  const ramPct = clampPct(ramGb, 32);

  return (
    <SpotlightCard registrationTicks className="flex flex-col gap-4 p-4">
      <section aria-label="Hardware scan" className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
            Hardware scan
          </p>
          <Badge tone="neutral" mono>
            {recommendation.label}
          </Badge>
        </div>

        <p className="font-mono-tabular text-xs font-medium text-[var(--niti-text-primary)]">
          {hardware.gpu_model ?? "CPU only"} ·{" "}
          {hardware.vram_gb ? `${hardware.vram_gb} GB VRAM · ` : ""}
          {hardware.total_ram_gb
            ? `${hardware.total_ram_gb} GB RAM`
            : "RAM unavailable"}
        </p>

        {/* Telemetry Bars */}
        <div className="grid grid-cols-1 gap-2.5 rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3">
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[var(--niti-text-secondary)]">
                <Cpu size={12} strokeWidth={1.5} aria-hidden="true" />
                <span>GPU VRAM Allocation</span>
              </span>
              <span className="font-mono-tabular text-[var(--niti-text-primary)]">
                {vramGb > 0 ? `${vramGb} GB` : "Integrated / CPU"}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--niti-surface-hover)]">
              <div
                className="h-full rounded-full bg-[var(--niti-highlight-cobalt)] transition-all duration-300"
                style={{ width: `${vramGb > 0 ? vramPct : 12}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-[var(--niti-text-secondary)]">
                <HardDrive size={12} strokeWidth={1.5} aria-hidden="true" />
                <span>System Memory</span>
              </span>
              <span className="font-mono-tabular text-[var(--niti-text-primary)]">
                {ramGb > 0 ? `${ramGb} GB` : "N/A"}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--niti-surface-hover)]">
              <div
                className="h-full rounded-full bg-[var(--niti-highlight-emerald)] transition-all duration-300"
                style={{ width: `${ramGb > 0 ? ramPct : 12}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Recommended local models" className="border-t border-[var(--niti-hairline)] pt-3">
        <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
          Recommended
        </p>

        <div className="mt-2 rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3">
          <p className="font-mono-tabular text-xs font-medium text-[var(--niti-text-primary)]">
            {recommendation.text_model}
            {recommendation.vision_model
              ? ` + ${recommendation.vision_model} (vision)`
              : ""}
          </p>
          <p className="mt-1 text-[11px] text-[var(--niti-text-secondary)]">
            Local Ollama reasoning model paired with ScreenPilot visual UI
            navigation.
          </p>
        </div>

        {recommendation.warning ? (
          <div className="mt-2.5 flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] p-2.5 text-xs text-[var(--niti-approval-text)]">
            <ShieldAlert
              size={14}
              strokeWidth={1.5}
              aria-hidden="true"
              className="mt-0.5 shrink-0"
            />
            <span>{recommendation.warning}</span>
          </div>
        ) : null}

        <Button
          variant="primary"
          size="sm"
          loading={installing}
          disabled={installing}
          onClick={onInstall}
          leftIcon={
            installing ? undefined : (
              <Download size={13} strokeWidth={1.5} aria-hidden="true" />
            )
          }
          className="mt-3.5 w-full"
        >
          {installing ? "Installing models..." : "Install models"}
        </Button>
      </section>
    </SpotlightCard>
  );
}
