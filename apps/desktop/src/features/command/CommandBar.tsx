import { useState } from "react";

export function CommandBar({
  onSubmit,
  busy = false,
}: {
  onSubmit: (instruction: string) => void;
  busy?: boolean;
}) {
  const [value, setValue] = useState("");
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const instruction = value.trim();
        if (instruction && !busy) {
          onSubmit(instruction);
          setValue("");
        }
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Sharma ji ka ITR ready karo"
        className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm outline-none focus:border-sky-600"
      />
      <button
        type="button"
        disabled
        title="Voice input is not connected in this build"
        className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-400"
      >
        MIC
      </button>
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium hover:bg-sky-600 disabled:opacity-50"
      >
        Run
      </button>
    </form>
  );
}
