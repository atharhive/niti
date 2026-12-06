import { useEffect, useMemo, useState } from "react";
import type { StepEvent } from "../../lib/api";
import type { CubeAgentState } from "./types";

export interface UseCubeAgentStateOptions {
  busy: boolean;
  approvalsCount: number;
  events: readonly StepEvent[];
  notice?: string;
  tallyOpening?: boolean;
}

export interface CubeAgentStatus {
  state: CubeAgentState;
  paused: boolean;
}

function readDocumentHidden(): boolean {
  if (typeof document === "undefined") return false;
  return document.visibilityState === "hidden";
}

export function deriveCubeAgentState({
  busy,
  approvalsCount,
  events,
  notice = "",
  tallyOpening = false,
}: UseCubeAgentStateOptions): CubeAgentState {
  const latestEvent = events.length > 0 ? events[events.length - 1] : null;

  if (approvalsCount > 0) {
    return "approval";
  }

  if (busy && latestEvent?.kind === "approval_required") {
    return "approval";
  }

  if (busy || tallyOpening) {
    return "working";
  }

  if (notice.trim().length > 0 || latestEvent?.kind === "error") {
    return "error";
  }

  if (latestEvent?.kind === "job_done") {
    return "verified";
  }

  return "idle";
}

export function useCubeAgentState(
  options: UseCubeAgentStateOptions,
): CubeAgentStatus {
  const [paused, setPaused] = useState<boolean>(() => readDocumentHidden());

  useEffect(() => {
    if (typeof document === "undefined") return;

    function handleVisibilityChange() {
      setPaused(readDocumentHidden());
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const state = useMemo(
    () =>
      deriveCubeAgentState({
        busy: options.busy,
        approvalsCount: options.approvalsCount,
        events: options.events,
        notice: options.notice,
        tallyOpening: options.tallyOpening,
      }),
    [
      options.busy,
      options.approvalsCount,
      options.events,
      options.notice,
      options.tallyOpening,
    ],
  );

  return { state, paused };
}
