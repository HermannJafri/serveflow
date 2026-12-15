/**
 * Jiffit brand design tokens — the single source of truth for colour in the
 * dashboard.
 *
 * Everything visual derives from here: the AntD theme config
 * (components/providers/app-providers.tsx), the CSS custom properties in
 * styles/dashboard.css, chart palettes, and status colours. Nothing else in
 * the app should invent a hex value.
 *
 * Palette comes from the Jiffit brand book:
 *   Clean-digo    #470066  primary  — deep indigo-violet, the brand anchor
 *   Squeaky Blue  #66ADFF  info     — clean, bright, "spick and span"
 *   Ripe Plum     #803BA3  accent   — the lighter, friendlier purple
 *   Sunny Day     #F0A202  warning  — the pop of contrast
 *
 * Clean-digo is very dark by design. It carries buttons and active states in
 * light mode, but on a dark canvas it disappears, so dark mode steps the
 * primary up the same purple ramp (PURPLE[400]) instead of inventing a
 * different hue. Same brand, readable in both themes.
 */

import type { ThemeMode } from "@/types";

// ── Raw brand colours, exactly as specified in the brand book ──────────────

export const BRAND = {
  cleanDigo: "#470066",
  squeakyBlue: "#66ADFF",
  ripePlum: "#803BA3",
  sunnyDay: "#F0A202",
} as const;

// ── Ramps ─────────────────────────────────────────────────────────────────
// Each ramp is anchored on a real brand colour and extended in both
// directions so surfaces, borders, hovers and text all come from one hue
// family rather than being eyeballed per screen.

/** Anchored on Ripe Plum (500) and Clean-digo (800). */
export const PURPLE = {
  50: "#FAF5FD",
  100: "#F3E8FA",
  200: "#E4CCF3",
  300: "#CFA6E8",
  400: "#B478D6",
  500: BRAND.ripePlum, // #803BA3
  600: "#6B2E8B",
  700: "#592274",
  800: BRAND.cleanDigo, // #470066
  900: "#33004A",
} as const;

/** Anchored on Squeaky Blue (400). */
export const BLUE = {
  50: "#EFF7FF",
  100: "#DBECFF",
  200: "#B8DAFF",
  300: "#8FC5FF",
  400: BRAND.squeakyBlue, // #66ADFF
  500: "#3D91F5",
  600: "#2472D6",
  700: "#1A57A6",
  800: "#133F78",
  900: "#0D2B52",
} as const;

/** Anchored on Sunny Day (400). */
export const AMBER = {
  50: "#FEF8E7",
  100: "#FDEFC4",
  200: "#FBDF89",
  300: "#F7C846",
  400: BRAND.sunnyDay, // #F0A202
  500: "#D18A02",
  600: "#A96D03",
  700: "#825304",
  800: "#5C3B03",
  900: "#3D2702",
} as const;

/** Neutral slate — surfaces, borders, body text. Brand-neutral on purpose. */
export const SLATE = {
  0: "#FFFFFF",
  50: "#F8FAFC",
  100: "#F1F5F9",
  200: "#E2E8F0",
  300: "#CBD5E1",
  400: "#94A3B8",
  500: "#64748B",
  600: "#475569",
  700: "#334155",
  800: "#1E293B",
  900: "#0F172A",
} as const;

/** Dark-mode canvas. Cooled slightly toward the brand violet, not pure grey. */
export const INK = {
  canvas: "#0F1117",
  surface: "#1B1F2A",
  surfaceRaised: "#222735",
  surfaceOverlay: "#2C3342",
  border: "#303747",
  borderSubtle: "#2C3342",
} as const;

export const GREEN = {
  50: "#ECFDF5",
  100: "#D1FAE5",
  300: "#6EE7B7",
  400: "#34D399",
  500: "#10B981",
  600: "#059669",
  700: "#047857",
} as const;

export const RED = {
  50: "#FEF2F2",
  100: "#FEE2E2",
  300: "#FCA5A5",
  400: "#F87171",
  500: "#EF4444",
  600: "#DC2626",
  700: "#B91C1C",
} as const;

// ── Semantic tokens, per theme ────────────────────────────────────────────
// Resolved once here so a component never has to ask "which hex in dark
// mode?" — it asks for a role and gets the right value for the active theme.

export interface SemanticPalette {
  /** Brand primary — filled buttons, active nav, focus rings. */
  primary: string;
  primaryHover: string;
  primaryActive: string;
  /** Tinted primary background (selected rows, soft badges). */
  primarySoft: string;
  primarySoftStrong: string;
  primaryBorder: string;
  /** Primary rendered as text/links, contrast-safe on the page background. */
  primaryText: string;
  /** Foreground that sits on top of a filled primary surface. */
  onPrimary: string;

  info: string;
  success: string;
  warning: string;
  danger: string;

  /** Page canvas behind all content. */
  canvas: string;
  /** Card / table / input background. */
  surface: string;
  /** Modal, drawer, dropdown — one step above surface. */
  surfaceRaised: string;
  /** Subtle fill: table header zebra, disabled fields, empty states. */
  surfaceMuted: string;

  text: string;
  textSecondary: string;
  textMuted: string;
  heading: string;

  border: string;
  borderSubtle: string;

  /** The fixed brand sidebar, both themes. */
  sidebar: string;
  sidebarText: string;
  sidebarTextMuted: string;
  sidebarGroupLabel: string;
  sidebarHover: string;
  sidebarActive: string;
  sidebarActiveText: string;
  sidebarBorder: string;

  /**
   * Table colours are all SOLID (translucent tints pre-flattened onto the
   * surface). Pinned columns and the sticky header are painted over the
   * cells scrolling beneath them, so anything translucent shows that
   * content through.
   */
  tableHeaderBg: string;
  tableHeaderText: string;
  tableRowHover: string;
  tableRowSelected: string;
  tableRowSelectedHover: string;
  tableSortBg: string;
  tableBorder: string;

  shadowCard: string;
  shadowRaised: string;
}

const LIGHT: SemanticPalette = {
  primary: "#087F8C",
  primaryHover: "#076D78",
  primaryActive: "#095663",
  primarySoft: "#EAF8F5",
  primarySoftStrong: "#D5F2EA",
  primaryBorder: "#A2DAD4",
  primaryText: "#076D78",
  onPrimary: "#FFFFFF",

  info: BLUE[600],
  success: GREEN[600],
  warning: AMBER[500],
  danger: RED[600],

  canvas: "#F4F7F6",
  surface: SLATE[0],
  surfaceRaised: SLATE[0],
  surfaceMuted: SLATE[100],

  text: "#172B35",
  textSecondary: "#566B76",
  textMuted: SLATE[500],
  heading: "#172B35",

  border: SLATE[200],
  borderSubtle: SLATE[100],

  sidebar: "#102A35",
  sidebarText: "rgba(255, 255, 255, 0.88)",
  sidebarTextMuted: "rgba(255, 255, 255, 0.70)",
  sidebarGroupLabel: "rgba(255, 255, 255, 0.70)",
  sidebarHover: "rgba(255, 255, 255, 0.08)",
  sidebarActive: "#087F8C",
  sidebarActiveText: "#FFFFFF",
  sidebarBorder: "rgba(255, 255, 255, 0.1)",

  tableHeaderBg: SLATE[50],
  tableHeaderText: SLATE[600],
  tableRowHover: "#F8F5F9", // rgba(71, 0, 102, 0.04) flattened onto white
  tableRowSelected: PURPLE[50],
  tableRowSelectedHover: PURPLE[100],
  tableSortBg: "#FAFAFC",
  tableBorder: "#EEF0F4",

  shadowCard: "0 1px 2px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.06)",
  shadowRaised: "0 10px 28px rgba(15, 23, 42, 0.1)",
};

const DARK: SemanticPalette = {
  // Clean-digo is unreadable on a dark canvas, so dark mode climbs the same
  // purple ramp rather than switching hue.
  // A mid purple between Ripe Plum and PURPLE[400]: light enough to stand off
  // the dark canvas (3.8:1) yet dark enough that white on it passes AA
  // (5.3:1). AntD puts white on the primary in many places (selected dates,
  // checkbox ticks, switch handles, badges), and PURPLE[400] only managed
  // 3.2:1 with white.
  primary: "#24B8A6",
  primaryHover: "#4ACBBA",
  primaryActive: "#23AC9D",
  primarySoft: "#193A3E",
  primarySoftStrong: "#205152",
  primaryBorder: "#285D5D",
  primaryText: "#60DACB",
  onPrimary: "#102A35",

  info: BLUE[400],
  success: GREEN[400],
  warning: AMBER[300],
  danger: RED[400],

  canvas: "#101A22",
  surface: "#14232C",
  surfaceRaised: "#17232D",
  surfaceMuted: "#20323D",

  text: "#EDF5F4",
  textSecondary: "#A4B8BB",
  textMuted: "#97A3B6",
  heading: "#EDF5F4",

  border: "#30434D",
  borderSubtle: INK.borderSubtle,

  sidebar: "#102A35",
  sidebarText: "rgba(255, 255, 255, 0.72)",
  sidebarTextMuted: "rgba(255, 255, 255, 0.65)",
  sidebarGroupLabel: "rgba(255, 255, 255, 0.62)",
  sidebarHover: "rgba(255, 255, 255, 0.07)",
  sidebarActive: "#087F8C",
  sidebarActiveText: "#FFFFFF",
  sidebarBorder: "rgba(255, 255, 255, 0.07)",

  tableHeaderBg: INK.surfaceRaised,
  tableHeaderText: "#BCC6D5",
  // rgba(180, 120, 214, a) flattened onto the #1B1F2A surface.
  tableRowHover: "#282C3B", // a = 0.08
  tableRowSelected: "#342940", // a = 0.14
  tableRowSelectedHover: "#443451", // a = 0.24
  tableSortBg: "#1E2330",
  tableBorder: "#303747",

  shadowCard: "0 1px 2px rgba(0, 0, 0, 0.3), 0 1px 3px rgba(0, 0, 0, 0.24)",
  shadowRaised: "0 10px 28px rgba(0, 0, 0, 0.45)",
};

// Render the same semantic palette in the document head for CSS and portals.
export const themeCss = Object.entries({ light: LIGHT, dark: DARK }).map(([mode, colors]) =>
  `:root[data-theme="${mode}"]{${Object.entries(colors)
  .map(([name, value]) => `--jf-${name.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase())}:${value}`)
  .join(";")}}`).join("");

/**
 * Jiffit mode — the brand book wearing the dashboard.
 *
 * Light and dark are working themes on brand-neutral slate. This one is the
 * brand book itself: Clean-digo carries the chrome, white carries the content
 * ("the white associates with the aspect of cleanliness and originality"),
 * Squeaky Blue is the accent, Sunny Day the pop, and headings run in Sofia
 * Sans Black Italic.
 *
 * Two brand colours cannot be text. The book is explicit — "don't use colour
 * combinations that do not pass accessibility standards" — and measured on
 * white, Squeaky Blue is 2.3:1 and Sunny Day 2.1:1, both far under the 4.5:1 a
 * sentence needs. So each keeps its brand hex where it is a FILL and steps
 * down its own ramp where it is TEXT. The book's own pages do exactly this:
 * dark purple type on the blue and orange panels, never white.
 */
const JIFFIT: SemanticPalette = {
  primary: BRAND.cleanDigo,
  // The book calls Ripe Plum "a lighter, more muted shade of our primary
  // indigo" — so the hover state is a brand colour, not a tint of one.
  primaryHover: BRAND.ripePlum,
  primaryActive: PURPLE[900],
  primarySoft: PURPLE[50],
  primarySoftStrong: PURPLE[100],
  primaryBorder: "rgba(71, 0, 102, 0.22)",
  primaryText: BRAND.cleanDigo, // 14.4:1 on white
  onPrimary: "#FFFFFF", // 14.4:1 on Clean-digo

  // Squeaky Blue and Sunny Day as text would be 2.3:1 and 2.1:1 — these are
  // the same hues carried down their ramps until they can be read.
  info: BLUE[600], // 4.7:1
  success: GREEN[700], // 5.5:1
  warning: AMBER[700], // 6.6:1
  danger: RED[600], // 4.8:1

  // A canvas tinted with Squeaky Blue, so the mode reads as Jiffit at a glance
  // and not as light mode with a purple button.
  canvas: "#F4F7FF",
  surface: "#FFFFFF",
  surfaceRaised: "#FFFFFF",
  surfaceMuted: "#EEF4FF",

  text: "#241033", // 17.5:1 on white — near-black, carrying the plum
  textSecondary: "#5B4A69", // 8.0:1
  textMuted: "#6F5F7D", // 5.8:1
  heading: BRAND.cleanDigo, // headings are brand purple, as in the book

  // Strong enough that an input's edge is findable (3.5:1), which the softer
  // plums were not; the subtle one is for dividers, where that does not apply.
  border: "#9B7EAA",
  borderSubtle: "#E7DCEF",

  sidebar: BRAND.cleanDigo,
  sidebarText: "#EDE4F2", // 11.6:1 on Clean-digo
  sidebarTextMuted: "#C3AECD", // 7.0:1
  sidebarGroupLabel: "#A98FB6", // 5.0:1
  sidebarHover: "rgba(255, 255, 255, 0.10)",
  // Squeaky Blue on Clean-digo is the logo's own pairing (Primary Logo #2) and
  // measures 6.2:1.
  sidebarActive: "rgba(102, 173, 255, 0.20)",
  sidebarActiveText: BRAND.squeakyBlue,
  sidebarBorder: "rgba(255, 255, 255, 0.12)",

  tableHeaderBg: "#EEF4FF",
  tableHeaderText: "#3E2A4D", // 11.6:1 on the header
  // Plum tints pre-flattened onto white — see the note on the type.
  tableRowHover: "#F7F2FB",
  tableRowSelected: "#EFE6F6",
  tableRowSelectedHover: "#E5D7EF",
  tableSortBg: "#FAF6FD",
  tableBorder: "#E7DCEF",

  shadowCard: "0 1px 2px rgba(71, 0, 102, 0.10), 0 1px 3px rgba(71, 0, 102, 0.08)",
  shadowRaised: "0 12px 32px rgba(71, 0, 102, 0.18)",
};

export const PALETTES: Record<ThemeMode, SemanticPalette> = {
  light: LIGHT,
  dark: DARK,
  jiffit: JIFFIT,
};

export function palette(mode: ThemeMode): SemanticPalette {
  return PALETTES[mode];
}

// ── Charts ────────────────────────────────────────────────────────────────
// One categorical sequence, ordered so the first two series — the ones most
// charts actually use — are maximally distinct in both themes and remain
// distinguishable for the common forms of colour blindness.

export const CHART_SERIES: Record<ThemeMode, string[]> = {
  light: [
    PURPLE[800], // Clean-digo
    BLUE[400], // Squeaky Blue
    AMBER[400], // Sunny Day
    GREEN[600],
    PURPLE[400],
    BLUE[700],
    RED[600],
    SLATE[500],
  ],
  dark: [
    PURPLE[300],
    BLUE[400],
    AMBER[300],
    GREEN[400],
    PURPLE[500],
    BLUE[200],
    RED[400],
    SLATE[400],
  ],
  // The brand palette in its own order: the two primaries first, then the two
  // secondaries. A chart segment is a filled shape, not a sentence, so Squeaky
  // Blue and Sunny Day appear here at their real brand values.
  jiffit: [
    BRAND.cleanDigo,
    BRAND.squeakyBlue,
    BRAND.sunnyDay,
    BRAND.ripePlum,
    GREEN[600],
    BLUE[700],
    RED[600],
    PURPLE[300],
  ],
};

export function chartSeries(mode: ThemeMode): string[] {
  return CHART_SERIES[mode];
}

/** Axis, gridline and tooltip chrome for Recharts. */
export function chartChrome(mode: ThemeMode) {
  const p = palette(mode);
  return {
    grid: mode === "dark" ? "rgba(255,255,255,0.07)" : mode === "jiffit" ? "#E2EAFB" : SLATE[100],
    axis: p.textMuted,
    axisLabel: p.textSecondary,
    tooltipBg: p.surfaceRaised,
    tooltipBorder: p.border,
    tooltipText: p.text,
  };
}

// ── Status colours ────────────────────────────────────────────────────────
// Booking / hero / payment states, mapped once so a status reads the same
// everywhere it appears (badge, table cell, chart segment, map pin).

export type StatusTone =
  | "neutral"
  | "pending"
  | "active"
  | "progress"
  | "success"
  | "danger"
  | "muted";

export function statusColor(tone: StatusTone, mode: ThemeMode): string {
  const p = palette(mode);
  switch (tone) {
    case "pending":
      return p.warning;
    case "active":
      return p.info;
    case "progress":
      return mode === "dark" ? PURPLE[300] : mode === "jiffit" ? BRAND.ripePlum : PURPLE[600];
    case "success":
      return p.success;
    case "danger":
      return p.danger;
    case "muted":
      return p.textMuted;
    default:
      return p.textSecondary;
  }
}

export const FONT_FAMILY =
  'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

/**
 * Sofia Sans — the brand book's typeface, used only by Jiffit mode. Regular
 * for body ("maintaining legibility even in a large body of text"), Black
 * Italic for headings. Falls back to the working font if the webfont has not
 * arrived, so nothing depends on the network to stay readable.
 */
export const FONT_FAMILY_BRAND = `"Sofia Sans", ${FONT_FAMILY}`;

export function fontFamily(mode: ThemeMode): string {
  return mode === "jiffit" ? FONT_FAMILY_BRAND : FONT_FAMILY;
}

/** Consistent geometry so every card, input and table agrees. */
export const RADIUS = { sm: 6, md: 10, lg: 14, xl: 18 } as const;
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
