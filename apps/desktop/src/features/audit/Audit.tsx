import type { AuditInfo } from "../../lib/api";

export function Audit({ data, onVerify }: { data: AuditInfo | null; onVerify: () => void }) {
  const verified = data?.verified;
  return (
    <section className="flex-1 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/60">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
        <span className="text-sm font-semibold">Audit log</span>
        <div className="flex items-center gap-2">
          {verified !== undefined ? (
            <span
              className={
                verified
                  ? "rounded-full bg-emerald-900/40 px-3 py-1 text-xs text-emerald-300"
                  : "rounded-full bg-rose-900/40 px-3 py-1 text-xs text-rose-300"
              }
            >
              {verified ? "CHAIN VERIFIED" : "TAMPER DETECTED"}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onVerify}
            className="rounded border border-slate-700 px-3 py-1 text-xs text-slate-300 hover:border-sky-600"
          >
            Verify integrity
          </button>
        </div>
      </header>
      {!data || data.entries.length === 0 ? (
        <p className="p-4 text-sm text-slate-500">No actions recorded yet.</p>
      ) : (
        <ul className="divide-y divide-slate-800/60">
          {data.entries.map((entry) => (
            <li key={entry.seq} className="flex items-baseline gap-3 px-4 py-2 text-xs">
              <span className="w-8 text-slate-600">{entry.seq}</span>
              <span className="w-40 truncate font-medium text-slate-300">{entry.action}</span>
              <span className="truncate text-slate-500">{entry.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
