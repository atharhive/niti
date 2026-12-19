import {
  KeyRound,
  Lock,
  Mail,
  Monitor,
  Play,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { AuthStatus, PendingApproval } from "../../lib/api";
import { snappySpring } from "../../shared/motion";
import { Badge, Button, Kbd, SpotlightCard } from "../../shared/ui";
import { cn } from "../../shared/ui/cn";

export interface ApprovalsProps {
  items: PendingApproval[];
  onResolve: (
    id: string,
    decision: "approve" | "edit" | "reject",
    payloadSha256?: string,
  ) => void;
  onReturnToWorkbench?: () => void;
  onRunSample?: () => void;
  authStatus?: AuthStatus | null;
  onSetupPin?: (pin: string) => Promise<void>;
  onUnlock?: (pin: string) => Promise<void>;
  onLock?: () => Promise<void>;
}

interface ApprovalCategory {
  label: string;
  tone: "approval" | "accent" | "neutral";
  risk: string;
}

interface GateSimulationSpec {
  id: string;
  code: string;
  title: string;
  category: string;
  trigger: string;
  payloadPreview: string;
  safeguard: string;
}

const GATE_SIMULATIONS: readonly GateSimulationSpec[] = [
  {
    id: "gate-outbox-email",
    code: "01",
    title: "Outbound Client Follow-Up Mail",
    category: "External Communication",
    trigger:
      "Triggered when AIS bank interest mismatches Form 16 Part B and client clarification is requested.",
    payloadPreview: `{
  "recipient": "sharma.family@example.local",
  "subject": "AY 2026-27 Savings Interest Variance (Rs 12,480)",
  "mode": "local_outbox_draft"
}`,
    safeguard: "Paused prior to SMTP handoff until partner confirms body text.",
  },
  {
    id: "gate-tally-vision",
    code: "02",
    title: "Tally ERP Vision Ledger Entry",
    category: "Desktop GUI Automation",
    trigger:
      "Triggered when posting verified journal vouchers into Tally Prime via ScreenPilot.",
    payloadPreview: `{
  "company": "Sharma Advisory FY25-26",
  "voucher_type": "Journal",
  "checksum_verified": true
}`,
    safeguard:
      "Requires explicit sign-off before simulated keystrokes or ledger commits.",
  },
  {
    id: "gate-itr-dispatch",
    code: "03",
    title: "Tax Computation Dispatch",
    category: "Signed Artifact Release",
    trigger:
      "Triggered before finalizing computed Section 234B/234C tax workbook distribution.",
    payloadPreview: `{
  "assessment_year": "AY 2026-27",
  "decimal_audit": "passed",
  "regime": "New Tax Regime (u/s 115BAC)"
}`,
    safeguard:
      "Locked behind deterministic Decimal assertion check and SHA-256 hash.",
  },
] as const;

const POLICY_RULES = [
  {
    id: "adr-0004",
    badge: "ADR-0004",
    title: "Zero LLM Arithmetic",
    body: "All tax slabs, rebates, surcharge, cess, and interest execute in deterministic Python Decimal pipelines. Language models never compute INR amounts.",
    icon: ShieldCheck,
    tone: "verified" as const,
  },
  {
    id: "policy-gate",
    badge: "Policy Gate",
    title: "Human Sign-Off Required",
    body: "Every external email, ERP entry, and finalized computation pauses in this desk until explicitly authorized or declined by the partner.",
    icon: ShieldAlert,
    tone: "approval" as const,
  },
  {
    id: "local-boundary",
    badge: "Zero Egress",
    title: "Local Data Boundary",
    body: "Form 16 PDFs, AIS JSON records, passbooks, and execution hashes stay strictly inside the local workstation vault.",
    icon: Lock,
    tone: "neutral" as const,
  },
] as const;

function classifyTool(toolName: string): ApprovalCategory {
  if (toolName.startsWith("outbox.")) {
    return {
      label: "Client Follow-Up Email",
      tone: "approval",
      risk: "Outbound Gate",
    };
  }
  if (toolName.includes("tally")) {
    return {
      label: "Tally Entry",
      tone: "accent",
      risk: "Ledger Mutation",
    };
  }
  if (toolName.startsWith("vision.")) {
    return {
      label: "Vision Action",
      tone: "neutral",
      risk: "Screen Automation",
    };
  }
  return {
    label: "Supervised Action",
    tone: "approval",
    risk: "Partner Sign-Off",
  };
}

function isEditableFocused(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function Approvals({
  items,
  onResolve,
  onReturnToWorkbench,
  onRunSample,
  authStatus,
  onSetupPin,
  onUnlock,
  onLock,
}: ApprovalsProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeGateId, setActiveGateId] = useState<string>(
    GATE_SIMULATIONS[0].id,
  );
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const pinInputRef = useRef<HTMLInputElement | null>(null);

  // Default to unlocked when rendered in isolated unit tests without auth props.
  const authManaged = authStatus !== undefined;
  const authUnlocked = authManaged ? Boolean(authStatus?.unlocked) : true;
  const pinConfigured = authStatus?.pin_configured ?? false;

  const selected =
    items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  const activeGate =
    GATE_SIMULATIONS.find((g) => g.id === activeGateId) ?? GATE_SIMULATIONS[0];

  async function handlePinSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^[0-9]{4,8}$/.test(pinInput.trim())) {
      setPinError("Enter a 4–8 digit Partner PIN.");
      return;
    }
    setPinBusy(true);
    setPinError("");
    try {
      if (pinConfigured) {
        await onUnlock?.(pinInput.trim());
      } else {
        await onSetupPin?.(pinInput.trim());
      }
      setPinInput("");
    } catch (err) {
      setPinError(
        err instanceof Error ? err.message : "Partner PIN verification failed.",
      );
    } finally {
      setPinBusy(false);
    }
  }

  useEffect(() => {
    if (!selected) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (
        isEditableFocused(event.target) ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.repeat
      ) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "a" || key === "r") {
        event.preventDefault();
        if (!authUnlocked) {
          pinInputRef.current?.focus();
          return;
        }
        const decision = key === "a" ? "approve" : "reject";
        if (selected.payload_sha256) {
          onResolve(selected.id, decision, selected.payload_sha256);
        } else {
          onResolve(selected.id, decision);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [authUnlocked, onResolve, selected]);

  const activeCategory = selected ? classifyTool(selected.tool_name) : null;

  return (
    <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1.35fr_1fr]">
      {/* Left Column: Active Authorization Queue (Equal-Height Flex Stack) */}
      <div className="flex h-full flex-col gap-4">
        {items.length === 0 || !selected || !activeCategory ? (
          <>
            <SpotlightCard registrationTicks className="px-6 py-6">
              <div className="flex items-start gap-3.5">
                <span className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--niti-verified-border)] bg-[var(--niti-verified-soft)] text-[var(--niti-verified)]">
                  <ShieldCheck
                    size={18}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </span>
                <div>
                  <h2 className="text-base font-medium text-[var(--niti-text-primary)]">
                    Partner Desk Clear
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--niti-text-secondary)]">
                    Nothing waiting for approval. Outbound messages, ERP
                    entries, and workbook releases automatically pause here
                    when triggered.
                  </p>
                  <div className="font-mono-tabular mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[var(--niti-text-tertiary)]">
                    <span className="inline-flex items-center gap-1">
                      <Mail size={11} strokeWidth={1.5} aria-hidden="true" />
                      Client Emails
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Monitor size={11} strokeWidth={1.5} aria-hidden="true" />
                      Tally Entries
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Computation Releases</span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--niti-hairline)] pt-4">
                {onRunSample ? (
                  <Button variant="primary" size="sm" onClick={onRunSample}>
                    <Play size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>Run Sharma Sample to Trigger Live Flow</span>
                  </Button>
                ) : null}
                {onReturnToWorkbench ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onReturnToWorkbench}
                  >
                    Return to Workbench
                  </Button>
                ) : null}
              </div>
            </SpotlightCard>

            {/* Fixed-Height Interactive Tabbed Policy Gate Preview */}
            <SpotlightCard
              registrationTicks
              className="flex flex-1 flex-col justify-between overflow-hidden border border-[var(--niti-hairline)]"
            >
              <div>
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--niti-hairline)] px-5 py-3">
                  <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-highlight-cobalt)]">
                    Pre-Execution Policy Gates · Interactive Preview
                  </p>
                  <span className="font-mono-tabular text-[10px] text-[var(--niti-text-tertiary)]">
                    3 Supervised Boundaries
                  </span>
                </header>

                <div
                  role="tablist"
                  aria-label="Pre-execution policy gates"
                  className="grid grid-cols-1 divide-y divide-[var(--niti-hairline)] border-b border-[var(--niti-hairline)] sm:grid-cols-3 sm:divide-x sm:divide-y-0"
                >
                  {GATE_SIMULATIONS.map((gate) => {
                    const isSelected = gate.id === activeGate.id;
                    return (
                      <button
                        key={gate.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => setActiveGateId(gate.id)}
                        className={cn(
                          "cursor-pointer px-3.5 py-2.5 text-left transition-colors duration-150 focus-visible:outline-none",
                          isSelected
                            ? "bg-[var(--niti-surface-elevated)] text-[var(--niti-text-primary)]"
                            : "bg-[var(--niti-surface)] text-[var(--niti-text-secondary)] hover:bg-[var(--niti-surface-hover)] hover:text-[var(--niti-text-primary)]",
                        )}
                      >
                        <p className="font-mono-tabular text-[10px] text-[var(--niti-text-tertiary)]">
                          {gate.category}
                        </p>
                        <p className="mt-0.5 text-xs font-medium">
                          {gate.code}. {gate.title}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between bg-[var(--niti-canvas)] px-5 py-4 text-xs">
                <div>
                  <p className="leading-relaxed text-[var(--niti-text-secondary)]">
                    {activeGate.trigger}
                  </p>
                  <pre className="font-mono-tabular mt-3 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] p-3 text-[11px] leading-relaxed text-[var(--niti-text-primary)]">
                    {activeGate.payloadPreview}
                  </pre>
                </div>
                <p className="font-mono-tabular mt-3 border-t border-[var(--niti-hairline)] pt-2.5 text-[11px] text-[var(--niti-verified-text)]">
                  Safeguard: {activeGate.safeguard}
                </p>
              </div>
            </SpotlightCard>
          </>
        ) : (
          <>
            {/* Pending Gate Selector Strip */}
            <div
              role="listbox"
              aria-label="Pending approval items"
              className="flex flex-col gap-2"
            >
              {items.map((item) => {
                const isSelected = item.id === selected.id;
                const cat = classifyTool(item.tool_name);

                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => setSelectedId(item.id)}
                    className={cn(
                      "relative flex w-full cursor-pointer flex-col gap-1.5 rounded-[var(--radius-lg)] border p-3.5 text-left transition-colors duration-150",
                      "focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none",
                      isSelected
                        ? "border-[var(--niti-hairline-strong)] text-[var(--niti-text-primary)]"
                        : "border-[var(--niti-hairline)] bg-[var(--niti-surface)] text-[var(--niti-text-secondary)] hover:bg-[var(--niti-surface-hover)]",
                    )}
                  >
                    {isSelected ? (
                      <motion.span
                        layoutId="approval-active-card"
                        transition={snappySpring}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[var(--radius-lg)] bg-[var(--niti-surface-elevated)] shadow-[var(--niti-specular-top)]"
                      >
                        <span className="absolute top-3 bottom-3 left-0 w-[2.5px] rounded-full bg-[var(--niti-highlight-amber)]" />
                      </motion.span>
                    ) : null}

                    <div className="relative z-[1] flex items-center justify-between gap-2">
                      <Badge tone={cat.tone} dot>
                        {cat.label}
                      </Badge>
                      <span className="font-mono-tabular text-[10px] text-[var(--niti-text-tertiary)]">
                        #{item.id}
                      </span>
                    </div>

                    <p className="relative z-[1] text-xs leading-relaxed text-[var(--niti-text-primary)]">
                      {item.description}
                    </p>

                    <span className="font-mono-tabular relative z-[1] text-[10px] tracking-[0.04em] uppercase text-[var(--niti-text-tertiary)]">
                      {cat.risk} · Awaiting signature
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Executive Authorization Slip fills remaining vertical height */}
            <SpotlightCard
              registrationTicks
              className="flex flex-1 flex-col justify-between overflow-hidden"
            >
              <div className="flex flex-col">
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--niti-hairline)] px-5 py-4">
                  <div>
                    <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                      Executive Authorization Slip
                    </p>
                    <h2 className="font-mono-tabular mt-1 text-base font-medium text-[var(--niti-text-primary)]">
                      {selected.tool_name}
                    </h2>
                  </div>
                  <Badge tone={activeCategory.tone} mono dot>
                    {activeCategory.risk}
                  </Badge>
                </header>

                <div className="flex flex-col gap-4 px-5 py-4">
                  <div className="grid grid-cols-2 gap-3 border-b border-[var(--niti-hairline)] pb-4 text-xs">
                    <div>
                      <p className="font-mono-tabular text-[10px] tracking-[0.04em] uppercase text-[var(--niti-text-tertiary)]">
                        Gate Reference
                      </p>
                      <p className="font-mono-tabular mt-1 text-[var(--niti-text-primary)]">
                        {selected.id}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono-tabular text-[10px] tracking-[0.04em] uppercase text-[var(--niti-text-tertiary)]">
                        Control Classification
                      </p>
                      <p className="mt-1 text-[var(--niti-text-primary)]">
                        {activeCategory.label}
                      </p>
                    </div>
                  </div>

                  <div>
                    {selected.tool_name === "outbox.queue_email" &&
                    typeof selected.arguments.to === "string" &&
                    typeof selected.arguments.subject === "string" &&
                    typeof selected.arguments.body === "string" ? (
                      <div className="mb-3 rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3.5">
                        <h3 className="break-words text-sm font-semibold text-[var(--niti-text-primary)]">
                          {selected.arguments.subject || "Email draft"}
                        </h3>
                        <p className="mt-1 break-words text-xs text-[var(--niti-text-secondary)]">
                          <span className="text-[var(--niti-text-tertiary)]">
                            To:{" "}
                          </span>
                          {selected.arguments.to}
                        </p>
                        <p className="mt-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-[var(--niti-text-primary)]">
                          {selected.arguments.body}
                        </p>
                      </div>
                    ) : null}

                    <p className="font-mono-tabular mb-1.5 text-[10px] tracking-[0.04em] uppercase text-[var(--niti-text-tertiary)]">
                      Payload Inspection
                    </p>
                    <pre className="font-mono-tabular max-h-56 overflow-auto rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3.5 text-xs leading-relaxed text-[var(--niti-text-primary)]">
                      {JSON.stringify(selected.arguments, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>

              <footer className="mt-auto flex flex-col gap-3 border-t border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-5 py-3">
                {authManaged && !authUnlocked ? (
                  <form
                    onSubmit={(e) => void handlePinSubmit(e)}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] px-3 py-2"
                  >
                    <div className="flex items-center gap-2 text-xs text-[var(--niti-approval-text)]">
                      <KeyRound size={13} strokeWidth={1.5} aria-hidden="true" />
                      <span>
                        {pinConfigured
                          ? "Unlock Partner Desk with PIN"
                          : "Set a 4–8 digit Partner PIN to authorize"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        ref={pinInputRef}
                        type="password"
                        inputMode="numeric"
                        maxLength={8}
                        value={pinInput}
                        onChange={(e) => setPinInput(e.target.value)}
                        placeholder="PIN"
                        aria-label="Partner PIN"
                        className="font-mono-tabular h-7 w-24 rounded-[var(--radius-sm)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-canvas)] px-2 text-xs text-[var(--niti-text-primary)] focus:outline-none"
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        disabled={pinBusy}
                      >
                        {pinConfigured ? "Unlock" : "Set PIN"}
                      </Button>
                    </div>
                    {pinError ? (
                      <p role="alert" className="w-full text-[11px] text-[var(--niti-alert-text)]">
                        {pinError}
                      </p>
                    ) : null}
                  </form>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[11px] text-[var(--niti-text-tertiary)]">
                    <span>Shortcuts:</span>
                    <Kbd>A</Kbd>
                    <span>Accept</span>
                    <Kbd>R</Kbd>
                    <span>Decline</span>
                    {authManaged && authUnlocked && onLock ? (
                      <button
                        type="button"
                        onClick={() => void onLock()}
                        className="ml-2 cursor-pointer text-[11px] underline opacity-80 hover:opacity-100"
                      >
                        Lock desk
                      </button>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={!authUnlocked}
                      onClick={() => {
                        if (selected.payload_sha256) {
                          onResolve(
                            selected.id,
                            "reject",
                            selected.payload_sha256,
                          );
                        } else {
                          onResolve(selected.id, "reject");
                        }
                      }}
                    >
                      <span>Reject</span>
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!authUnlocked}
                      onClick={() => {
                        if (selected.payload_sha256) {
                          onResolve(
                            selected.id,
                            "approve",
                            selected.payload_sha256,
                          );
                        } else {
                          onResolve(selected.id, "approve");
                        }
                      }}
                    >
                      <span>
                        {selected.tool_name === "outbox.queue_email"
                          ? "Approve and queue"
                          : "Approve"}
                      </span>
                    </Button>
                  </div>
                </div>
              </footer>
            </SpotlightCard>
          </>
        )}
      </div>

      {/* Right Column: Permanent Firm Governance & Policy Rail (Matched Height) */}
      <SpotlightCard
        registrationTicks
        aria-label="Firm Governance and Policy Rail"
        className="flex h-full flex-col justify-between gap-4 px-5 py-4"
      >
        <div>
          <header className="border-b border-[var(--niti-hairline)] pb-3">
            <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-highlight-cobalt)]">
              Firm Governance &amp; Policy Rail
            </p>
            <h2 className="mt-1 text-sm font-medium text-[var(--niti-text-primary)]">
              Deterministic Sign-Off Controls
            </h2>
          </header>

          <div className="mt-4 flex flex-col gap-3">
            {POLICY_RULES.map((rule) => {
              const Icon = rule.icon;
              return (
                <div
                  key={rule.id}
                  className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-xs font-medium text-[var(--niti-text-primary)]">
                      <Icon size={13} strokeWidth={1.5} aria-hidden="true" />
                      <span>{rule.title}</span>
                    </span>
                    <Badge tone={rule.tone} mono>
                      {rule.badge}
                    </Badge>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-[var(--niti-text-secondary)]">
                    {rule.body}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="mt-auto flex flex-col gap-3">
          {/* Session Authorization Summary */}
          <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3.5 text-[11px]">
            <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
              Session Authorization Summary
            </p>
            <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-2 py-2">
                <p className="font-mono-tabular text-sm font-semibold text-[var(--niti-text-primary)]">
                  3
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--niti-text-tertiary)]">
                  Rules active
                </p>
              </div>
              <div className="rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-2 py-2">
                <p className="font-mono-tabular text-sm font-semibold text-[var(--niti-text-primary)]">
                  {items.length}
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--niti-text-tertiary)]">
                  Gated queue
                </p>
              </div>
              <div className="rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-2 py-2">
                <p className="font-mono-tabular text-sm font-semibold text-[var(--niti-verified-text)]">
                  Local
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--niti-text-tertiary)]">
                  Outbox mode
                </p>
              </div>
            </div>
          </div>

          <footer className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3.5 py-3 text-[11px]">
            <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
              Desk Shortcut Reference
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[var(--niti-text-secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <Kbd>A</Kbd>
                <span>Accept gate</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Kbd>R</Kbd>
                <span>Decline gate</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Kbd>Ctrl K</Kbd>
                <span>Palette</span>
              </span>
            </div>
          </footer>
        </div>
      </SpotlightCard>
    </div>
  );
}
