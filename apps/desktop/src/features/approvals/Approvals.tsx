import type { PendingApproval } from "../../lib/api";

interface Props {
  items: PendingApproval[];
  onResolve: (id: string, decision: "approve" | "edit" | "reject") => void;
}

export function Approvals({ items, onResolve }: Props) {
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/60">
      <h2 className="border-b border-slate-800 px-4 py-3 text-sm font-semibold">
        Approval queue
      </h2>

      {items.length === 0 ? (
        <p className="p-4 text-sm text-slate-400">Nothing waiting for approval.</p>
      ) : (
        <ul className="divide-y divide-slate-800">
          {items.map((item) => {
            const { to, subject, body } = item.arguments;
            const isEmail = item.tool_name === "outbox.queue_email";
            const hasEmailPreview =
              isEmail &&
              typeof to === "string" &&
              typeof subject === "string" &&
              typeof body === "string";

            const argumentsView = (
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-slate-950 p-3 text-xs text-slate-300">
                {JSON.stringify(item.arguments, null, 2)}
              </pre>
            );

            return (
              <li key={item.id} className="px-5 py-5">
                {hasEmailPreview ? (
                  <>
                    <h3 className="break-words text-xl font-semibold text-white">
                      {subject || "Email draft"}
                    </h3>
                    <p className="mt-1 break-words text-sm text-slate-300">
                      <span className="text-slate-400">To</span> {to}
                    </p>
                    <p className="my-5 max-w-prose whitespace-pre-wrap break-words text-base leading-7 text-slate-100">
                      {body}
                    </p>
                    <details className="mb-4 text-xs text-slate-400">
                      <summary className="cursor-pointer">Technical details</summary>
                      <p className="mt-2 font-mono">{item.tool_name}</p>
                      {argumentsView}
                    </details>
                  </>
                ) : (
                  <>
                    <h3 className="font-medium text-slate-100">{item.tool_name}</h3>
                    <p className="mt-1 text-sm text-slate-400">{item.description}</p>
                    {argumentsView}
                  </>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onResolve(item.id, "approve")}
                    className="rounded-md bg-white px-4 py-2 text-sm font-semibold text-black hover:bg-slate-200"
                  >
                    {isEmail ? "Approve and queue" : "Approve"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolve(item.id, "reject")}
                    className="rounded-md border border-slate-700 px-4 py-2 text-sm text-slate-300 hover:bg-slate-800"
                  >
                    Reject
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}