import dayjs from "dayjs";
import type { Audience, OutcomeDef, RegisteredFrom, TelecallingMeta } from "../types";

/** Where a customer's account was opened, in words. */
export const REGISTERED_LABEL: Record<RegisteredFrom, string> = {
  ANDROID: "Android app",
  IOS: "iPhone app",
  WEB: "Website",
  ADMIN: "Office (dashboard)",
  OLD_JIFFIT: "Legacy system",
  UNKNOWN: "Unknown",
};

/** "No bookings", "1 booking", "4 bookings". */
export const bookingsText = (n: number) => (n === 0 ? "No bookings" : `${n} booking${n === 1 ? "" : "s"}`);

/** antd Tag colours for each tone. */
export const TONE_COLOR: Record<OutcomeDef["tone"], string> = {
  success: "green",
  info: "blue",
  warning: "gold",
  danger: "red",
  neutral: "default",
};

/** Outcomes that count as the campaign's goal reached. */
export const WON_OUTCOMES = ["DEAL_CLOSED", "INTERVIEW_SCHEDULED", "JOINED"];

export const AUDIENCE_LABEL: Record<Audience, string> = {
  CUSTOMER: "Customers",
  HERO: "Hero recruitment",
};

export function findOutcome(meta: TelecallingMeta | undefined, audience: Audience, key: string | null) {
  if (!meta || !key) return undefined;
  return meta.outcomes[audience]?.find((o) => o.key === key);
}

/** "Not interested · Price too high", or "New" for a lead nobody has called. */
export function outcomeText(meta: TelecallingMeta | undefined, audience: Audience, key: string | null, reason?: string | null) {
  if (!key) return "New";
  const def = findOutcome(meta, audience, key);
  if (!def) return key;
  const why = reason ? def.reasons?.find((r) => r.key === reason)?.label : undefined;
  return why ? `${def.label} · ${why}` : def.label;
}

export function outcomeColor(meta: TelecallingMeta | undefined, audience: Audience, key: string | null) {
  const def = findOutcome(meta, audience, key);
  return def ? TONE_COLOR[def.tone] : "purple";
}

/** "Today, 4:30 PM", "Tomorrow, 10:00 AM", "Thu 9 Oct, 11:00 AM". */
export function when(value: string | null | undefined) {
  if (!value) return "";
  const d = dayjs(value);
  const today = dayjs().startOf("day");
  const day = d.startOf("day");
  const time = d.format("h:mm A");
  if (day.isSame(today)) return `Today, ${time}`;
  if (day.isSame(today.add(1, "day"))) return `Tomorrow, ${time}`;
  if (day.isSame(today.subtract(1, "day"))) return `Yesterday, ${time}`;
  return `${d.format("ddd D MMM")}, ${time}`;
}

/** Every outcome key either audience uses, for filters across both. */
export function allOutcomes(meta: TelecallingMeta | undefined, audience?: Audience): OutcomeDef[] {
  if (!meta) return [];
  const lists = audience ? [meta.outcomes[audience]] : Object.values(meta.outcomes);
  const seen = new Map<string, OutcomeDef>();
  for (const list of lists) for (const o of list) if (!seen.has(o.key)) seen.set(o.key, o);
  return [...seen.values()];
}
