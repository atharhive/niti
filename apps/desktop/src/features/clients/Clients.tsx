export interface TrackerRow {
  client_id: string;
  status: string;
  pending_items: string[];
}

export function Clients({ rows }: { rows: TrackerRow[] }) {
  return (
    <section className="flex-1 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/60">
      <header className="border-b border-slate-800 px-4 py-2 text-sm font-semibold">
        Clients
      </header>
      {rows.length === 0 ? (
        <p className="p-4 text-sm text-slate-500">No clients tracked yet.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-2">Client</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Pending</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {rows.map((row) => (
              <tr key={row.client_id}>
                <td className="px-4 py-2">{row.client_id}</td>
                <td className="px-4 py-2">{row.status}</td>
                <td className="px-4 py-2 text-xs text-slate-400">
                  {row.pending_items.length === 0 ? "—" : row.pending_items.join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
