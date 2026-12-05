/**
 * Typed client for the Python sidecar (localhost only).
 */

const BASE = "http://127.0.0.1:8642";

export interface StatusInfo {
  online: boolean;
  outbox_pending: number;
  model: string;
}

export interface Recommendation {
  hardware: {
    gpu_model: string | null;
    total_ram_gb: number;
    vram_gb: number | null;
  };
  recommendation: {
    tier_id: string;
    text_model: string;
    vision_model: string | null;
    label: string;
    warning: string | null;
  };
}

export interface StepEvent {
  kind: string;
  step: number;
  title: string;
  detail: string | null;
  ts: string;
}

export interface JobState {
  id: string;
  status: string;
  events: StepEvent[];
  outcome: { status: string; summary: string; steps_used: number } | null;
}

export interface PendingApproval {
  id: string;
  tool_name: string;
  description: string;
  arguments: Record<string, unknown>;
}

export interface AuditInfo {
  entries: { seq: number; action: string; detail: string; ts: string }[];
  verified: boolean;
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}${path}`);
  if (!response.ok) throw new Error(`${path} -> ${response.status}`);
  return (await response.json()) as T;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path} -> ${response.status}`);
  return (await response.json()) as T;
}

export const api = {
  sample: () => post<StepEvent[]>("/sample-run", {}),
  health: () => get<{ status: string }>("/health"),
  status: () => get<StatusInfo>("/status"),
  recommendation: () => get<Recommendation>("/models/recommend"),
  command: (instruction: string, clientId: string | null) =>
    post<{ job_id: string }>("/command", { instruction, client_id: clientId, wait: false }),
  job: (id: string) => get<JobState>(`/jobs/${id}`),
  approvals: () => get<PendingApproval[]>("/approvals/pending"),
  resolveApproval: (id: string, decision: "approve" | "edit" | "reject", args?: Record<string, unknown>) =>
    post<{ resolved: string }>(`/approvals/${id}/resolve`, { decision, args: args ?? null }),
  outbox: () => get<Record<string, number>>("/outbox"),
  flushOutbox: () => post<{ sent: number; offline: boolean }>("/outbox/flush", {}),
  audit: () => get<AuditInfo>("/audit"),
  clients: () =>
    get<{
      tracker: { client_id: string; status: string; pending_items: string[] }[];
      outbox: Record<string, number>;
    }>("/clients"),
};
