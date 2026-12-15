import type { ThemeMode } from "@/types";
import { palette } from "./brand";

export { FONT_FAMILY } from "./brand";

/**
 * Thin compatibility layer over the brand tokens in ./brand.ts.
 *
 * These four maps are what the shell reads to paint its large surfaces. They
 * are derived rather than hand-written so the brand palette stays the one
 * place a colour is decided.
 */

export const BODY_BACKGROUNDS: Record<ThemeMode, string> = {
  light: palette("light").canvas,
  dark: palette("dark").canvas,
  jiffit: palette("jiffit").canvas,
};

/**
 * The sidebar is a flat brand surface in every mode — Clean-digo in light and
 * in Jiffit, a near-black violet in dark. Flat, not a gradient: gradients on a
 * tall scrolling rail make the active-item highlight read differently at the
 * top and bottom of the list.
 */
export const SIDEBAR_BACKGROUNDS: Record<ThemeMode, string> = {
  light: palette("light").sidebar,
  dark: palette("dark").sidebar,
  jiffit: palette("jiffit").sidebar,
};

/** Retained name for existing call sites; now a flat surface, not a gradient. */
export const SIDEBAR_GRADIENTS = SIDEBAR_BACKGROUNDS;

export const CONTENT_BACKGROUNDS: Record<ThemeMode, string> = {
  light: palette("light").canvas,
  dark: palette("dark").canvas,
  jiffit: palette("jiffit").canvas,
};

export const THEME_PANEL_BACKGROUNDS: Record<ThemeMode, string> = {
  light: palette("light").sidebar,
  dark: palette("dark").surfaceRaised,
  jiffit: palette("jiffit").sidebar,
};
