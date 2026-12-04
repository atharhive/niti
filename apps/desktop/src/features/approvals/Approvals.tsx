import type { PendingApproval } from "../../lib/api";

interface Props {
  items: PendingApproval[];
  onResolve: (id: string, decision: "approve" | "edit" | "reject") => void;
}

export function Approvals({ items, onResolve }: Props) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/60">
      <header className="border-b border-slate-800 px-4 py-2 text-sm font-semibold">
        Approval queue
      </header>
      {items.length === 0 ? (
        <p className="p-4 text-sm text-slate-500">Nothing waiting for approval.</p>
      ) : (
        <ul className="divide-y divide-slate-800/60">
          {items.map((item) => (
            <li key={item.id} className="px-4 py-3">
              <p className="text-sm font-medium text-slate-200">{item.tool_name}</p>
              <p className="text-xs text-slate-500">{item.description}</p>
              <pre className="mt-2 max-h-24 overflow-auto rounded bg-slate-950 p-2 text-xs text-slate-300">
                {JSON.stringify(item.arguments, null, 2)}
              </pre>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => onResolve(item.id, "approve")}
                  className="rounded bg-emerald-700 px-3 py-1 text-xs font-medium hover:bg-emerald-600"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => onResolve(item.id, "reject")}
                  className="rounded bg-rose-800 px-3 py-1 text-xs font-medium hover:bg-rose-700"
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
