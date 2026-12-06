interface TauriInternals {
  invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}

interface TauriWindow extends Window {
  __TAURI_INTERNALS__?: TauriInternals;
}

function getTauriInvoke(): TauriInternals["invoke"] | null {
  if (typeof window === "undefined") return null;
  const invoke = (window as TauriWindow).__TAURI_INTERNALS__?.invoke;
  return typeof invoke === "function" ? invoke : null;
}

export function isTauriRuntime(): boolean {
  return getTauriInvoke() !== null;
}

async function safeWindowInvoke(cmd: string): Promise<void> {
  const invoke = getTauriInvoke();
  if (!invoke) return;
  try {
    await invoke(cmd, { label: "main" });
  } catch {
    // Degrade gracefully when capability or runtime window API is unavailable
  }
}

export function minimizeWindow(): Promise<void> {
  return safeWindowInvoke("plugin:window|minimize");
}

export function toggleMaximizeWindow(): Promise<void> {
  return safeWindowInvoke("plugin:window|toggle_maximize");
}

export function closeWindow(): Promise<void> {
  return safeWindowInvoke("plugin:window|close");
}
