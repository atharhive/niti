/**
 * Typed client for the Python sidecar (localhost only).
 * All HTTP requests flow through `request()` so Layer-1 session tokens and
 * Layer-2 Partner PIN approval tokens apply uniformly across every component.
 */

const BASE = "http://127.0.0.1:8642";

export const SIDECAR_BASE_URL = BASE;

export interface StatusInfo {
  online: boolean;
  network_mode?: "air_gapped" | "outbound_permitted";
  outbound_permitted?: boolean;
  outbox_pending: number;
  model: string;
}

export interface AuthStatus {
  pin_configured: boolean;
  unlocked: boolean;
  approval_expires_at: string | null;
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

export type StepProvenance =
  | "deterministic_math"
  | "deterministic_tool"
  | "ai_summary_grounded"
  | "ai_summary_unverified"
  | "system";

export interface StepEvent {
  kind: string;
  step: number;
  title: string;
  detail: string | null;
  ts: string;
  provenance?: StepProvenance | null;
  ungrounded_figures?: string[];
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
  payload_sha256?: string;
  created_at?: string;
  expires_at?: string | null;
}

export interface AuditInfo {
  entries: { seq: number; action: string; detail: string; ts: string }[];
  verified: boolean;
}

let sessionToken: string | null = null;
let approvalToken: string | null = null;
let bootstrapPromise: Promise<string | null> | null = null;

interface TauriInternalsWindow extends Window {
  __TAURI_INTERNALS__?: {
    invoke: <T>(cmd: string) => Promise<T>;
  };
}

export function getSessionToken(): string | null {
  return sessionToken;
}

export function getApprovalToken(): string | null {
  return approvalToken;
}

export function clearApprovalToken(): void {
  approvalToken = null;
}

export async function ensureSessionToken(): Promise<string | null> {
  if (sessionToken) return sessionToken;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    try {
      const win = typeof window !== "undefined" ? (window as TauriInternalsWindow) : null;
      if (win?.__TAURI_INTERNALS__?.invoke) {
        sessionToken = await win.__TAURI_INTERNALS__.invoke<string>("get_session_token");
        return sessionToken;
      }
      const res = await fetch(`${BASE}/auth/bootstrap`, { method: "POST" });
      if (res.ok) {
        const data = (await res.json()) as { session_token?: string };
        if (typeof data.session_token === "string") {
          sessionToken = data.session_token;
          return sessionToken;
        }
      }
    } catch {
      // Sidecar offline; caller handles network failure cleanly.
    } finally {
      bootstrapPromise = null;
    }
    return null;
  })();

  return bootstrapPromise;
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await ensureSessionToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("X-Niti-Session-Token", token);
  if (approvalToken) headers.set("X-Niti-Approval-Token", approvalToken);
  return fetch(`${BASE}${path}`, { ...init, headers });
}

async function get<T>(path: string): Promise<T> {
  const response = await request(path);
  if (!response.ok) throw new Error(`${path} -> ${response.status}`);
  return (await response.json()) as T;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errBody = (await response.json().catch(() => null)) as { detail?: string } | null;
    const message =
      typeof errBody?.detail === "string"
        ? errBody.detail
        : `${path} -> ${response.status}`;
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export interface ClientProfileRecord {
  client_id: string;
  display_name: string;
  pan: string | null;
}

export interface ClientDocumentRecord {
  id?: number;
  client_id: string;
  doc_type: "form16" | "ais" | "bank";
  filename: string;
  sha256: string;
  uploaded_at?: string;
}

export const api = {
  sample: () => post<StepEvent[]>("/sample-run", {}),
  sampleWorkbookUrl: () =>
    sessionToken
      ? `${BASE}/sample-workbook?session_token=${encodeURIComponent(sessionToken)}`
      : `${BASE}/sample-workbook`,
  clientWorkbookUrl: (clientId: string) =>
    sessionToken
      ? `${BASE}/clients/${encodeURIComponent(clientId)}/workbook?session_token=${encodeURIComponent(sessionToken)}`
      : `${BASE}/clients/${encodeURIComponent(clientId)}/workbook`,
  clientTallyXmlUrl: (clientId: string) =>
    sessionToken
      ? `${BASE}/clients/${encodeURIComponent(clientId)}/tally-xml?session_token=${encodeURIComponent(sessionToken)}`
      : `${BASE}/clients/${encodeURIComponent(clientId)}/tally-xml`,
  health: () => get<{ status: string }>("/health"),
  status: () => get<StatusInfo>("/status"),
  authStatus: () => get<AuthStatus>("/auth/status"),
  setupPin: async (pin: string) => {
    const data = await post<{ approval_token: string; expires_at: string }>(
      "/auth/setup-pin",
      { pin },
    );
    approvalToken = data.approval_token;
    return data;
  },
  unlockPartner: async (pin: string) => {
    const data = await post<{ approval_token: string; expires_at: string }>(
      "/auth/unlock",
      { pin },
    );
    approvalToken = data.approval_token;
    return data;
  },
  lockPartner: async () => {
    approvalToken = null;
    return post<{ locked: boolean }>("/auth/lock", {});
  },
  recommendation: () => get<Recommendation>("/models/recommend"),
  command: (instruction: string, clientId: string | null) =>
    post<{ job_id: string }>("/command", { instruction, client_id: clientId, wait: false }),
  job: (id: string) => get<JobState>(`/jobs/${id}`),
  approvals: () => get<PendingApproval[]>("/approvals/pending"),
  resolveApproval: (
    id: string,
    decision: "approve" | "edit" | "reject",
    args?: Record<string, unknown>,
    expectedPayloadSha256?: string,
  ) =>
    post<{ resolved: string }>(`/approvals/${id}/resolve`, {
      decision,
      args: args ?? null,
      expected_payload_sha256: expectedPayloadSha256 ?? null,
    }),
  outbox: () => get<Record<string, number>>("/outbox"),
  flushOutbox: () => post<{ sent: number; offline: boolean }>("/outbox/flush", {}),
  audit: () => get<AuditInfo>("/audit"),
  clients: () =>
    get<{
      tracker: { client_id: string; status: string; pending_items: string[] }[];
      profiles?: ClientProfileRecord[];
      outbox: Record<string, number>;
    }>("/clients"),
  createClient: (clientId: string, displayName: string, pan?: string) =>
    post<ClientProfileRecord>("/clients", {
      client_id: clientId,
      display_name: displayName,
      pan: pan?.trim() ? pan.trim().toUpperCase() : null,
    }),
  clientDocuments: (clientId: string) =>
    get<ClientDocumentRecord[]>(`/clients/${encodeURIComponent(clientId)}/documents`),
  uploadClientDocument: async (
    clientId: string,
    docType: "form16" | "ais" | "bank",
    file: File,
    password?: string,
  ): Promise<ClientDocumentRecord> => {
    const qs = new URLSearchParams({ doc_type: docType, filename: file.name });
    const headers: Record<string, string> = {};
    if (password?.trim()) headers["X-Niti-PDF-Password"] = password.trim();
    const response = await request(
      `/clients/${encodeURIComponent(clientId)}/documents?${qs.toString()}`,
      { method: "POST", headers, body: file },
    );
    if (!response.ok) {
      const errBody = (await response.json().catch(() => null)) as { detail?: string } | null;
      throw new Error(errBody?.detail ?? `Upload failed (${response.status})`);
    }
    return (await response.json()) as ClientDocumentRecord;
  },
  requestTallyLedger: (payload: {
    client_id: string;
    ledger_name: string;
    parent_group: string;
    opening_balance: number;
    mode: "xml" | "vision";
    post_to_gateway?: boolean;
  }) =>
    post<{ queued: boolean; tool_name: string; message: string }>(
      "/tally/ledger-request",
      payload,
    ),
  transcribeVoice: async (audio: Blob): Promise<{ text: string }> => {
    const response = await request("/voice/transcribe", {
      method: "POST",
      body: audio,
    });
    if (!response.ok) throw new Error(`Transcription failed (${response.status})`);
    return (await response.json()) as { text: string };
  },
  openTallyLedgerForm: async (): Promise<{ message: string }> => {
    const response = await request("/tally/open-ledger-form", { method: "POST" });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const detail =
        typeof result?.detail === "string"
          ? result.detail
          : `Tally request failed (${response.status}). Ensure the backend is running.`;
      throw new Error(detail);
    }
    if (typeof result?.message !== "string") {
      throw new Error("Niti returned an unexpected response.");
    }
    return { message: result.message };
  },
};
