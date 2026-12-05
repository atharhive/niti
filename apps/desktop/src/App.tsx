import { useCallback, useEffect, useState } from "react";
import type { AuditInfo, PendingApproval, Recommendation, StatusInfo, StepEvent } from "./lib/api";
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

export default function App() {
  const [status, setStatus] = useState<StatusInfo | null>(null);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [events, setEvents] = useState<StepEvent[]>([]);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [audit, setAudit] = useState<AuditInfo | null>(null);
  const [tracker, setTracker] = useState<{ client_id: string; status: string; pending_items: string[] }[]>([]);
  const [tab, setTab] = useState<Tab>("feed");
  const [busy, setBusy] = useState(false);

  const [notice, setNotice] = useState("");
  const [workbook, setWorkbook] = useState(false);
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
      setNotice("Sample run failed. Check the backend terminal and close any open copy of the workbook.");
    } finally {
      setBusy(false);
    }
  }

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
    void api.recommendation().then(setRecommendation).catch(() => setRecommendation(null));
  }, []);

  const startJob = useCallback(
    async (instruction: string) => {
      setBusy(true);
      setEvents([]);
      setNotice("");
      setWorkbook(false);
      setTab("feed");
      try {
        const { job_id } = await api.command(instruction, "client_01");
        const stop = connectJobEvents(job_id, (event) => {
          setEvents((prev) => [...prev, event]);
        }, () => {
          setBusy(false);
          void refreshSidecars();
        });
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
              {name === "approvals" && approvals.length > 0 ? ` (${approvals.length})` : ""}
            </button>
          ))}
        </nav>
      </header>

      <main className="flex flex-1 flex-col gap-4 overflow-hidden p-4">
        <div className="flex items-center gap-4">
          <button className="rounded bg-sky-700 px-4 py-2" disabled={busy} onClick={() => void runSample()}>
            Run Sharma sample (no model)
          </button>
          {workbook && <a className="underline" href="http://127.0.0.1:8642/sample-workbook">Download draft workbook</a>}
        </div>
        {notice && <p role="alert">{notice}</p>}
        <CommandBar onSubmit={(instruction) => void startJob(instruction)} busy={busy} />
        {recommendation ? (
          <Onboarding data={recommendation} onInstall={() => setNotice("For live commands, install Ollama and run: ollama pull qwen3:4b")} />
        ) : null}
        {tab === "feed" ? <Feed events={events} /> : null}
        {tab === "approvals" ? <Approvals items={approvals} onResolve={(id, d) => void resolveApproval(id, d)} /> : null}
        {tab === "clients" ? <Clients rows={tracker} /> : null}
        {tab === "audit" ? <Audit data={audit} onVerify={() => void api.audit().then(setAudit)} /> : null}
      </main>

      <StatusBar status={status} />
    </div>
  );
}
