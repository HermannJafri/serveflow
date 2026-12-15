import dayjs, { type Dayjs } from "dayjs";
import apiClient from "@/services/api/client";
import { getBookingStats } from "@/features/bookings/services/bookings-service";
import type { BookingStats } from "@/features/bookings/types";
import { getCashPending, type CashPending } from "@/features/cash-collection/services/cash-service";
import {
  getBookingsReport,
  getSalesByCity,
  getSalesReport,
  getUsersReport,
} from "@/features/reports/services/reports-service";
import type { BookingsReport, SalesByCity, SalesReport, TimeBucket, UsersReport } from "@/features/reports/types";

/**
 * Home overview data.
 *
 * Home is composed from endpoints that already return real data, not from
 * `/stats/dashboard`, which is a backend stub that always answers zeros.
 * Each loader below maps to exactly one backend permission, and the overview
 * only runs a loader when the user holds that permission:
 *
 *   /reports          -> sales, bookings and customer trends
 *   /bookings         -> live pipeline and today's schedule
 *   /heroes           -> hero roster
 *   /cash-collection  -> cash still held by heroes
 *
 * That way each panel either shows real numbers or is left out. It never
 * shows a fake zero or a 403 toast.
 */

export type OverviewRange = 7 | 30 | 90;

export const OVERVIEW_RANGES: { value: OverviewRange; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

export interface RangeWindow {
  dateFrom: string;
  dateTo: string;
  /** The equal-length window immediately before, for period-over-period deltas. */
  prevFrom: string;
  prevTo: string;
  days: number;
}

const ISO_DAY = "YYYY-MM-DD";

export function rangeWindow(days: OverviewRange, today: Dayjs = dayjs()): RangeWindow {
  const to = today.startOf("day");
  const from = to.subtract(days - 1, "day");
  const prevTo = from.subtract(1, "day");
  const prevFrom = prevTo.subtract(days - 1, "day");
  return {
    dateFrom: from.format(ISO_DAY),
    dateTo: to.format(ISO_DAY),
    prevFrom: prevFrom.format(ISO_DAY),
    prevTo: prevTo.format(ISO_DAY),
    days,
  };
}

/**
 * Period-over-period change as a percentage.
 * Returns `null` when there is no baseline to compare against (the previous
 * period was zero but this one is not), which the UI shows as "new" rather
 * than an infinite percentage.
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

/**
 * The report endpoints GROUP BY date, so days with no activity are simply
 * absent. A trend line that skips from Mon to Thu reads as if nothing was
 * missing, so daily series are padded with explicit zero buckets. Monthly
 * series (the backend switches granularity on long ranges) pass through as-is.
 */
export function fillDailySeries(series: TimeBucket[], from: string, to: string): TimeBucket[] {
  const isDaily = series.every((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.bucket));
  if (!isDaily) return series;

  const byDay = new Map(series.map((b) => [b.bucket, b]));
  const out: TimeBucket[] = [];
  const end = dayjs(to);
  for (let d = dayjs(from); !d.isAfter(end, "day"); d = d.add(1, "day")) {
    const key = d.format(ISO_DAY);
    out.push(byDay.get(key) ?? { bucket: key, count: 0, amount: 0, paid: 0 });
  }
  return out;
}

export interface Comparison<T> {
  current: T;
  previous: T;
}

// ── /reports ───────────────────────────────────────────────────────────────

export async function loadSalesComparison(win: RangeWindow): Promise<Comparison<SalesReport>> {
  const [current, previous] = await Promise.all([
    getSalesReport({ dateFrom: win.dateFrom, dateTo: win.dateTo }),
    getSalesReport({ dateFrom: win.prevFrom, dateTo: win.prevTo }),
  ]);
  return { current, previous };
}

/** Billed per day for each city, for the Revenue chart’s “By city” view. */
export function loadSalesByCity(win: RangeWindow): Promise<SalesByCity> {
  return getSalesByCity({ dateFrom: win.dateFrom, dateTo: win.dateTo });
}

export async function loadBookingsComparison(win: RangeWindow): Promise<Comparison<BookingsReport>> {
  const [current, previous] = await Promise.all([
    getBookingsReport({ dateFrom: win.dateFrom, dateTo: win.dateTo }),
    getBookingsReport({ dateFrom: win.prevFrom, dateTo: win.prevTo }),
  ]);
  return { current, previous };
}

export async function loadCustomerGrowth(win: RangeWindow, region: Pick<HomeFilters, "stateId" | "hubId"> = {}): Promise<Comparison<UsersReport>> {
  const [current, previous] = await Promise.all([
    getUsersReport({ ...region, dateFrom: win.dateFrom, dateTo: win.dateTo, userType: "CUSTOMER" }),
    getUsersReport({ ...region, dateFrom: win.prevFrom, dateTo: win.prevTo, userType: "CUSTOMER" }),
  ]);
  return { current, previous };
}

// ── /bookings ──────────────────────────────────────────────────────────────

export function loadPipeline(): Promise<BookingStats> {
  return getBookingStats();
}

// ── /cash-collection ───────────────────────────────────────────────────────

export function loadCashOutstanding(filters?: HomeFilters): Promise<CashPending> {
  return getCashPending(filters?.stateId, filters);
}

// ── Home filters ───────────────────────────────────────────────────────────

/** Today by default; yesterday; the whole of last calendar month; or any calendar range. */
export type HomePreset = "today" | "yesterday" | "previous_month" | "custom";

export const HOME_PRESETS: { value: Exclude<HomePreset, "custom">; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "previous_month", label: "Previous month" },
];

/** Matches the backend's MAX_HOME_RANGE_DAYS. */
export const MAX_HOME_RANGE_DAYS = 366;

export function presetRange(preset: Exclude<HomePreset, "custom">, today: Dayjs = dayjs()): { from: string; to: string } {
  const base = today.startOf("day");
  if (preset === "today") return { from: base.format(ISO_DAY), to: base.format(ISO_DAY) };
  if (preset === "yesterday") {
    const yesterday = base.subtract(1, "day");
    return { from: yesterday.format(ISO_DAY), to: yesterday.format(ISO_DAY) };
  }
  // The whole of the calendar month before this one, not the last 30 days.
  const lastMonth = base.subtract(1, "month");
  return { from: lastMonth.startOf("month").format(ISO_DAY), to: lastMonth.endOf("month").format(ISO_DAY) };
}

/** A report window for any from–to, with the equal-length window before it for deltas. */
export function windowBetween(from: string, to: string): RangeWindow {
  const start = dayjs(from);
  const days = dayjs(to).diff(start, "day") + 1;
  const prevTo = start.subtract(1, "day");
  const prevFrom = prevTo.subtract(days - 1, "day");
  return { dateFrom: from, dateTo: to, prevFrom: prevFrom.format(ISO_DAY), prevTo: prevTo.format(ISO_DAY), days };
}

export interface HomeFilters {
  from: string;
  to: string;
  stateId?: number;
  hubId?: number;
}

function homeParams(filters: Partial<HomeFilters>) {
  return {
    ...(filters.from ? { from: filters.from } : {}),
    ...(filters.to ? { to: filters.to } : {}),
    ...(filters.stateId ? { stateId: filters.stateId } : {}),
    ...(filters.hubId ? { hubId: filters.hubId } : {}),
  };
}

// ── /stats/home ────────────────────────────────────────────────────────────
// Every figure is limited to the viewer's regions on the server; a state or
// hub picked here can only narrow that.

type HomeBucket = "completed" | "processing" | "pending" | "cancelled";

export interface HomeBookingSummary {
  range: { from: string; to: string };
  /** Jobs. A package purchase is money in, not a visit, so it is not counted. */
  counts: { total: number; packages: number } & Record<HomeBucket, number>;
  /**
   * The same bookings by who placed them. "First" counts against every booking
   * that customer holds anywhere, not only these dates or this region.
   *
   * Optional because an API older than this field simply does not send it, and
   * the card that reads it says so rather than pretending the answer is zero.
   */
  customers?: { firstTime: number; returning: number; unknown: number };
  /** Null for someone who may see bookings but not revenue. */
  money:
    | ({
        total: number;
        completedCash: number;
        completedOnline: number;
        completedNotRecorded: number;
        packagesSold: number;
      } & Record<HomeBucket, number>)
    | null;
}

/**
 * Heroes on the chosen dates, counted as Hero Attendance counts them. One day
 * is people; a longer range is hero-days (every hero for every day).
 */
export interface HomeHeroSummary {
  range: { from: string; to: string };
  days: number;
  heroes: number;
  heroDays: number;
  active: number;
  onJob: number;
  notOnJob: number;
  halfDay: number;
  absent: number;
  fullDays: number;
  belowHalfDay: number;
  uniqueActive: number;
}

export type BookingChannel =
  | "WEB"
  | "ANDROID"
  | "IOS"
  | "APP_NOT_RECORDED"
  | "DASHBOARD"
  | "OFFLINE_SETTLEMENT"
  | "SUBSCRIPTION"
  // Old-system bookings count under Website or Dashboard like new ones; this is
  // only an old row that left no record of where it came from.
  | "SOURCE_NOT_RECORDED"
  | "OTHER";

export interface HomeSources {
  range: { from: string; to: string };
  total: number;
  channels: { channel: BookingChannel; count: number }[];
}

export interface HeroTargetTier {
  target: number;
  bonus: number;
  label: string | null;
}

/** One hero: their share of work finished in the dates, their daily target, and incentive credited. */
export interface LeaderboardHero {
  hero: { id: number; name: string | null; hub: string | null };
  achieved: number;
  jobs: number;
  helped: number;
  daysWorked: number;
  /** The GENERAL plan for their hub, else their state; null when neither has one. */
  target: { plan: string; source: "HUB" | "STATE"; tiers: HeroTargetTier[] } | null;
  /** Days their share reached the first tier. */
  daysTargetHit: number;
  /** One day only: tiers reached, and the next one (null once the top is reached). */
  tiersReached: number | null;
  nextTier: HeroTargetTier | null;
  incentive: number;
  penalty: number;
}

export function loadHomeBookings(filters: HomeFilters): Promise<HomeBookingSummary> {
  return apiClient
    .get<{ data: HomeBookingSummary }>("/stats/home/bookings", { params: homeParams(filters) })
    .then((r) => r.data.data);
}

/** Bookings whose service date is in the chosen dates (not the day they were made). */
export interface HomeScheduledSummary {
  range: { from: string; to: string };
  counts: { total: number } & Record<HomeBucket, number>;
  /** Package visits on those dates, not cancelled; counted beside the total, not in it. */
  packageVisits: number;
  /** Null for someone who may see bookings but not revenue. */
  money: ({ total: number } & Record<HomeBucket, number>) | null;
}

export function loadHomeScheduled(filters: HomeFilters): Promise<HomeScheduledSummary> {
  return apiClient
    .get<{ data: HomeScheduledSummary }>("/stats/home/scheduled", { params: homeParams(filters) })
    .then((r) => r.data.data);
}

export function loadHomeHeroes(filters: HomeFilters): Promise<HomeHeroSummary> {
  return apiClient
    .get<{ data: HomeHeroSummary }>("/stats/home/heroes", { params: homeParams(filters) })
    .then((r) => r.data.data);
}

export function loadHomeSources(filters: HomeFilters): Promise<HomeSources> {
  return apiClient
    .get<{ data: HomeSources }>("/stats/home/sources", { params: homeParams(filters) })
    .then((r) => r.data.data);
}

export function loadHomeHeroLeaderboard(filters: HomeFilters): Promise<LeaderboardHero[]> {
  return apiClient
    .get<{ data: LeaderboardHero[] }>("/stats/home/hero-leaderboard", { params: homeParams(filters) })
    .then((r) => r.data.data);
}

/** Hubs for the Home filter, already limited to the viewer's regions by the server. */
export function loadHomeHubs(): Promise<{ id: number; name: string; cityId: number }[]> {
  return apiClient
    .get<{ data: { id: number; name: string; cityId: number }[] }>("/geography/hubs", { params: { active: "true" } })
    .then((r) => r.data.data);
}
