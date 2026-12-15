/**
 * The filters every analytics tab shares, and how they travel in a URL.
 *
 * The filter bar writes them to the query string so a link to a tab, a range
 * and a platform can be sent to someone else. All dates are India days
 * (`YYYY-MM-DD`), the same as every other report here.
 *
 * Self-contained (type-only imports) so it is tested with `node --test`.
 */

export type AnalyticsPlatform = "ANDROID" | "IOS" | "WEB";
export type AnalyticsUserType = "new" | "returning";
export type AnalyticsAuthState = "logged_in" | "anonymous";

export interface AnalyticsFilterState {
  from: string;
  to: string;
  platform: AnalyticsPlatform | null;
  appVersion: string | null;
  userType: AnalyticsUserType | null;
  authState: AnalyticsAuthState | null;
}

/** The longest range the API answers for. */
export const MAX_RANGE_DAYS = 366;

const PLATFORMS: readonly string[] = ["ANDROID", "IOS", "WEB"];

export function isDayKey(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Today's date in India. */
export function istDayKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export function addDays(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/** Days from `from` to `to`, both included. */
export function daysInRange(from: string, to: string): number {
  const ms = new Date(`${to}T00:00:00Z`).getTime() - new Date(`${from}T00:00:00Z`).getTime();
  return Math.round(ms / 86_400_000) + 1;
}

/** The last seven days, today included. */
export function defaultFilters(now: Date = new Date()): AnalyticsFilterState {
  const to = istDayKey(now);
  return { from: addDays(to, -6), to, platform: null, appVersion: null, userType: null, authState: null };
}

interface ParamsLike {
  get(name: string): string | null;
}

/**
 * Filters from a query string. Anything that is not valid falls back to the
 * default for that part rather than breaking the page: a hand-edited link
 * should open, not error.
 */
export function filtersFromParams(params: ParamsLike, now: Date = new Date()): AnalyticsFilterState {
  const base = defaultFilters(now);
  let from = params.get("from");
  let to = params.get("to");
  if (!isDayKey(from) || !isDayKey(to) || from > to) {
    from = base.from;
    to = base.to;
  }
  if (daysInRange(from, to) > MAX_RANGE_DAYS) from = addDays(to, -(MAX_RANGE_DAYS - 1));

  const platform = params.get("platform")?.toUpperCase() ?? "";
  const userType = params.get("userType");
  const authState = params.get("authState");
  const appVersion = params.get("appVersion")?.trim() ?? "";
  return {
    from,
    to,
    platform: PLATFORMS.includes(platform) ? (platform as AnalyticsPlatform) : null,
    appVersion: appVersion && appVersion.length <= 20 ? appVersion : null,
    userType: userType === "new" || userType === "returning" ? userType : null,
    authState: authState === "logged_in" || authState === "anonymous" ? authState : null,
  };
}

/** The API's query parameters: dates always, the rest only when set. */
export function filtersToQuery(filters: AnalyticsFilterState): Record<string, string> {
  const query: Record<string, string> = { from: filters.from, to: filters.to };
  if (filters.platform) query.platform = filters.platform;
  if (filters.appVersion) query.appVersion = filters.appVersion;
  if (filters.userType) query.userType = filters.userType;
  if (filters.authState) query.authState = filters.authState;
  return query;
}

/** The same, as a URL query string (no leading "?"), with any extra keys kept. */
export function filtersToSearch(filters: AnalyticsFilterState, extras: Record<string, string | null | undefined> = {}): string {
  const search = new URLSearchParams(filtersToQuery(filters));
  for (const [key, value] of Object.entries(extras)) {
    if (value) search.set(key, value);
  }
  return search.toString();
}

export function sameFilters(a: AnalyticsFilterState, b: AnalyticsFilterState): boolean {
  return a.from === b.from && a.to === b.to && a.platform === b.platform && a.appVersion === b.appVersion
    && a.userType === b.userType && a.authState === b.authState;
}
