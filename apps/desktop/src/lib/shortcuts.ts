import { useEffect, useRef } from "react";

export type ShortcutSection = "feed" | "approvals" | "clients" | "audit";

export const SHORTCUT_CHORDS: Record<ShortcutSection, string> = {
  feed: "G F",
  approvals: "G A",
  clients: "G C",
  audit: "G U",
};

const CHORD_KEY_MAP: Record<string, ShortcutSection> = {
  c: "clients",
  a: "approvals",
  f: "feed",
  u: "audit",
};

const CHORD_TIMEOUT_MS = 900;

export interface UseGlobalShortcutsOptions {
  onCommandBar: () => void;
  onNavigate: (section: ShortcutSection) => void;
  enabled?: boolean;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  return Boolean(
    target.closest('[contenteditable="true"], [contenteditable=""]'),
  );
}

/**
 * Global workstation keyboard shortcuts:
 * - Ctrl+K / Cmd+K: toggle or focus the Command Bar
 * - Two-key navigation chords: G -> F (Feed), G -> A (Approvals),
 *   G -> C (Clients), G -> U (Audit)
 * Automatically ignored when focus is inside form controls or contenteditable.
 */
export function useGlobalShortcuts({
  onCommandBar,
  onNavigate,
  enabled = true,
}: UseGlobalShortcutsOptions): void {
  const chordPendingRef = useRef(false);
  const chordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!enabled) return;

    function clearChord() {
      chordPendingRef.current = false;
      if (chordTimerRef.current !== null) {
        clearTimeout(chordTimerRef.current);
        chordTimerRef.current = null;
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (isEditableTarget(event.target)) {
        clearChord();
        return;
      }

      const key = event.key.toLowerCase();

      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        key === "k"
      ) {
        event.preventDefault();
        clearChord();
        onCommandBar();
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) {
        return;
      }

      if (chordPendingRef.current) {
        const destination = CHORD_KEY_MAP[key];
        clearChord();
        if (destination) {
          event.preventDefault();
          onNavigate(destination);
        }
        return;
      }

      if (key === "g" && !event.shiftKey) {
        chordPendingRef.current = true;
        chordTimerRef.current = setTimeout(() => {
          chordPendingRef.current = false;
          chordTimerRef.current = null;
        }, CHORD_TIMEOUT_MS);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearChord();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [enabled, onCommandBar, onNavigate]);
}
