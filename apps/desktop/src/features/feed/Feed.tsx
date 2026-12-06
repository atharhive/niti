import { motion } from "motion/react";
import type { StepEvent } from "../../lib/api";
import { staggerRow } from "../../shared/motion";
import { Badge } from "../../shared/ui";
import { cn } from "../../shared/ui/cn";

const KIND_LABELS: Record<string, string> = {
  plan: "PLAN",
  step_started: "STEP",
  tool_call: "TOOL",
  tool_result: "RESULT",
  approval_required: "APPROVAL",
  vision_action: "VISION",
  vision_checkpoint: "CHECK",
  error: "ERROR",
  job_done: "DONE",
};

function railNodeTone(kind: string, detail: string | null): string {
  if (kind === "error" || (detail && detail.startsWith("error:"))) {
    return "bg-[var(--niti-alert)]";
  }
  if (kind === "approval_required") {
    return "bg-[var(--niti-approval)]";
  }
  if (kind === "tool_result" || kind === "job_done") {
    return "bg-[var(--niti-verified)]";
  }
  if (kind === "plan" || kind === "tool_call") {
    return "bg-[var(--niti-accent)]";
  }
  return "bg-[var(--niti-silver)]";
}

function formatEventTime(ts: string): string | null {
  const parsed = new Date(ts);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function Feed({
  events,
  className,
}: {
  events: StepEvent[];
  className?: string;
}) {
  if (events.length === 0) {
    return (
      <div className={cn("py-3 text-center text-xs text-[var(--niti-text-tertiary)]", className)}>
        <p>Waiting for a job. Run the Sharma sample or type an instruction.</p>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex items-center justify-between px-1">
        <h2 className="font-mono-tabular text-[11px] font-medium tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
          Activity feed
        </h2>
        <span className="font-mono-tabular text-[11px] text-[var(--niti-text-tertiary)]">
          {events.length} {events.length === 1 ? "step" : "steps"}
        </span>
      </div>

      <ul className="relative flex flex-col gap-2.5 pl-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-4 bottom-4 left-[9px] w-px bg-[var(--niti-hairline-strong)]"
        />

        {events.map((event, index) => {
          const isError =
            event.kind === "error" ||
            Boolean(event.detail && event.detail.startsWith("error:"));
          const isVerifiedMath =
            !isError &&
            (event.kind === "tool_result" || event.kind === "job_done");
          const timeLabel = formatEventTime(event.ts);

          return (
            <motion.li
              key={`${event.kind}-${event.step}-${index}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={staggerRow(index, events.length)}
              className="relative"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-4 -left-[19px] h-[9px] w-[9px] rounded-full border-2 border-[var(--niti-canvas)]",
                  railNodeTone(event.kind, event.detail),
                )}
              />

              <div className="rounded-[var(--radius-lg)] border border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] px-4 py-3 shadow-[var(--niti-specular-top)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-mono-tabular text-[10px] font-semibold tracking-[0.06em] text-[var(--niti-text-tertiary)]">
                      {KIND_LABELS[event.kind] ?? event.kind.toUpperCase()}
                    </span>
                    <span className="min-w-0 text-sm font-medium break-words text-[var(--niti-text-primary)]">
                      {event.title}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isVerifiedMath ? (
                      <Badge tone="verified" dot mono>
                        Verified Math
                      </Badge>
                    ) : null}
                    {timeLabel ? (
                      <span className="font-mono-tabular text-[11px] text-[var(--niti-text-tertiary)]">
                        {timeLabel}
                      </span>
                    ) : null}
                  </div>
                </div>

                {event.detail ? (
                  <p className="font-mono-tabular mt-2 border-t border-[var(--niti-hairline)] pt-2 text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--niti-text-secondary)]">
                    {event.detail}
                  </p>
                ) : null}
              </div>
            </motion.li>
          );
        })}
      </ul>
    </div>
  );
}
