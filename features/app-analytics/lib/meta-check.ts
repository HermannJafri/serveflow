/** What Events Manager shows against what our records say should have reached it. */

export interface MetaMatch {
  /** Events Manager's number as a share of ours (1 = equal); null until both are known. */
  rate: number | null;
  /** Ours minus Meta's: positive means events are missing in Meta. */
  gap: number | null;
  tone: "match" | "close" | "off" | "none";
}

/** Reads what was typed into a box: a whole number of events, or null when empty or not one. */
export function parseCount(text: string): number | null {
  const cleaned = text.replace(/[,\s]/g, "");
  if (!/^\d{1,9}$/.test(cleaned)) return null;
  return Number(cleaned);
}

export function compareWithMeta(expected: number, shown: number | null): MetaMatch {
  if (shown === null || expected <= 0) return { rate: null, gap: shown === null ? null : expected - shown, tone: "none" };
  const rate = shown / expected;
  // Within a few percent is what phones dropping the odd event looks like; beyond that, look closer.
  const tone = rate >= 0.97 && rate <= 1.03 ? "match" : rate >= 0.9 && rate <= 1.1 ? "close" : "off";
  return { rate, gap: expected - shown, tone };
}

/** `IST` days are the dashboard's; `PT` are Meta's (Pacific, which moves with daylight saving). */
export const ZONE_LABEL = { IST: "India days (IST)", PT: "Meta days (Pacific)" } as const;
