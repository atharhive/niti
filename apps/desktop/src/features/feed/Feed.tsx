import type { StepEvent } from "../../lib/api";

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

export function Feed({ events }: { events: StepEvent[] }) {
  return (
    <div className="flex-1 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/60">
      <h2 className="niti-feed-title">Activity feed</h2>
      {events.length === 0 ? (
        <p className="p-4 text-sm text-slate-500">Waiting for a job. Run the Sharma sample or type an instruction.</p>
      ) : (
        <ul className="divide-y divide-slate-800/60">
          {events.map((event, index) => (
            <li key={index} className="grid items-baseline gap-x-3 gap-y-1 px-4 py-2 sm:grid-cols-[5rem_9rem_minmax(0,1fr)]">
              <span className="text-[10px] font-semibold tracking-wider text-slate-500">
                {KIND_LABELS[event.kind] ?? event.kind.toUpperCase()}
              </span>
              <span className="min-w-0 wrap-anywhere text-sm text-slate-200">{event.title}</span>
              {event.detail ? (
                <span className="min-w-0 whitespace-pre-wrap wrap-anywhere text-xs text-slate-400">{event.detail}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
