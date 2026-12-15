/**
 * Reading a session's timeline: where the time went, and a short text for an
 * event's properties. Self-contained so it is tested with `node --test`.
 */

export interface TimelineEntryLike {
  eventName: string;
  screenName: string | null;
  durationMs: number | null;
}

export interface ScreenTime {
  screen: string;
  visits: number;
  totalMs: number;
}

/** Time per screen, from the `screen_exit` events (each carries its visit's visible time), longest first. */
export function timePerScreen(timeline: readonly TimelineEntryLike[]): ScreenTime[] {
  const totals = new Map<string, ScreenTime>();
  for (const entry of timeline) {
    if (entry.eventName !== "screen_exit" || !entry.screenName) continue;
    if (typeof entry.durationMs !== "number" || !Number.isFinite(entry.durationMs) || entry.durationMs < 0) continue;
    const current = totals.get(entry.screenName) ?? { screen: entry.screenName, visits: 0, totalMs: 0 };
    current.visits += 1;
    current.totalMs += entry.durationMs;
    totals.set(entry.screenName, current);
  }
  return [...totals.values()].sort((a, b) => b.totalMs - a.totalMs);
}

/** "serviceId: 12, price: 799" — a few keys of an event's properties, for a table cell. */
export function propertiesSummary(properties: Record<string, unknown> | null | undefined, maxKeys = 5): string {
  if (!properties || typeof properties !== "object") return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(properties)) {
    if (value === null || value === undefined) continue;
    const text = typeof value === "object" ? JSON.stringify(value) : String(value);
    parts.push(`${key}: ${text.length > 40 ? `${text.slice(0, 40)}…` : text}`);
    if (parts.length >= maxKeys) break;
  }
  return parts.join(", ");
}
