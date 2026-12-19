import { Download, FileSpreadsheet, Loader2, Monitor, X } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import type {
  AuditInfo,
  AuthStatus,
  PendingApproval,
  Recommendation,
  StatusInfo,
  StepEvent,
} from "./lib/api";
import { api } from "./lib/api";
import { useGlobalShortcuts } from "./lib/shortcuts";
import { connectJobEvents } from "./lib/ws";
import { NitiCube, useCubeAgentState } from "./entities/cube";
import { Approvals } from "./features/approvals/Approvals";
import { Audit } from "./features/audit/Audit";
import { Clients, type TrackerRow } from "./features/clients/Clients";
import { CommandBar } from "./features/command/CommandBar";
import { Feed } from "./features/feed/Feed";
import { Onboarding } from "./features/onboarding/Onboarding";
import { StatusBar } from "./features/status/StatusBar";
import { WelcomePage } from "./features/welcome";
import {
  AppShell,
  CommandPalette,
  InspectionDrawer,
  SpatialDock,
  TitleBar,
  applyTheme,
  readStoredTheme,
  type NavSectionId,
  type ThemeMode,
} from "./shared/layout";
import {
  MotionProvider,
  smoothTransition,
  snappySpring,
} from "./shared/motion";
import { Badge, Button, RollingNumber } from "./shared/ui";

type Tab = NavSectionId;

const SECTION_META: Record<
  Exclude<Tab, "feed">,
  {
    index: string;
    leading: string;
    accentWord: string;
    underlineClass: string;
    subtitle: string;
  }
> = {
  approvals: {
    index: "02 / PARTNER DESK",
    leading: "Approval",
    accentWord: "Queue",
    underlineClass: "after:bg-[var(--niti-highlight-amber)]",
    subtitle:
      "Review and authorize outbound client drafts or screen automation before execution.",
  },
  clients: {
    index: "03 / CLIENT MATRIX",
    leading: "Client",
    accentWord: "Tracker",
    underlineClass: "after:bg-[var(--niti-highlight-cobalt)]",
    subtitle:
      "Filing progress and open reconciliation items across tracked client folders.",
  },
  audit: {
    index: "04 / CRYPTOGRAPHIC LEDGER",
    leading: "Audit",
    accentWord: "Ledger",
    underlineClass: "after:bg-[var(--niti-highlight-emerald)]",
    subtitle:
      "Tamper-evident SHA-256 hash chain recording every local tool call.",
  },
};

function TallyStatusBanner({
  message,
  isError,
  opening,
  onDismiss,
  className,
}: {
  message: string;
  isError: boolean;
  opening: boolean;
  onDismiss: () => void;
  className?: string;
}) {
  if (!message) return null;
  return (
    <div
      role={isError ? "alert" : "status"}
      className={[
        "flex items-center justify-between gap-2 rounded-[var(--radius-md)] border px-3.5 py-2 text-left text-xs",
        isError
          ? "border-[var(--niti-alert-border)] bg-[var(--niti-alert-soft)] text-[var(--niti-alert-text)]"
          : "border-[var(--niti-accent-border)] bg-[var(--niti-accent-soft)] text-[var(--niti-accent-text)]",
        className ?? "",
      ].join(" ")}
    >
      <span className="flex min-w-0 items-center gap-2">
        {opening ? (
          <Loader2
            size={13}
            strokeWidth={1.75}
            aria-hidden="true"
            className="shrink-0 animate-spin"
          />
        ) : null}
        <span>{message}</span>
      </span>
      {!opening ? (
        <button
          type="button"
          aria-label="Dismiss Tally notice"
          onClick={onDismiss}
          className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full opacity-80 transition-opacity hover:opacity-100 focus-visible:outline-none"
        >
          <X size={12} strokeWidth={1.5} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

function shouldSkipWelcomeGate(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("workspace") === "1";
}

export default function App() {
  const [status, setStatus] = useState<StatusInfo | null>(null);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(
    null,
  );
  const [events, setEvents] = useState<StepEvent[]>([]);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [audit, setAudit] = useState<AuditInfo | null>(null);
  const [tracker, setTracker] = useState<TrackerRow[]>([]);
  const [activeClientId, setActiveClientId] = useState<string>("client_01");
  const [tab, setTab] = useState<Tab>("feed");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [workbook, setWorkbook] = useState(false);
  const [tallyOpening, setTallyOpening] = useState(false);
  const [tallyMessage, setTallyMessage] = useState("");
  const [tallyIsError, setTallyIsError] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readStoredTheme());
  const [showWelcome, setShowWelcome] = useState<boolean>(
    () => !shouldSkipWelcomeGate(),
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [runtimeDrawerOpen, setRuntimeDrawerOpen] = useState(false);

  const controlsBusy = busy || tallyOpening;

  const cubeStatus = useCubeAgentState({
    busy,
    approvalsCount: approvals.length,
    events,
    notice,
    tallyOpening,
  });

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "obsidian" ? "stone" : "obsidian"));
  }, []);

  const togglePalette = useCallback(() => {
    setPaletteOpen((prev) => !prev);
  }, []);

  const navigateFromShortcut = useCallback((section: Tab) => {
    setShowWelcome(false);
    setTab(section);
  }, []);

  useGlobalShortcuts({
    onCommandBar: togglePalette,
    onNavigate: navigateFromShortcut,
    enabled: !showWelcome,
  });

  const refreshSidecars = useCallback(async () => {
    const [statusRes, authRes, approvalsRes, auditRes, clientsRes] =
      await Promise.allSettled([
        api.status(),
        api.authStatus(),
        api.approvals(),
        api.audit(),
        api.clients(),
      ]);

    if (statusRes.status === "fulfilled") {
      setStatus(statusRes.value);
    } else {
      setStatus(null);
    }
    if (authRes.status === "fulfilled") {
      setAuthStatus(authRes.value);
    }
    if (approvalsRes.status === "fulfilled") {
      setApprovals(approvalsRes.value);
    }
    if (auditRes.status === "fulfilled") {
      setAudit(auditRes.value);
    }
    if (clientsRes.status === "fulfilled") {
      setTracker(clientsRes.value.tracker);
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

  const runSample = useCallback(async () => {
    setBusy(true);
    setShowWelcome(false);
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
  }, [refreshSidecars]);

  const openTallyLedger = useCallback(async () => {
    if (controlsBusy) return;

    setShowWelcome(false);
    setTab("feed");
    setTallyIsError(false);
    setTallyOpening(true);
    setTallyMessage("Queuing verified Tally ledger request for Partner PIN approval…");

    try {
      const result = await api.openTallyLedgerForm();
      setTallyIsError(false);
      setTallyMessage(result.message);
      await refreshSidecars();
    } catch (error) {
      setTallyIsError(true);
      setTallyMessage(
        error instanceof Error
          ? error.message
          : "Could not reach the Niti backend on 127.0.0.1:8642.",
      );
    } finally {
      setTallyOpening(false);
    }
  }, [controlsBusy, refreshSidecars]);

  const startJob = useCallback(
    async (instruction: string) => {
      setBusy(true);
      setEvents([]);
      setNotice("");
      setWorkbook(false);
      setTab("feed");

      try {
        const { job_id } = await api.command(instruction, activeClientId);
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
    [activeClientId, refreshSidecars],
  );

  const resolveApproval = useCallback(
    async (
      id: string,
      decision: "approve" | "edit" | "reject",
      payloadSha256?: string,
    ) => {
      try {
        await api.resolveApproval(id, decision, undefined, payloadSha256);
        setApprovals(await api.approvals());
        setAudit(await api.audit());
      } catch (err) {
        setNotice(
          err instanceof Error
            ? err.message
            : "Approval authorization failed. Unlock Partner PIN first.",
        );
      }
    },
    [],
  );

  const handleSetupPin = useCallback(
    async (pin: string) => {
      await api.setupPin(pin);
      setAuthStatus(await api.authStatus());
    },
    [],
  );

  const handleUnlockPin = useCallback(
    async (pin: string) => {
      await api.unlockPartner(pin);
      setAuthStatus(await api.authStatus());
    },
    [],
  );

  const handleLockPin = useCallback(async () => {
    await api.lockPartner();
    setAuthStatus(await api.authStatus());
  }, []);

  const shortTitle =
    tab === "feed"
      ? events.length > 0
        ? "Execution"
        : "Workbench"
      : tab === "approvals"
        ? "Approvals"
        : tab === "clients"
          ? "Clients"
          : "Audit";

  return (
    <MotionProvider>
      <AnimatePresence mode="wait">
        {showWelcome ? (
          <WelcomePage
            key="welcome-page"
            theme={theme}
            onToggleTheme={toggleTheme}
            onEnterWorkspace={() => setShowWelcome(false)}
            onRunSample={() => {
              setShowWelcome(false);
              void runSample();
            }}
            cubeState={cubeStatus.state}
            cubePaused={cubeStatus.paused}
          />
        ) : (
          <motion.div
            key="niti-workspace"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={smoothTransition}
            className="h-screen w-screen overflow-hidden"
          >
            <AppShell
              titleBar={
                <TitleBar
                  sectionLabel={shortTitle}
                  demoActions={{
                    busy: controlsBusy,
                    tallyOpening,
                    workbookReady: workbook,
                    workbookHref: api.sampleWorkbookUrl(),
                    onRunSample: () => void runSample(),
                    onOpenTally: () => void openTallyLedger(),
                  }}
                />
              }
              spatialDock={
                <SpatialDock
                  activeSection={tab}
                  onSelectSection={setTab}
                  onCommandTrigger={togglePalette}
                  theme={theme}
                  onToggleTheme={toggleTheme}
                  approvalsCount={approvals.length}
                  cubeSlot={
                    <NitiCube
                      variant="docked"
                      state={cubeStatus.state}
                      paused={cubeStatus.paused}
                    />
                  }
                />
              }
              statusBar={
                <StatusBar
                  status={status}
                  hardware={recommendation?.hardware ?? null}
                  pendingApprovals={approvals.length}
                  onApprovalsClick={() => setTab("approvals")}
                  onRuntimeClick={() => setRuntimeDrawerOpen(true)}
                />
              }
              inspectionDrawer={
                <InspectionDrawer
                  open={runtimeDrawerOpen}
                  onClose={() => setRuntimeDrawerOpen(false)}
                  title="Local Runtime & Models"
                  description="Detected workstation compute and recommended local Ollama models."
                >
                  <div className="flex flex-col gap-4">
                    <Onboarding
                      data={recommendation}
                      onInstall={() =>
                        setNotice(
                          "For live commands, install Ollama and run: ollama pull qwen3:4b",
                        )
                      }
                    />
                    {notice ? (
                      <p
                        role="alert"
                        className="rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] px-3 py-2 text-xs text-[var(--niti-text-secondary)]"
                      >
                        {notice}
                      </p>
                    ) : null}
                  </div>
                </InspectionDrawer>
              }
            >
              {tab === "feed" ? (
                <LayoutGroup id="workbench-stage">
                  {events.length === 0 ? (
                    <section className="relative flex flex-1 flex-col items-center justify-center py-4">
                      <div
                        aria-hidden="true"
                        className="niti-drafting-grid absolute inset-0"
                      />

                      <div className="relative z-[1] flex w-full max-w-[740px] flex-col items-center text-center">
                        <motion.div
                          layoutId="workbench-cube"
                          transition={snappySpring}
                          className="relative mb-2 flex w-full items-center justify-center"
                        >
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute h-32 w-48 rounded-full bg-[var(--niti-accent-soft)] opacity-55 blur-3xl"
                          />
                          <NitiCube
                            variant="hero"
                            sizePx={192}
                            state={cubeStatus.state}
                            paused={cubeStatus.paused}
                          />
                        </motion.div>

                        <p className="font-mono-tabular mb-2 text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                          01 / WORKBENCH
                        </p>
                        <h1 className="font-display-swiss text-[36px] text-[var(--niti-text-primary)] sm:text-[42px]">
                          <span className="font-normal text-[var(--niti-text-secondary)]">
                            What shall we{" "}
                          </span>
                          <span className="relative inline-block pb-1 font-bold text-[var(--niti-text-primary)] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:rounded-full after:bg-[var(--niti-accent)]">
                            reconcile?
                          </span>
                        </h1>
                        <p className="mt-2.5 text-[13px] text-[var(--niti-text-secondary)]">
                          Offline local runtime · Deterministic Python tax
                          engine · SHA-256 audited
                        </p>

                        <div className="mt-7 w-full max-w-[680px] text-left">
                          <label
                            className="sr-only"
                            htmlFor="niti-instruction"
                          >
                            Give Niti an instruction
                          </label>
                          <CommandBar
                            variant="omnibar"
                            onSubmit={(instruction) =>
                              void startJob(instruction)
                            }
                            busy={controlsBusy}
                          />
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            disabled={controlsBusy}
                            onClick={() => void runSample()}
                            className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border border-[var(--niti-btn-secondary-border)] bg-[var(--niti-btn-secondary-bg)] px-3.5 text-xs font-medium text-[var(--niti-text-secondary)] shadow-[var(--niti-specular-top)] transition-[transform,background-color,border-color,color] duration-150 hover:-translate-y-px hover:bg-[var(--niti-btn-secondary-hover)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
                          >
                            <FileSpreadsheet
                              size={13}
                              strokeWidth={1.5}
                              aria-hidden="true"
                              className="text-[var(--niti-accent)]"
                            />
                            <span>Run Sharma sample (no model)</span>
                          </button>

                          <button
                            type="button"
                            disabled={controlsBusy}
                            onClick={() => void openTallyLedger()}
                            className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-[var(--radius-md)] border border-[var(--niti-btn-secondary-border)] bg-[var(--niti-btn-secondary-bg)] px-3.5 text-xs font-medium text-[var(--niti-text-secondary)] shadow-[var(--niti-specular-top)] transition-[transform,background-color,border-color,color] duration-150 hover:-translate-y-px hover:bg-[var(--niti-btn-secondary-hover)] hover:text-[var(--niti-text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
                          >
                            <Monitor
                              size={13}
                              strokeWidth={1.5}
                              aria-hidden="true"
                              className="text-[var(--niti-silver)]"
                            />
                            <span>
                              {tallyOpening
                                ? "Opening Tally form…"
                                : "Open Ledger Creation in Tally"}
                            </span>
                          </button>
                        </div>

                        {notice ? (
                          <p
                            role="alert"
                            className="mt-4 w-full max-w-[680px] rounded-[var(--radius-md)] border border-[var(--niti-alert-border)] bg-[var(--niti-alert-soft)] px-3.5 py-2 text-left text-xs text-[var(--niti-alert-text)]"
                          >
                            {notice}
                          </p>
                        ) : null}

                        <TallyStatusBanner
                          message={tallyMessage}
                          isError={tallyIsError}
                          opening={tallyOpening}
                          onDismiss={() => {
                            setTallyMessage("");
                            setTallyIsError(false);
                          }}
                          className="mt-3 w-full max-w-[680px]"
                        />
                      </div>
                    </section>
                  ) : (
                    <section className="flex flex-1 flex-col gap-5">
                      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--niti-hairline)] pb-4">
                        <div className="flex items-center gap-3.5">
                          <motion.div
                            layoutId="workbench-cube"
                            transition={snappySpring}
                            className="flex shrink-0 items-center justify-center"
                          >
                            <NitiCube
                              variant="hero"
                              sizePx={46}
                              interactive={false}
                              showControls={false}
                              state={cubeStatus.state}
                              paused={cubeStatus.paused}
                            />
                          </motion.div>
                          <div className="min-w-0">
                            <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                              01 / EXECUTION
                            </p>
                            <h1 className="font-display-swiss text-[30px] text-[var(--niti-text-primary)] sm:text-[34px]">
                              <span className="font-normal text-[var(--niti-text-secondary)]">
                                Execution{" "}
                              </span>
                              <span className="relative inline-block pb-0.5 font-bold text-[var(--niti-text-primary)] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:rounded-full after:bg-[var(--niti-highlight-emerald)]">
                                Timeline
                              </span>
                            </h1>
                            <p className="mt-1 text-xs text-[var(--niti-text-secondary)]">
                              Live deterministic tool calls, reconciliations,
                              and verification checkpoints.
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {workbook ? (
                            <a
                              href={api.sampleWorkbookUrl()}
                              className="inline-flex h-[34px] items-center gap-2 rounded-[var(--radius-md)] border border-[var(--niti-btn-secondary-border)] bg-[var(--niti-btn-secondary-bg)] px-3.5 text-[13px] font-medium text-[var(--niti-text-primary)] shadow-[var(--niti-specular-top)] transition-colors hover:bg-[var(--niti-btn-secondary-hover)]"
                            >
                              <Download
                                size={14}
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span>Download draft workbook</span>
                            </a>
                          ) : null}

                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={controlsBusy}
                            onClick={() => {
                              setEvents([]);
                              setWorkbook(false);
                              setNotice("");
                            }}
                          >
                            Reset stage
                          </Button>
                        </div>
                      </header>

                      {notice ? (
                        <p
                          role="alert"
                          className="rounded-[var(--radius-md)] border border-[var(--niti-alert-border)] bg-[var(--niti-alert-soft)] px-3.5 py-2 text-xs text-[var(--niti-alert-text)]"
                        >
                          {notice}
                        </p>
                      ) : null}

                      <TallyStatusBanner
                        message={tallyMessage}
                        isError={tallyIsError}
                        opening={tallyOpening}
                        onDismiss={() => {
                          setTallyMessage("");
                          setTallyIsError(false);
                        }}
                      />

                      <Feed events={events} />

                      <div className="pt-2">
                        <label className="sr-only" htmlFor="niti-instruction">
                          Give Niti an instruction
                        </label>
                        <CommandBar
                          variant="compact"
                          onSubmit={(instruction) => void startJob(instruction)}
                          busy={controlsBusy}
                        />
                      </div>
                    </section>
                  )}
                </LayoutGroup>
              ) : (
                <>
                  <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--niti-hairline)] pb-5">
                    <div className="min-w-0">
                      <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                        {SECTION_META[tab].index}
                      </p>
                      <h1 className="font-display-swiss mt-1 text-[34px] text-[var(--niti-text-primary)] sm:text-[38px]">
                        <span className="font-normal text-[var(--niti-text-secondary)]">
                          {SECTION_META[tab].leading}{" "}
                        </span>
                        <span
                          className={`relative inline-block pb-0.5 font-bold text-[var(--niti-text-primary)] after:absolute after:right-0 after:bottom-0 after:left-0 after:h-[2px] after:rounded-full ${SECTION_META[tab].underlineClass}`}
                        >
                          {SECTION_META[tab].accentWord}
                        </span>
                      </h1>
                      <p className="mt-1.5 text-[13px] text-[var(--niti-text-secondary)]">
                        {SECTION_META[tab].subtitle}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {tab === "approvals" ? (
                        <Badge
                          tone={approvals.length > 0 ? "approval" : "neutral"}
                          mono
                        >
                          <RollingNumber value={approvals.length} /> pending
                        </Badge>
                      ) : null}

                      {tab === "audit" ? (
                        <span className="font-mono-tabular text-xs text-[var(--niti-text-tertiary)]">
                          <RollingNumber
                            value={audit?.entries.length ?? 0}
                          />{" "}
                          entries
                        </span>
                      ) : null}
                    </div>
                  </header>

                  {tab === "approvals" ? (
                    <Approvals
                      items={approvals}
                      authStatus={authStatus}
                      onSetupPin={handleSetupPin}
                      onUnlock={handleUnlockPin}
                      onLock={handleLockPin}
                      onResolve={(id, decision, payloadSha256) =>
                        void resolveApproval(id, decision, payloadSha256)
                      }
                      onReturnToWorkbench={() => setTab("feed")}
                      onRunSample={() => void runSample()}
                    />
                  ) : null}

                  {tab === "clients" ? (
                    <Clients
                      rows={tracker}
                      onRunSample={() => void runSample()}
                      onSelectActiveClient={setActiveClientId}
                      onCreateClient={async (clientId, displayName, pan) => {
                        await api.createClient(clientId, displayName, pan);
                        setActiveClientId(clientId);
                        await refreshSidecars();
                      }}
                      onUploadPdf={async (clientId, docType, file, password) => {
                        await api.uploadClientDocument(clientId, docType, file, password);
                        await refreshSidecars();
                      }}
                      onInspectCommand={(instruction) =>
                        void startJob(instruction)
                      }
                    />
                  ) : null}

                  {tab === "audit" ? (
                    <Audit
                      data={audit}
                      onVerify={() => void api.audit().then(setAudit)}
                    />
                  ) : null}
                </>
              )}
            </AppShell>

            <CommandPalette
              open={paletteOpen}
              onClose={() => setPaletteOpen(false)}
              onSubmitInstruction={(instruction) => void startJob(instruction)}
              onNavigate={setTab}
              onRunSample={() => void runSample()}
              onOpenTally={() => void openTallyLedger()}
              onOpenRuntime={() => setRuntimeDrawerOpen(true)}
              onToggleTheme={toggleTheme}
              busy={controlsBusy}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionProvider>
  );
}
