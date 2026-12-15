/** Where a customer or a booking came from. The same values the backend files them under. */
export const LEAD_SOURCES = ["DIRECT", "DASHBOARD", "INSTAGRAM", "FACEBOOK", "WHATSAPP", "GOOGLE", "OTHER"] as const;
export type LeadSource = (typeof LEAD_SOURCES)[number];

export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  DIRECT: "Direct",
  DASHBOARD: "Dashboard",
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  WHATSAPP: "WhatsApp",
  GOOGLE: "Google Ads",
  OTHER: "Other",
};

/** antd Tag colours; Direct and Other stay plain so campaigns stand out. */
export const LEAD_SOURCE_COLOR: Record<LeadSource, string | undefined> = {
  DIRECT: undefined,
  DASHBOARD: "blue",
  INSTAGRAM: "magenta",
  FACEBOOK: "geekblue",
  WHATSAPP: "green",
  GOOGLE: "gold",
  OTHER: undefined,
};

export function isLeadSource(value: unknown): value is LeadSource {
  return typeof value === "string" && (LEAD_SOURCES as readonly string[]).includes(value);
}

/** Options for a Select. */
export const LEAD_SOURCE_OPTIONS = LEAD_SOURCES.map((value) => ({ value, label: LEAD_SOURCE_LABEL[value] }));

/** What a person types or picks at the office: the channels they actually work, in the order they use them. */
export const OFFICE_SOURCE_OPTIONS = (["DASHBOARD", "WHATSAPP", "INSTAGRAM", "FACEBOOK", "GOOGLE", "DIRECT", "OTHER"] as const)
  .map((value) => ({ value, label: LEAD_SOURCE_LABEL[value] }));
