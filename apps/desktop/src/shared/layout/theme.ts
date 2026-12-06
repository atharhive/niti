export type ThemeMode = "obsidian" | "stone";

export const THEME_STORAGE_KEY = "niti-theme";

export function readStoredTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "stone" ? "stone" : "obsidian";
  } catch {
    return "obsidian";
  }
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors in restricted WebViews
  }
}
