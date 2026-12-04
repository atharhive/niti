import type { StatusInfo } from "../../lib/api";

export function StatusBar({ status }: { status: StatusInfo | null }) {
  if (!status) {
    return (
      <footer className="flex items-center gap-4 border-t border-slate-800 px-4 py-2 text-xs text-slate-400">
        <span>Connecting to Niti...</span>
      </footer>
    );
  }
  return (
    <footer className="flex items-center gap-4 border-t border-slate-800 px-4 py-2 text-xs">
      {status.online ? (
        <span className="rounded-full bg-emerald-900/40 px-3 py-1 text-emerald-300">Online</span>
      ) : (
        <span className="rounded-full bg-amber-900/40 px-3 py-1 text-amber-300">
          Offline
          {status.outbox_pending > 0 ? ` · ${status.outbox_pending} in outbox` : ""}
        </span>
      )}
      <span className="text-slate-400">Model: {status.model}</span>
    </footer>
  );
}
