"use client";

import { AMBER, BLUE, GREEN, PURPLE } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";

/** Series colours for the active theme, the same steps the report charts use. */
export function useChartColors() {
  const mode = useThemeStore((s) => s.mode);
  return {
    primary: mode === "dark" ? PURPLE[300] : PURPLE[800],
    secondary: mode === "light" ? BLUE[600] : BLUE[400],
    accent: mode === "dark" ? AMBER[300] : mode === "jiffit" ? AMBER[400] : AMBER[500],
    good: mode === "dark" ? GREEN[400] : GREEN[600],
  };
}
