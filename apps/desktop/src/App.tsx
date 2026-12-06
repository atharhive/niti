import { useCallback, useEffect, useState } from "react";
import type {
  AuditInfo,
  PendingApproval,
  Recommendation,
  StatusInfo,
  StepEvent,
} from "./lib/api";
import { api } from "./lib/api";
import { useGlobalShortcuts } from "./lib/shortcuts";
import { connectJobEvents } from "./lib/ws";
import { Approvals } from "./features/approvals/Approvals";
import { Audit } from "./features/audit/Audit";
import { Clients, type TrackerRow } from "./features/clients/Clients";
import { CommandBar } from "./features/command/CommandBar";
import { Feed } from "./features/feed/Feed";
import { Onboarding } from "./features/onboarding/Onboarding";
import { StatusBar } from "./features/status/StatusBar";
import {
  AppShell,
  NAV_ITEMS,
  NavRail,
  TitleBar,
  applyTheme,
  readStoredTheme,
  type NavSectionId,
  type ThemeMode,
} from "./shared/layout";
import { MotionProvider } from "./shared/motion";

type Tab = NavSectionId;

export default function App() {
  const [status, setStatus] = useState<StatusInfo | null>(null);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(
    null,
  );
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
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readStoredTheme());

  const controlsBusy = busy || tallyOpening;

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const focusCommandBar = useCallback(() => {
    const input = document.getElementById("niti-instruction");
    if (input instanceof HTMLInputElement) {
      input.focus();
      input.select();
    }
  }, []);

  useGlobalShortcuts({
    onCommandBar: focusCommandBar,
    onNavigate: setTab,
  });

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
    void api
      .recommendation()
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
        throw new Error(
          "Niti returned an unexpected response. Check the Tally window.",
        );
      }

      setTallyMessage(result.message);
    } catch (error) {
      setTallyMessage(
        error instanceof Error
          ? error.message
          : "Could not reach the Niti backend.",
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

  const activeSectionLabel =
    NAV_ITEMS.find((item) => item.id === tab)?.label ?? "Feed";

  return (
    <MotionProvider>
      <AppShell
        titleBar={
          <TitleBar
            sectionLabel={activeSectionLabel}
            onCommandTrigger={focusCommandBar}
            theme={theme}
            onToggleTheme={() =>
              setTheme((prev) => (prev === "obsidian" ? "stone" : "obsidian"))
            }
          />
        }
        navRail={
          <NavRail
            activeSection={tab}
            onSelectSection={setTab}
            collapsed={navCollapsed}
            onToggleCollapse={() => setNavCollapsed((prev) => !prev)}
            approvalsCount={approvals.length}
          />
        }
        statusBar={
          <StatusBar
            status={status}
            hardware={recommendation?.hardware ?? null}
            pendingApprovals={approvals.length}
            onApprovalsClick={() => setTab("approvals")}
          />
        }
      >
        <div className="niti-action-area flex items-center gap-4">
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
            {tallyOpening
              ? "Opening Tally form…"
              : "Open Ledger Creation in Tally"}
          </button>
          <span
            role="status"
            className="text-sm text-[var(--niti-accent-text)]"
          >
            {tallyMessage}
          </span>
        </div>

        <label className="niti-label" htmlFor="niti-instruction">
          Give Niti an instruction
        </label>
        <CommandBar
          onSubmit={(instruction) => void startJob(instruction)}
          busy={controlsBusy}
        />

        {recommendation && (
          <Onboarding
            data={recommendation}
            onInstall={() =>
              setNotice(
                "For live commands, install Ollama and run: ollama pull qwen3:4b",
              )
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
      </AppShell>
    </MotionProvider>
  );
}
