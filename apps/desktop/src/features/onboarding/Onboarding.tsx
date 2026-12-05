import type { Recommendation } from "../../lib/api";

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
    return <p className="p-4 text-sm text-slate-500">Scanning hardware...</p>;
  }
  const { hardware, recommendation } = data;
  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/60 p-4">
      <p className="text-xs uppercase tracking-wider text-slate-500">Hardware scan</p>
      <p className="mt-1 text-sm text-slate-200">
        {hardware.gpu_model ?? "CPU only"} ·{" "}
        {hardware.vram_gb ? `${hardware.vram_gb} GB VRAM · ` : ""}
        {hardware.total_ram_gb ? hardware.total_ram_gb + " GB RAM" : "RAM unavailable"}
      </p>
      <p className="mt-3 text-xs uppercase tracking-wider text-slate-500">Recommended</p>
      <p className="mt-1 text-sm text-slate-200">
        {recommendation.text_model}
        {recommendation.vision_model ? ` + ${recommendation.vision_model} (vision)` : ""}
      </p>
      {recommendation.warning ? (
        <p className="mt-2 rounded bg-amber-900/30 p-2 text-xs text-amber-300">
          {recommendation.warning}
        </p>
      ) : null}
      <button
        type="button"
        disabled={installing}
        onClick={onInstall}
        className="mt-4 rounded bg-sky-700 px-4 py-2 text-sm font-medium hover:bg-sky-600 disabled:opacity-50"
      >
        {installing ? "Installing models..." : "Install models"}
      </button>
    </section>
  );
}
