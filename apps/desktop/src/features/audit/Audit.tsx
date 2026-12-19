import {
  Check,
  ChevronDown,
  Copy,
  FileCheck2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import type { AuditInfo } from "../../lib/api";
import { smoothEase, staggerRow } from "../../shared/motion";
import { Badge, Button, RollingNumber, SpotlightCard } from "../../shared/ui";
import { cn } from "../../shared/ui/cn";

interface EntryWithHash {
  seq: number;
  action: string;
  detail: string;
  ts: string;
  hash?: string;
  prev_hash?: string;
}

function readOptionalHash(
  entry: EntryWithHash,
  key: "hash" | "prev_hash",
): string | null {
  const value = entry[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function truncateHash(hash: string): string {
  if (hash.length <= 20) return hash;
  return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
}

function isDeterministicMathEntry(entry: EntryWithHash): boolean {
  const failed = entry.detail.trim().toLowerCase().startsWith("failed");
  if (failed) return false;
  return (
    entry.action.startsWith("tax.") ||
    entry.action === "excel.build_computation"
  );
}

function formatDetailBlock(detail: string): string {
  const trimmed = detail.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return detail;
    }
  }
  return detail;
}

export function Audit({
  data,
  onVerify,
}: {
  data: AuditInfo | null;
  onVerify: () => void;
}) {
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [sweepKey, setSweepKey] = useState(0);

  const entries: readonly EntryWithHash[] = data?.entries ?? [];
  const verified = data?.verified;
  const lastEntry = entries.length > 0 ? entries[entries.length - 1] : null;
  const headHash = lastEntry ? readOptionalHash(lastEntry, "hash") : null;

  function handleVerifyClick() {
    setSweepKey((k) => k + 1);
    onVerify();
  }

  async function handleCopyHeadHash() {
    if (!headHash) return;
    try {
      await navigator.clipboard.writeText(headHash);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  }

  return (
    <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[1.35fr_1fr]">
      {/* Left Column: Cryptographic Event Chain */}
      <SpotlightCard
        registrationTicks
        aria-label="Cryptographic Event Chain"
        className="flex h-full flex-col overflow-hidden"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--niti-hairline)] px-5 py-3.5">
          <div>
            <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-highlight-emerald)]">
              Cryptographic Event Chain
            </p>
            <h2 className="mt-0.5 text-sm font-medium text-[var(--niti-text-primary)]">
              Append-Only Local Execution Log
            </h2>
          </div>
          <span className="font-mono-tabular text-[11px] text-[var(--niti-text-tertiary)]">
            {entries.length > 0
              ? `#001 to #${String(entries.length).padStart(3, "0")}`
              : "prev_hash -> hash"}
          </span>
        </header>

        <div className="relative flex flex-1 flex-col overflow-hidden p-5">
          {sweepKey > 0 ? (
            <motion.div
              key={sweepKey}
              aria-hidden="true"
              initial={{ top: "0%", opacity: 0.9 }}
              animate={{ top: "100%", opacity: 0 }}
              transition={{ duration: 0.65, ease: smoothEase }}
              className="pointer-events-none absolute right-0 left-0 z-[5] h-10 bg-gradient-to-b from-transparent via-[var(--niti-verified-soft)] to-transparent"
            />
          ) : null}

          {entries.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] px-6 py-10 text-center">
              <FileCheck2
                size={20}
                strokeWidth={1.5}
                aria-hidden="true"
                className="text-[var(--niti-text-tertiary)]"
              />
              <h3 className="mt-3 text-sm font-medium text-[var(--niti-text-primary)]">
                Genesis Block Ready
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--niti-text-secondary)]">
                No actions recorded yet. Every document parse, tax calculation,
                and Tally action seals an append-only SHA-256 entry linking{" "}
                <span className="font-mono-tabular text-[var(--niti-text-primary)]">
                  prev_hash
                </span>{" "}
                to{" "}
                <span className="font-mono-tabular text-[var(--niti-text-primary)]">
                  hash
                </span>
                .
              </p>
            </div>
          ) : (
            <ul className="relative flex flex-col gap-2.5 pl-6">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-4 bottom-4 left-[9px] w-px bg-[var(--niti-hairline-strong)]"
              />

              {entries.map((entry, idx) => {
                const expanded = expandedSeq === entry.seq;
                const entryHash = readOptionalHash(entry, "hash");
                const seqTag = `#${String(entry.seq).padStart(3, "0")}`;

                return (
                  <motion.li
                    key={entry.seq}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={staggerRow(idx, entries.length)}
                    className="relative"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute top-4 -left-[19px] h-[9px] w-[9px] rounded-full border-2 border-[var(--niti-canvas)]",
                        verified === false
                          ? "bg-[var(--niti-alert)]"
                          : "bg-[var(--niti-verified)]",
                      )}
                    />

                    <div className="rounded-[var(--radius-lg)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] shadow-[var(--niti-specular-top)]">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedSeq((prev) =>
                            prev === entry.seq ? null : entry.seq,
                          )
                        }
                        className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[var(--niti-surface-hover)] focus-visible:outline-none"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="font-mono-tabular text-xs font-medium text-[var(--niti-text-tertiary)]">
                            {seqTag}
                          </span>
                          <Badge tone="neutral" mono>
                            {entry.action}
                          </Badge>
                          {isDeterministicMathEntry(entry) ? (
                            <Badge tone="verified" dot mono>
                              Verified Math
                            </Badge>
                          ) : null}
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          {entryHash ? (
                            <span className="font-mono-tabular hidden text-[11px] text-[var(--niti-text-tertiary)] sm:inline">
                              {truncateHash(entryHash)}
                            </span>
                          ) : null}
                          <span className="font-mono-tabular text-[11px] text-[var(--niti-text-secondary)]">
                            {entry.ts}
                          </span>
                          <ChevronDown
                            size={14}
                            strokeWidth={1.5}
                            aria-hidden="true"
                            className={cn(
                              "text-[var(--niti-text-tertiary)] transition-transform duration-150",
                              expanded && "rotate-180",
                            )}
                          />
                        </div>
                      </button>

                      {expanded ? (
                        <div className="border-t border-[var(--niti-hairline)] bg-[var(--niti-surface)] px-4 py-3">
                          <pre className="font-mono-tabular overflow-x-auto text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--niti-text-secondary)]">
                            {formatDetailBlock(entry.detail)}
                          </pre>
                        </div>
                      ) : null}
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </div>
      </SpotlightCard>

      {/* Right Column: Integrity Seal & Compliance Panel */}
      <SpotlightCard
        registrationTicks
        aria-label="Integrity Seal and Compliance Panel"
        className="flex h-full flex-col justify-between gap-4 px-5 py-4"
      >
        <div>
          <header className="border-b border-[var(--niti-hairline)] pb-3">
            <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-highlight-cobalt)]">
              Integrity Seal &amp; Compliance
            </p>
            <h2 className="mt-1 text-sm font-medium text-[var(--niti-text-primary)]">
              SHA-256 Chain Verification
            </h2>
          </header>

          <div className="mt-4 flex flex-col gap-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {verified === false ? (
                    <ShieldAlert
                      size={17}
                      strokeWidth={1.5}
                      aria-hidden="true"
                      className="text-[var(--niti-alert)]"
                    />
                  ) : (
                    <ShieldCheck
                      size={17}
                      strokeWidth={1.5}
                      aria-hidden="true"
                      className={
                        verified === true
                          ? "text-[var(--niti-verified)]"
                          : "text-[var(--niti-text-tertiary)]"
                      }
                    />
                  )}
                  <span className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                    Seal Status
                  </span>
                </div>

                {verified !== undefined ? (
                  <Badge
                    tone={verified ? "verified" : "alert"}
                    dot
                    mono
                  >
                    {verified ? "CHAIN VERIFIED" : "TAMPER DETECTED"}
                  </Badge>
                ) : (
                  <Badge tone="neutral" dot mono>
                    AWAITING SEAL
                  </Badge>
                )}
              </div>

              <div className="mt-3 flex items-baseline justify-between border-t border-[var(--niti-hairline)] pt-2.5">
                <span className="text-xs text-[var(--niti-text-secondary)]">
                  Recorded blocks
                </span>
                <span className="font-mono-tabular text-lg font-medium text-[var(--niti-text-primary)]">
                  <RollingNumber value={entries.length} /> blocks
                </span>
              </div>
            </div>

            <div className="rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-canvas)] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
                    SHA-256 Head Hash
                  </p>
                  <p className="font-mono-tabular mt-1 truncate text-xs text-[var(--niti-text-primary)]">
                    {headHash
                      ? truncateHash(headHash)
                      : "Pending genesis entry"}
                  </p>
                </div>

                {headHash ? (
                  <button
                    type="button"
                    onClick={() => void handleCopyHeadHash()}
                    aria-label="Copy SHA-256 head hash"
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-sm)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] text-[var(--niti-text-secondary)] transition-colors hover:text-[var(--niti-text-primary)]"
                  >
                    {copied ? (
                      <Check
                        size={12}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        className="text-[var(--niti-verified)]"
                      />
                    ) : (
                      <Copy size={12} strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </button>
                ) : null}
              </div>

              <div className="mt-3 border-t border-[var(--niti-hairline)] pt-3">
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={handleVerifyClick}
                >
                  Verify integrity
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* ICAI Working-Paper Retention Notes */}
        <footer className="mt-auto rounded-[var(--radius-md)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] p-3.5 text-[11px]">
          <p className="font-mono-tabular text-[10px] tracking-[0.06em] uppercase text-[var(--niti-text-tertiary)]">
            ICAI Working-Paper Retention
          </p>
          <ul className="mt-2 flex flex-col gap-1.5 text-[var(--niti-text-secondary)]">
            <li>
              · Append-only JSONL hash chain (audit.jsonl) records every PDF
              extract, AIS variance check, approval decision, and Tally action.
            </li>
            <li>
              · Local evidence trail remains air-gapped on firm hardware with
              zero third-party telemetry.
            </li>
          </ul>
        </footer>
      </SpotlightCard>
    </div>
  );
}
