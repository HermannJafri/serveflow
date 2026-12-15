import { create } from "zustand";
import { DARK_QUERY, readTheme, THEME_STORAGE_KEY } from "@/lib/theme";
import type { ThemeMode, ThemePreference } from "@/types/theme";

interface ThemeState {
  preference: ThemePreference;
  mode: ThemeMode;
  setPreference: (preference: ThemePreference) => void;
  diwali: boolean;
  setDiwali: (on: boolean) => void;
}

function applyTheme(preference: ThemePreference) {
  const mode = preference === "system"
    ? (window.matchMedia(DARK_QUERY).matches ? "dark" : "light")
    : preference;
  document.documentElement.dataset.theme = mode;
  useThemeStore.setState({ preference, mode });
}

export const useThemeStore = create<ThemeState>()((set) => ({
  preference: "light",
  mode: "light",
  setPreference: (preference) => {
    applyTheme(preference);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // The selected theme still works for this session.
    }
  },
  diwali: false,
  setDiwali: (on) => set({ diwali: on }),
}));

export function syncTheme() {
  applyTheme(readTheme());
  const media = window.matchMedia(DARK_QUERY);
  const systemChanged = () => {
    if (useThemeStore.getState().preference === "system") applyTheme("system");
  };
  const storageChanged = (event: StorageEvent) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) applyTheme(readTheme());
  };
  media.addEventListener("change", systemChanged);
  window.addEventListener("storage", storageChanged);
  return () => {
    media.removeEventListener("change", systemChanged);
    window.removeEventListener("storage", storageChanged);
  };
}
