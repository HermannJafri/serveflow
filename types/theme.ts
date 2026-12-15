/** The legacy palette key remains available to existing theme consumers. */
export type ThemeMode = "light" | "dark" | "jiffit";
export type ThemePreference = Exclude<ThemeMode, "jiffit"> | "system";
