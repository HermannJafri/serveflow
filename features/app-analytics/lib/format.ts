/**
 * Numbers and times as the analytics screens show them. Every function takes
 * what the API might send — null, 0, a huge value, NaN — and answers with "—"
 * rather than "NaN" or a nonsense figure.
 */

export const DASH = "—";

const DAY_MS = 24 * 60 * 60 * 1000;

function isNum(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function formatNumber(value: number | null | undefined): string {
  return isNum(value) ? value.toLocaleString("en-IN") : DASH;
}

export function formatDecimal(value: number | null | undefined, digits = 1): string {
  return isNum(value) ? value.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: digits }) : DASH;
}

/** A fraction (0.2261) as a percentage ("22.6%"). */
export function formatPercent(rate: number | null | undefined, digits = 1): string {
  if (!isNum(rate)) return DASH;
  return `${(rate * 100).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: digits })}%`;
}

/** "1m 23s", "2h 5m", "45s". A phone left on for a day or more is "24h+". */
export function formatDuration(ms: number | null | undefined): string {
  if (!isNum(ms) || ms < 0) return DASH;
  if (ms >= DAY_MS) return "24h+";
  const total = Math.round(ms / 1000);
  if (total === 0) return ms > 0 ? "<1s" : "0s";
  if (total < 60) return `${total}s`;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

/** "m:ss" for a column of times that should line up; "h:mm:ss" past an hour. */
export function formatClock(ms: number | null | undefined): string {
  if (!isNum(ms) || ms < 0) return DASH;
  if (ms >= DAY_MS) return ">24h";
  const total = Math.round(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${ss}`;
  return `${minutes}:${ss}`;
}

/** How much `current` moved from `previous`, in percent; null with nothing to compare. */
export function percentChange(current: number | null | undefined, previous: number | null | undefined): number | null {
  if (!isNum(current) || !isNum(previous)) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

const IST = "Asia/Kolkata";

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "15 Oct, 14:41:03" in India time. */
export function formatDateTimeIst(iso: string | null | undefined): string {
  const date = parse(iso);
  if (!date) return DASH;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST, day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).format(date);
}

/** "14:41:03" in India time. */
export function formatTimeIst(iso: string | null | undefined): string {
  const date = parse(iso);
  if (!date) return DASH;
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  }).format(date);
}

/** "2026-10-15" as "15 Oct". */
export function formatDayLabel(day: string | null | undefined): string {
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return DASH;
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return DASH;
  return new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "2-digit", month: "short" }).format(date);
}

/** A duration-histogram bucket as a label: "<0.5s", "5–8s", "30m+" (the last bucket has no upper end). */
export function bucketLabel(fromMs: number, toMs: number | null): string {
  const short = (ms: number) => {
    if (ms < 1000) return `${ms / 1000}s`;
    if (ms < 60_000) return `${Number((ms / 1000).toFixed(1))}s`;
    return `${Number((ms / 60_000).toFixed(1))}m`;
  };
  if (toMs === null) return `${short(fromMs)}+`;
  if (fromMs <= 0) return `<${short(toMs)}`;
  return `${short(fromMs).replace(/[sm]$/, "")}–${short(toMs)}`;
}
