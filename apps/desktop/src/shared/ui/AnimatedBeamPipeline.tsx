import {
  Cpu,
  FileSpreadsheet,
  FileText,
  Landmark,
  Mail,
  ShieldCheck,
  UserCheck,
  type LucideIcon,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "./cn";

interface PipelineNode {
  id: string;
  label: string;
  sub: string;
  icon: LucideIcon;
  yPct: number;
  pathD: string;
  delay: number;
}

const INPUT_NODES: readonly PipelineNode[] = [
  {
    id: "form16",
    label: "Form 16 PDF",
    sub: "TDS & Salary",
    icon: FileText,
    yPct: 14,
    pathD: "M 190 44 C 295 44, 305 160, 410 160",
    delay: 0,
  },
  {
    id: "ais",
    label: "AIS / TIS",
    sub: "ITD Reporting",
    icon: FileText,
    yPct: 38,
    pathD: "M 190 120 C 295 120, 305 160, 410 160",
    delay: 0.35,
  },
  {
    id: "bank",
    label: "Bank Statement",
    sub: "Savings Interest",
    icon: Landmark,
    yPct: 62,
    pathD: "M 190 200 C 295 200, 305 160, 410 160",
    delay: 0.7,
  },
  {
    id: "maildir",
    label: "Client Maildir",
    sub: "Local Notes",
    icon: Mail,
    yPct: 86,
    pathD: "M 190 276 C 295 276, 305 160, 410 160",
    delay: 1.05,
  },
];

const OUTPUT_NODES: readonly PipelineNode[] = [
  {
    id: "excel",
    label: "Computation .xlsx",
    sub: "Old vs. New Regime",
    icon: FileSpreadsheet,
    yPct: 22,
    pathD: "M 410 160 C 515 160, 525 70, 630 70",
    delay: 0.45,
  },
  {
    id: "approval",
    label: "Partner Approval",
    sub: "HITL Sign-Off",
    icon: UserCheck,
    yPct: 50,
    pathD: "M 410 160 C 515 160, 525 160, 630 160",
    delay: 0.8,
  },
  {
    id: "audit",
    label: "SHA-256 Audit",
    sub: "Verified Ledger",
    icon: ShieldCheck,
    yPct: 78,
    pathD: "M 410 160 C 515 160, 525 250, 630 250",
    delay: 1.15,
  },
];

function NodePill({
  node,
  tone,
}: {
  node: PipelineNode;
  tone: "input" | "output";
}) {
  const Icon = node.icon;
  return (
    <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--niti-hairline-strong)] bg-[var(--niti-surface-elevated)] px-3 py-2 shadow-[var(--niti-specular-top)]">
      <Icon
        size={14}
        strokeWidth={1.5}
        aria-hidden="true"
        className={cn(
          "shrink-0",
          tone === "input"
            ? "text-[var(--niti-highlight-cobalt)]"
            : "text-[var(--niti-highlight-emerald)]",
        )}
      />
      <div className="min-w-0">
        <p className="truncate text-xs font-medium text-[var(--niti-text-primary)]">
          {node.label}
        </p>
        <p className="font-mono-tabular truncate text-[10px] text-[var(--niti-text-tertiary)]">
          {node.sub}
        </p>
      </div>
    </div>
  );
}

export function AnimatedBeamPipeline({ className }: { className?: string }) {
  const prefersReducedMotion = useReducedMotion();
  const allPaths = [...INPUT_NODES, ...OUTPUT_NODES];

  return (
    <div
      role="region"
      aria-label="Niti local document pipeline"
      className={cn(
        "relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--niti-hairline)] bg-[var(--niti-surface)] p-5 shadow-[var(--niti-specular-top)] sm:p-6",
        className,
      )}
    >
      {/* Desktop SVG + Positioned Nodes */}
      <div className="relative hidden h-[320px] w-full md:block">
        <svg
          aria-hidden="true"
          viewBox="0 0 820 320"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {allPaths.map((node, idx) => {
            const isInput = idx < INPUT_NODES.length;
            return (
              <g key={node.id}>
                <path
                  d={node.pathD}
                  fill="none"
                  stroke="var(--niti-hairline-strong)"
                  strokeWidth="1.25"
                />
                {!prefersReducedMotion ? (
                  <motion.path
                    d={node.pathD}
                    fill="none"
                    stroke={
                      isInput
                        ? "var(--niti-highlight-cobalt)"
                        : "var(--niti-highlight-emerald)"
                    }
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeDasharray="36 220"
                    initial={{ strokeDashoffset: 256, opacity: 0.85 }}
                    animate={{ strokeDashoffset: 0, opacity: 0.85 }}
                    transition={{
                      duration: 2.4,
                      repeat: Infinity,
                      ease: "linear",
                      delay: node.delay,
                    }}
                  />
                ) : null}
              </g>
            );
          })}
        </svg>

        {/* Left 4 Source Nodes */}
        <div className="absolute top-0 bottom-0 left-0 flex w-[210px] flex-col justify-between py-2">
          {INPUT_NODES.map((node) => (
            <NodePill key={node.id} node={node} tone="input" />
          ))}
        </div>

        {/* Center Local Engine Node */}
        <div className="absolute top-1/2 left-1/2 z-[2] -translate-x-1/2 -translate-y-1/2">
          <div className="flex flex-col items-center gap-2 rounded-2xl border border-[var(--niti-highlight-cobalt-border)] bg-[var(--niti-surface-elevated)] px-5 py-4 text-center shadow-[var(--niti-specular-top),var(--niti-shadow-elevated)]">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--niti-highlight-cobalt-border)] bg-[var(--niti-highlight-cobalt-soft)] text-[var(--niti-highlight-cobalt)]">
              <Cpu size={18} strokeWidth={1.5} aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold text-[var(--niti-text-primary)]">
                Niti Local Engine
              </p>
              <p className="font-mono-tabular mt-0.5 text-[10px] text-[var(--niti-text-tertiary)]">
                Python + Local Ollama
              </p>
            </div>
          </div>
        </div>

        {/* Right 3 Verified Output Nodes */}
        <div className="absolute top-0 right-0 bottom-0 flex w-[210px] flex-col justify-around py-4">
          {OUTPUT_NODES.map((node) => (
            <NodePill key={node.id} node={node} tone="output" />
          ))}
        </div>
      </div>

      {/* Compact Vertical Mobile Layout */}
      <div className="flex flex-col gap-4 md:hidden">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {INPUT_NODES.map((node) => (
            <NodePill key={node.id} node={node} tone="input" />
          ))}
        </div>

        <div className="flex justify-center">
          <div className="flex items-center gap-2.5 rounded-xl border border-[var(--niti-highlight-cobalt-border)] bg-[var(--niti-surface-elevated)] px-4 py-2.5">
            <Cpu
              size={16}
              strokeWidth={1.5}
              aria-hidden="true"
              className="text-[var(--niti-highlight-cobalt)]"
            />
            <span className="text-xs font-semibold text-[var(--niti-text-primary)]">
              Niti Local Engine
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {OUTPUT_NODES.map((node) => (
            <NodePill key={node.id} node={node} tone="output" />
          ))}
        </div>
      </div>
    </div>
  );
}
