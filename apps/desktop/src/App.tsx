import { useCallback, useEffect, useState } from "react";
import type {
  AuditInfo,
  PendingApproval,
  Recommendation,
  StatusInfo,
  StepEvent,
} from "./lib/api";
import { api } from "./lib/api";
import { connectJobEvents } from "./lib/ws";
import { Audit } from "./features/audit/Audit";
import { Approvals } from "./features/approvals/Approvals";
import { Clients } from "./features/clients/Clients";
import { CommandBar } from "./features/command/CommandBar";
import { Feed } from "./features/feed/Feed";
import { Onboarding } from "./features/onboarding/Onboarding";
import { StatusBar } from "./features/status/StatusBar";

type Tab = "feed" | "approvals" | "clients" | "audit";

type TrackerRow = {
  client_id: string;
  status: string;
  pending_items: string[];
};

export default function App() {
  const [status, setStatus] = useState<StatusInfo | null>(null);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [events, setEvents] = useState<StepEvent[]>([]);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [audit, setAudit] = useState<AuditInfo | null>(null);
  const [tracker, setTracker] = useState<TrackerRow[]>([]);
  const [tab, setTab] = useState<Tab>("feed");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [workbook, setWorkbook] = useState(false);
  const [tallyOpening, setTallyOpening] = useState(false);
  const [tallyMessage, setTallyMessage] = useState("");

  const controlsBusy = busy || tallyOpening;

  const refreshSidecars = useCallback(async () => {
    try {
      setStatus(await api.status());
      setApprovals(await api.approvals());
      setAudit(await api.audit());
      const clients = await api.clients();
      setTracker(clients.tracker);
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void refreshSidecars();
    const timer = setInterval(() => void refreshSidecars(), 2000);
    return () => clearInterval(timer);
  }, [refreshSidecars]);

  useEffect(() => {
    void api.recommendation()
      .then(setRecommendation)
      .catch(() => setRecommendation(null));
  }, []);

  async function runSample() {
    setBusy(true);
    setTab("feed");
    setEvents([]);
    setNotice("");
    setWorkbook(false);

    try {
      setEvents(await api.sample());
      setWorkbook(true);
      await refreshSidecars();
    } catch {
      setNotice(
        "Sample run failed. Check the backend terminal and close any open copy of the workbook.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function openTallyLedger() {
    if (controlsBusy) return;

    setTallyOpening(true);
    setTallyMessage("Switch to Tally now. Navigation starts in 5 seconds.");

    try {
      const response = await fetch(
        "http://127.0.0.1:8642/tally/open-ledger-form",
        { method: "POST" },
      );

      const result = await response.json().catch(() => null);

      if (!response.ok) {
        const detail =
          typeof result?.detail === "string"
            ? result.detail
            : `Tally navigation failed (${response.status}).`;
        throw new Error(detail);
      }

      if (typeof result?.message !== "string") {
        throw new Error("Niti returned an unexpected response. Check the Tally window.");
      }

      setTallyMessage(result.message);
    } catch (error) {
      setTallyMessage(
        error instanceof Error ? error.message : "Could not reach the Niti backend.",
      );
    } finally {
      setTallyOpening(false);
    }
  }

  const startJob = useCallback(
    async (instruction: string) => {
      setBusy(true);
      setEvents([]);
      setNotice("");
      setWorkbook(false);
      setTab("feed");

      try {
        const { job_id } = await api.command(instruction, "client_01");
        const stop = connectJobEvents(
          job_id,
          (event) => setEvents((prev) => [...prev, event]),
          () => {
            setBusy(false);
            void refreshSidecars();
          },
        );
        setTimeout(stop, 10 * 60 * 1000);
      } catch {
        setNotice("Could not start the job. Check the backend terminal.");
        setBusy(false);
      }
    },
    [refreshSidecars],
  );

  const resolveApproval = useCallback(
    async (id: string, decision: "approve" | "edit" | "reject") => {
      await api.resolveApproval(id, decision);
      setApprovals(await api.approvals());
    },
    [],
  );

  return (
    <div className="flex h-screen flex-col bg-slate-950 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-lg font-semibold">Niti</h1>
          <span className="text-xs text-slate-500">local CA agent</span>
        </div>

        <nav className="flex gap-1 text-sm">
          {(["feed", "approvals", "clients", "audit"] as const).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setTab(name)}
              className={
                tab === name
                  ? "rounded-lg bg-slate-800 px-3 py-1 font-medium"
                  : "rounded-lg px-3 py-1 text-slate-400 hover:text-slate-200"
              }
            >
              {name}
              {name === "approvals" && approvals.length > 0
                ? ` (${approvals.length})`
                : ""}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex flex-1 flex-col gap-4 overflow-hidden p-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            className="rounded bg-sky-700 px-4 py-2 disabled:opacity-50"
            disabled={controlsBusy}
            onClick={() => void runSample()}
          >
            Run Sharma sample (no model)
          </button>

          {workbook && (
            <a
              className="underline"
              href="http://127.0.0.1:8642/sample-workbook"
            >
              Download draft workbook
            </a>
          )}
        </div>

        {notice && <p role="alert">{notice}</p>}

        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={controlsBusy}
            className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium disabled:opacity-50"
            onClick={() => void openTallyLedger()}
          >
            {tallyOpening ? "Opening Tally form…" : "Open Ledger Creation in Tally"}
          </button>
          <span role="status" className="text-sm text-slate-300">
            {tallyMessage}
          </span>
        </div>

        <label className="niti-label" htmlFor="niti-instruction">Give Niti an instruction</label>
        <CommandBar
          onSubmit={(instruction) => void startJob(instruction)}
          busy={controlsBusy}
        />

        {tab === "feed" && recommendation && (
          <Onboarding
            data={recommendation}
            onInstall={() =>
              setNotice("For live commands, install Ollama and run: ollama pull qwen3:4b")
            }
          />
        )}

        {tab === "feed" && <Feed events={events} />}
        {tab === "approvals" && (
          <Approvals
            items={approvals}
            onResolve={(id, decision) => void resolveApproval(id, decision)}
          />
        )}
        {tab === "clients" && <Clients rows={tracker} />}
        {tab === "audit" && (
          <Audit
            data={audit}
            onVerify={() => void api.audit().then(setAudit)}
          />
        )}
      </main>

      <StatusBar status={status} />
    </div>
  );
}