import {
  FileCheck2,
  Mail,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  RollingNumber,
  SpotlightCard,
} from "../../shared/ui";
import { cn } from "../../shared/ui/cn";

export interface TrackerRow {
  client_id: string;
  status: string;
  pending_items: string[];
}

export interface ClientsProps {
  rows: TrackerRow[];
  onRunSample?: () => void;
  onInspectCommand?: (instruction: string, clientId?: string) => void;
  onCreateClient?: (clientId: string, displayName: string, pan?: string) => Promise<void>;
  onUploadPdf?: (
    clientId: string,
    docType: "form16" | "ais" | "bank",
    file: File,
    password?: string,
  ) => Promise<void>;
  onSelectActiveClient?: (clientId: string) => void;
}

type ClientFilter = "all" | "review" | "discrepancies";

interface ReadinessSlot {
  code: "F16" | "AIS" | "BNK" | "EML";
  label: string;
  tone: "verified" | "approval" | "neutral";
  detail: string;
}

function formatDiscrepancyLabel(item: string): string {
  return item
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function resolveClientMeta(clientId: string): {
  displayName: string;
  regime: string;
} {
  if (/sharma|client_01/i.test(clientId)) {
    return {
      displayName: "Sharma, R.",
      regime: "ITR-1 / 2 · AY 2026-27",
    };
  }
  return {
    displayName: "Individual Return",
    regime: "AY 2026-27 · Local SQLite",
  };
}

function deriveReadinessSlots(row: TrackerRow): readonly ReadinessSlot[] {
  const joined = row.pending_items.join(" ").toLowerCase();
  const hasPending = row.pending_items.length > 0;
  const aisFlagged =
    joined.includes("ais") ||
    joined.includes("interest") ||
    joined.includes("mismatch");
  const bankFlagged = joined.includes("bank");
  const form16Flagged = joined.includes("form16");

  return [
    {
      code: "F16",
      label: "Form 16",
      tone: form16Flagged ? "approval" : "verified",
      detail: form16Flagged ? "Pending verification" : "Parsed",
    },
    {
      code: "AIS",
      label: "Annual Info Statement",
      tone: aisFlagged ? "approval" : "verified",
      detail: aisFlagged ? "Variance detected" : "Reconciled",
    },
    {
      code: "BNK",
      label: "Bank Statement",
      tone: bankFlagged ? "approval" : "verified",
      detail: bankFlagged ? "Pending check" : "Parsed",
    },
    {
      code: "EML",
      label: "Client Confirmation",
      tone: hasPending ? "approval" : "verified",
      detail: hasPending ? "Follow-up needed" : "Cleared",
    },
  ];
}

function isNeedsReview(row: TrackerRow): boolean {
  return (
    /review|draft|pending/i.test(row.status) || row.pending_items.length > 0
  );
}

export function Clients({
  rows,
  onRunSample,
  onInspectCommand,
  onCreateClient,
  onUploadPdf,
  onSelectActiveClient,
}: ClientsProps) {
  const [filter, setFilter] = useState<ClientFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");
  const [newPan, setNewPan] = useState("");
  const [uploadDocType, setUploadDocType] = useState<"form16" | "ais" | "bank">("form16");
  const [uploadPassword, setUploadPassword] = useState("");
  const [clientNotice, setClientNotice] = useState("");

  const reviewCount = useMemo(
    () => rows.filter(isNeedsReview).length,
    [rows],
  );
  const discrepancyCount = useMemo(
    () => rows.reduce((sum, row) => sum + row.pending_items.length, 0),
    [rows],
  );
  const clearedCount = useMemo(
    () => rows.filter((row) => !isNeedsReview(row)).length,
    [rows],
  );
  const readinessRatio =
    rows.length === 0 ? 0 : Math.round((clearedCount / rows.length) * 100);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter === "review" && !isNeedsReview(row)) return false;
      if (filter === "discrepancies" && row.pending_items.length === 0) {
        return false;
      }
      if (!q) return true;
      const meta = resolveClientMeta(row.client_id);
      return (
        row.client_id.toLowerCase().includes(q) ||
        meta.displayName.toLowerCase().includes(q) ||
        row.status.toLowerCase().includes(q) ||
        row.pending_items.some((item) => item.toLowerCase().includes(q))
      );
    });
  }, [filter, query, rows]);

  const activeClient = useMemo(() => {
    if (rows.length === 0) return null;
    return (
      rows.find((row) => row.client_id === selectedClientId) ??
      filteredRows[0] ??
      rows[0] ??
      null
    );
  }, [filteredRows, rows, selectedClientId]);

  const activeMeta = activeClient
    ? resolveClientMeta(activeClient.client_id)
    : null;
  const activeSlots = activeClient ? deriveReadinessSlots(activeClient) : null;

  return (
    <div className="flex flex-col gap-5">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SpotlightCard registrationTicks className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono-tabular flex items-center gap-2 text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[var(--niti-highlight-cobalt)]"
              />
              <span>Tracked Filings</span>
            </p>
            <span className="font-mono-tabular text-[10px] text-[var(--niti-text-tertiary)]">
              FY 2025-26
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display-swiss text-3xl font-light tracking-[-0.03em] text-[var(--niti-text-primary)]">
              <RollingNumber value={rows.length} />
            </p>
            <span className="font-mono-tabular text-[11px] text-[var(--niti-text-secondary)]">
              SQLite records
            </span>
          </div>
        </SpotlightCard>

        <SpotlightCard registrationTicks className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono-tabular flex items-center gap-2 text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[var(--niti-highlight-amber)]"
              />
              <span>CA Review Queue</span>
            </p>
            <span className="font-mono-tabular text-[10px] text-[var(--niti-text-tertiary)]">
              Sign-off
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display-swiss text-3xl font-light tracking-[-0.03em] text-[var(--niti-approval-text)]">
              <RollingNumber value={reviewCount} />
            </p>
            <span className="font-mono-tabular text-[11px] text-[var(--niti-text-secondary)]">
              awaiting CA
            </span>
          </div>
        </SpotlightCard>

        <SpotlightCard registrationTicks className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono-tabular flex items-center gap-2 text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
              <span
                aria-hidden="true"
                className={cn(
                  "h-2 w-2 rounded-full",
                  discrepancyCount > 0
                    ? "bg-[var(--niti-highlight-amber)]"
                    : "bg-[var(--niti-highlight-emerald)]",
                )}
              />
              <span>Open Discrepancies</span>
            </p>
            <span className="font-mono-tabular text-[10px] text-[var(--niti-text-tertiary)]">
              AIS vs F16
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display-swiss text-3xl font-light tracking-[-0.03em] text-[var(--niti-text-primary)]">
              <RollingNumber value={discrepancyCount} />
            </p>
            <span className="font-mono-tabular text-[11px] text-[var(--niti-text-secondary)]">
              variances flagged
            </span>
          </div>
        </SpotlightCard>
      </div>

      {/* FY 2025-26 / AY 2026-27 Filing Readiness Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <span className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
            AY 2026-27 Filing Readiness
          </span>
          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--niti-surface-hover)]">
            <div
              className="h-full rounded-full bg-[var(--niti-highlight-emerald)] transition-all duration-300"
              style={{ width: `${readinessRatio}%` }}
            />
          </div>
          <span className="font-mono-tabular text-[11px] text-[var(--niti-text-primary)]">
            {clearedCount}/{rows.length} cleared ({readinessRatio}%)
          </span>
        </div>

        <div className="font-mono-tabular flex items-center gap-3 text-[10px] text-[var(--niti-text-tertiary)]">
          <span>Deterministic Decimal Checks</span>
          <span aria-hidden="true">·</span>
          <span>Local SHA-256 Sealed Ledger</span>
          {onCreateClient ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowCreate((prev) => !prev)}
            >
              <Plus size={12} strokeWidth={1.5} aria-hidden="true" />
              <span>New Client</span>
            </Button>
          ) : null}
        </div>
      </div>

      {showCreate && onCreateClient ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newId.trim() || !newName.trim()) return;
            void onCreateClient(newId.trim(), newName.trim(), newPan.trim())
              .then(() => {
                setSelectedClientId(newId.trim());
                setClientNotice(`Created client vault for ${newId.trim()}.`);
                setNewId("");
                setNewName("");
                setNewPan("");
                setShowCreate(false);
              })
              .catch((err) => {
                setClientNotice(
                  err instanceof Error ? err.message : "Could not create client.",
                );
              });
          }}
          className="flex flex-wrap items-center gap-2 rounded-[var(--radius-lg)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)] p-3 text-xs"
        >
          <input
            value={newId}
            onChange={(e) => setNewId(e.target.value)}
            placeholder="client_slug (e.g. mehta_2026)"
            aria-label="New client ID"
            className="font-mono-tabular h-8 rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] px-2.5 text-xs text-[var(--niti-text-primary)] focus:outline-none"
          />
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Client name"
            aria-label="New client name"
            className="h-8 flex-1 rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] px-2.5 text-xs text-[var(--niti-text-primary)] focus:outline-none"
          />
          <input
            value={newPan}
            onChange={(e) => setNewPan(e.target.value)}
            placeholder="PAN (optional)"
            aria-label="New client PAN"
            className="font-mono-tabular h-8 w-36 rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] px-2.5 text-xs text-[var(--niti-text-primary)] focus:outline-none"
          />
          <Button type="submit" variant="primary" size="sm">
            Create Vault
          </Button>
        </form>
      ) : null}

      {clientNotice ? (
        <p
          role="status"
          className="rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface)] px-3 py-2 text-xs text-[var(--niti-text-secondary)]"
        >
          {clientNotice}
        </p>
      ) : null}

      {/* Symmetrical Split Master-Detail Command Center */}
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1.35fr_1fr]">
        {/* Left Column: Client Ledger */}
        <div className="flex h-full flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter client filings"
              className="flex items-center gap-1 rounded-full border border-[var(--niti-hairline)] bg-[var(--niti-surface)] p-1"
            >
              {(
                [
                  { id: "all", label: "All" },
                  { id: "review", label: "Needs Review" },
                  { id: "discrepancies", label: "Discrepancies" },
                ] as const
              ).map((pill) => {
                const active = filter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(pill.id)}
                    className={cn(
                      "cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150",
                      active
                        ? "bg-[var(--niti-surface-elevated)] text-[var(--niti-text-primary)] shadow-[var(--niti-specular-top)]"
                        : "text-[var(--niti-text-secondary)] hover:text-[var(--niti-text-primary)]",
                    )}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>

            <div className="flex h-8 w-full items-center gap-2 rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-3 sm:w-56">
              <Search
                size={13}
                strokeWidth={1.5}
                aria-hidden="true"
                className="shrink-0 text-[var(--niti-text-tertiary)]"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search client or item..."
                aria-label="Search clients"
                className="w-full bg-transparent text-xs text-[var(--niti-text-primary)] placeholder:text-[var(--niti-text-tertiary)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-between overflow-hidden rounded-[var(--radius-lg)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] shadow-[var(--niti-specular-top)]">
            {rows.length === 0 ? (
              <div className="flex flex-1 flex-col items-start justify-center gap-4 px-5 py-8">
                <div>
                  <h2 className="text-sm font-medium text-[var(--niti-text-primary)]">
                    No Client Filings Queued
                  </h2>
                  <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--niti-text-secondary)]">
                    Run a client reconciliation or launch the Sharma sample
                    fixture to populate the FY 2025-26 filing matrix and
                    variance queue.
                  </p>
                </div>
                {onRunSample ? (
                  <Button variant="primary" size="sm" onClick={onRunSample}>
                    <Play size={12} strokeWidth={1.5} aria-hidden="true" />
                    <span>Run Sharma sample (no model)</span>
                  </Button>
                ) : null}
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="flex flex-1 items-center justify-center px-4 py-12 text-center text-xs text-[var(--niti-text-secondary)]">
                No tracked filings match your current search or filter.
              </div>
            ) : (
              <div
                role="listbox"
                aria-label="Client filing ledger"
                className="divide-y divide-[var(--niti-hairline)]"
              >
                {filteredRows.map((row) => {
                  const slots = deriveReadinessSlots(row);
                  const needsReview = isNeedsReview(row);
                  const isSelected = activeClient?.client_id === row.client_id;
                  const meta = resolveClientMeta(row.client_id);

                  return (
                    <button
                      key={row.client_id}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => setSelectedClientId(row.client_id)}
                      className={cn(
                        "group relative flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 focus-visible:outline-none",
                        isSelected
                          ? "bg-[var(--niti-surface-elevated)]"
                          : "hover:bg-[var(--niti-surface-hover)] focus-visible:bg-[var(--niti-surface-hover)]",
                      )}
                    >
                      {isSelected ? (
                        <span
                          aria-hidden="true"
                          className="absolute top-2.5 bottom-2.5 left-0 w-[2.5px] rounded-r-full bg-[var(--niti-highlight-cobalt)]"
                        />
                      ) : null}

                      <div className="min-w-[175px]">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tabular text-sm font-medium text-[var(--niti-text-primary)]">
                            {row.client_id}
                          </span>
                          <span className="text-xs text-[var(--niti-text-secondary)]">
                            {meta.displayName}
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <Badge
                            tone={needsReview ? "approval" : "verified"}
                            dot
                          >
                            {row.status}
                          </Badge>
                          <span className="font-mono-tabular text-[10px] text-[var(--niti-text-tertiary)]">
                            FY 2025-26
                          </span>
                        </div>
                      </div>

                      {/* 4-Slot Document Readiness Strip */}
                      <div
                        aria-label="Document readiness"
                        className="flex items-center gap-1"
                      >
                        {slots.map((slot) => (
                          <span
                            key={slot.code}
                            title={`${slot.label}: ${slot.detail}`}
                            className={cn(
                              "font-mono-tabular inline-flex items-center rounded-[var(--radius-xs)] border px-1.5 py-0.5 text-[10px] font-medium",
                              slot.tone === "approval"
                                ? "border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] text-[var(--niti-approval-text)]"
                                : "border-[var(--niti-verified-border)] bg-[var(--niti-verified-soft)] text-[var(--niti-verified-text)]",
                            )}
                          >
                            {slot.code}
                          </span>
                        ))}
                      </div>

                      {/* Discrepancy Summary */}
                      <div className="flex min-w-[135px] flex-wrap items-center justify-end gap-1.5">
                        {row.pending_items.length === 0 ? (
                          <span className="font-mono-tabular text-[11px] text-[var(--niti-verified-text)]">
                            Cleared
                          </span>
                        ) : (
                          row.pending_items.map((item) => (
                            <span
                              key={item}
                              data-discrepancy={item}
                              title={item}
                              className="inline-flex items-center rounded-full border border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] px-2 py-0.5 text-[11px] text-[var(--niti-approval-text)]"
                            >
                              {formatDiscrepancyLabel(item)}
                            </span>
                          ))
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            <footer className="mt-auto flex items-center justify-between border-t border-[var(--niti-hairline)] bg-[var(--niti-surface-elevated)] px-4 py-2.5 text-[11px] text-[var(--niti-text-tertiary)]">
              <span className="font-mono-tabular">
                Showing {filteredRows.length} of {rows.length} tracked filings
              </span>
              <span className="font-mono-tabular">
                Local SQLite Tracker · AY 2026-27
              </span>
            </footer>
          </div>
        </div>

        {/* Right Column: Always-Visible Live Client Dossier Inspector */}
        <SpotlightCard
          registrationTicks
          aria-label={
            activeClient
              ? `Client Dossier: ${activeClient.client_id}`
              : "Client Dossier Preview"
          }
          className="flex h-full flex-col justify-between overflow-hidden"
        >
          {activeClient && activeMeta && activeSlots ? (
            <>
              <div>
                <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--niti-hairline)] px-5 py-4">
                  <div>
                    <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-highlight-cobalt)]">
                      Dossier Inspector
                    </p>
                    <div className="mt-1 flex items-baseline gap-2">
                      <h2 className="font-mono-tabular text-base font-medium text-[var(--niti-text-primary)]">
                        {activeClient.client_id}
                      </h2>
                      <span className="text-xs text-[var(--niti-text-secondary)]">
                        {activeMeta.displayName}
                      </span>
                    </div>
                    <p className="font-mono-tabular mt-0.5 text-[11px] text-[var(--niti-text-tertiary)]">
                      {activeMeta.regime}
                    </p>
                  </div>

                  <Badge
                    tone={isNeedsReview(activeClient) ? "approval" : "verified"}
                    dot
                  >
                    {activeClient.pending_items.length} flagged
                  </Badge>
                </header>

                <div className="flex flex-col gap-4 px-5 py-4 text-xs">
                  <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3">
                    <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                      Working-Paper Summary
                    </p>
                    <p className="mt-1.5 leading-relaxed text-[var(--niti-text-secondary)]">
                      {activeClient.pending_items.length > 0
                        ? `Assessment Year 2026-27 folder holds ${activeClient.pending_items.length} unresolved reconciliation item(s). Confirm AIS interest and Section 80C/80D/80TTA schedules prior to sign-off.`
                        : "Assessment Year 2026-27 folder passed Form 16, AIS/TIS, and bank interest tie-outs cleanly."}
                    </p>
                  </div>

                  <div>
                    <p className="font-mono-tabular mb-2 text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                      Reconciliation Progress Track
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {activeSlots.map((slot) => (
                        <div
                          key={slot.code}
                          className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] px-3 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-tabular font-semibold text-[var(--niti-text-primary)]">
                              {slot.code}
                            </span>
                            <Badge tone={slot.tone} dot>
                              {slot.detail}
                            </Badge>
                          </div>
                          <p className="mt-1 text-[11px] text-[var(--niti-text-secondary)]">
                            {slot.label}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="font-mono-tabular mb-2 text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                      Flagged Variance Cards
                    </p>
                    {activeClient.pending_items.length === 0 ? (
                      <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--niti-verified-border)] bg-[var(--niti-verified-soft)] p-3 text-[var(--niti-verified-text)]">
                        <ShieldCheck
                          size={15}
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <span>
                          Zero open discrepancies. Computation workbook is ready
                          for CA sign-off.
                        </span>
                      </div>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {activeClient.pending_items.map((item) => (
                          <li
                            key={item}
                            className="rounded-[var(--radius-md)] border border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] p-3"
                          >
                            <p className="font-medium text-[var(--niti-approval-text)]">
                              {formatDiscrepancyLabel(item)}
                            </p>
                            <p className="font-mono-tabular mt-1 text-[11px] text-[var(--niti-text-secondary)]">
                              Key: {item} · Verify AIS vs bank interest ledger
                              before filing.
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              <footer className="mt-auto flex flex-col gap-3 border-t border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-5 py-3">
                {onUploadPdf ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-2.5 text-[11px]">
                    <Upload size={12} strokeWidth={1.5} aria-hidden="true" className="text-[var(--niti-text-tertiary)]" />
                    <select
                      aria-label="Document type"
                      value={uploadDocType}
                      onChange={(e) =>
                        setUploadDocType(e.target.value as "form16" | "ais" | "bank")
                      }
                      className="font-mono-tabular h-7 rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-2 text-[11px] text-[var(--niti-text-primary)]"
                    >
                      <option value="form16">Form 16</option>
                      <option value="ais">AIS / 26AS</option>
                      <option value="bank">Bank Statement</option>
                    </select>
                    <input
                      type="password"
                      value={uploadPassword}
                      onChange={(e) => setUploadPassword(e.target.value)}
                      placeholder="PDF password (if locked)"
                      aria-label="Optional PDF password"
                      className="h-7 w-36 rounded-[var(--radius-xs)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-2 text-[11px] text-[var(--niti-text-primary)]"
                    />
                    <label className="inline-flex h-7 cursor-pointer items-center rounded-[var(--radius-xs)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)] px-2.5 text-[11px] font-medium text-[var(--niti-text-primary)] hover:bg-[var(--niti-surface-hover)]">
                      <span>Upload PDF</span>
                      <input
                        type="file"
                        accept="application/pdf,.pdf"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          void onUploadPdf(
                            activeClient.client_id,
                            uploadDocType,
                            file,
                            uploadPassword,
                          )
                            .then(() => {
                              setClientNotice(
                                `Uploaded ${file.name} (${uploadDocType}) to ${activeClient.client_id}.`,
                              );
                              setUploadPassword("");
                            })
                            .catch((err) => {
                              setClientNotice(
                                err instanceof Error ? err.message : "PDF upload failed.",
                              );
                            });
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {onInspectCommand ? (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          onSelectActiveClient?.(activeClient.client_id);
                          onInspectCommand(
                            `Build the draft computation workbook for ${activeClient.client_id}`,
                          );
                        }}
                      >
                        <FileCheck2
                          size={12}
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <span>Open in Workbench</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          onSelectActiveClient?.(activeClient.client_id);
                          onInspectCommand(
                            `Re-run Form 16 and AIS reconciliation for ${activeClient.client_id}`,
                          );
                        }}
                      >
                        <RefreshCw
                          size={12}
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <span>Re-run Reconciliation</span>
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          onSelectActiveClient?.(activeClient.client_id);
                          onInspectCommand(
                            `Draft an approval-gated follow-up email for ${activeClient.client_id}`,
                          );
                        }}
                      >
                        <Mail size={12} strokeWidth={1.5} aria-hidden="true" />
                        <span>Draft Follow-Up Email</span>
                      </Button>
                    </>
                  ) : null}
                  {!onInspectCommand && onRunSample ? (
                    <Button variant="secondary" size="sm" onClick={onRunSample}>
                      Re-run Reconciliation
                    </Button>
                  ) : null}
                </div>
                </div>
              </footer>
            </>
          ) : (
            <div className="flex h-full flex-col justify-between px-5 py-5 text-xs">
              <div>
                <header className="border-b border-[var(--niti-hairline)] pb-3">
                  <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-highlight-cobalt)]">
                    Dossier Inspector
                  </p>
                  <h2 className="mt-1 text-sm font-medium text-[var(--niti-text-primary)]">
                    4-Stage Verification Pipeline
                  </h2>
                  <p className="mt-1 text-[11px] text-[var(--niti-text-secondary)]">
                    FY 2025-26 · Assessment Year 2026-27 Working-Paper Checklist
                  </p>
                </header>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  {[
                    { code: "F16", label: "Employer TDS & Part B" },
                    { code: "AIS", label: "SFT & Interest Match" },
                    { code: "BNK", label: "Savings & FD Passbook" },
                    { code: "EML", label: "Partner Outbox Gate" },
                  ].map((stage) => (
                    <div
                      key={stage.code}
                      className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3"
                    >
                      <span className="font-mono-tabular text-[11px] font-semibold text-[var(--niti-text-primary)]">
                        {stage.code}
                      </span>
                      <p className="mt-1 text-[11px] text-[var(--niti-text-secondary)]">
                        {stage.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <p className="font-mono-tabular mt-4 border-t border-[var(--niti-hairline)] pt-3 text-[11px] text-[var(--niti-text-tertiary)]">
                Select any row on the left or run the Sharma fixture to inspect
                live variances and workbook readiness.
              </p>
            </div>
          )}
        </SpotlightCard>
      </div>
    </div>
  );
}
