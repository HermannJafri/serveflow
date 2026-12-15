import type { ThemePreference } from "@/types/theme";

export const THEME_STORAGE_KEY = "dashboard-theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

export function readTheme(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "dark" || saved === "system") return saved;
  } catch {
    // Storage may be unavailable in private browsing.
  }
  return "light";
}

// Synchronous head script. The server cannot read a browser preference.
export const THEME_BOOT_SCRIPT = `(() => {
  try {
    const saved = localStorage.getItem("${THEME_STORAGE_KEY}");
    const dark = saved === "dark" || (saved === "system" && matchMedia("${DARK_QUERY}").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  } catch {}
})();`;
