/**
 * What the analytics API returns, field for field. Read from
 * jiffit-backend/src/modules/analytics (analytics-query.service.ts,
 * analytics-live.service.ts) and the examples in docs/CUSTOMER_ANALYTICS_PLAN.md.
 * Every response is wrapped as { success, message, data }; the service
 * unwraps `data`.
 */

export type { AnalyticsFilterState } from "./lib/filters";

export interface OverviewKpis {
  dau: number;
  wau: number;
  mau: number;
  sessions: number;
  avgSessionMs: number;
  screensPerSession: number;
  /** Fractions (0.2261 = 22.6%). */
  bookingConversionRate: number;
  checkoutAbandonmentRate: number;
  paymentFailureRate: number;
}

export interface OverviewResponse {
  range: { from: string; to: string };
  kpis: OverviewKpis;
  previous: OverviewKpis;
  previousRange: { from: string; to: string };
  trend: { date: string; dau: number; sessions: number; conversionRate: number }[];
}

export interface LiveSnapshot {
  at: string;
  windowMinutes: number;
  activeUsers: number;
  byScreen: { screen: string; users: number }[];
  inCheckout: number;
  inPayment: number;
  /** Newest first, no customer identity. */
  recentEvents: { id: string; eventName: string; screenName: string | null; platform: string; at: string }[];
}

export interface ScreenRow {
  screenName: string;
  views: number;
  /** Each day's distinct users, summed: a person on two days counts twice. */
  userDays: number;
  avgMs: number;
  medianMs: number;
  p90Ms: number;
  exitRate: number;
  backRate: number;
  forwardRate: number;
  bounceRate: number;
  topNext: string | null;
  topPrevious: string | null;
}

export type ScreenSortKey = "views" | "userDays" | "avgMs" | "medianMs" | "p90Ms" | "exitRate" | "backRate" | "forwardRate" | "screenName";

export interface ScreenDetail {
  screenName: string;
  summary: { views: number; userDays: number; avgMs: number; medianMs: number; p90Ms: number };
  /** `toMs` is null for the last, open-ended bucket. */
  histogram: { fromMs: number; toMs: number | null; count: number }[];
  incoming: { screen: string; count: number; backCount: number }[];
  outgoing: { screen: string; count: number; backCount: number }[];
  dailyViews: { date: string; views: number }[];
}

export interface FunnelStep {
  step: string;
  order: number;
  /** Sessions that reached this step (or went further). */
  sessions: number;
  /** Each day's distinct users, summed. */
  userDays: number;
  /** Distinct users over the whole range; null where the sessions table cannot say. */
  uniqueUsers: number | null;
  dropOff: number;
  dropOffRate: number;
  conversionFromStart: number;
  avgStepMs: number;
  medianMsToNext: number;
}

export interface SessionTotal {
  sessions: number;
  uniqueUsers: number;
}

export interface FunnelResponse {
  steps: FunnelStep[];
  sessionTotals: Record<"all" | "reachedCheckout" | "reachedPayment" | "converted", SessionTotal>;
  /** Present with `breakdown`; the key is the platform, the app version or the category id ("0" = none). */
  breakdown?: Record<string, FunnelStep[]>;
}

export type FunnelBreakdown = "platform" | "appVersion" | "category";

export interface FlowResponse {
  nodes: { name: string }[];
  links: { source: string; target: string; value: number; backCount: number }[];
}

/** How a session ended; the first four are exclusive and cover every session. */
export type SessionOutcome =
  | "booked"
  | "reached_payment_not_booked"
  | "reached_checkout_not_booked"
  | "browsed_only"
  /** Overlaps the two "reached" ones: reached checkout and did not book, however far they got. */
  | "checkout_abandoned";

export type SessionSort = "startedAt" | "durationMs" | "screensCount";

export interface FilterOptions {
  /** Versions seen in the last 90 days, newest release first. */
  appVersions: string[];
  platforms: string[];
}

export interface SessionRow {
  sessionId: string;
  customerId: number | null;
  anonymousId: string;
  startedAt: string;
  lastEventAt: string;
  durationMs: number;
  screensCount: number;
  eventsCount: number;
  entryScreen: string | null;
  exitScreen: string | null;
  converted: boolean;
  bookingId: number | null;
  reachedCheckout: boolean;
  reachedPayment: boolean;
  isFirstSession: boolean;
  appVersion: string | null;
  platform: string;
  /** Named as the API returns it: redaction for the signed-in user is done by the server. */
  customer: { id: number; name: string | null; phone: string | null } | null;
}

export interface SessionsResponse {
  items: SessionRow[];
  total: number;
  /** Distinct customers (or devices before login) across every matching session, not just this page. */
  uniqueUsers: number;
  page: number;
  pageSize: number;
}

export interface TimelineEvent {
  at: string;
  eventName: string;
  screenName: string | null;
  previousScreen: string | null;
  durationMs: number | null;
  exitType: string | null;
  source: "APP" | "SERVER";
  timeClamped: boolean;
  properties: Record<string, unknown> | null;
}

export interface SessionTimeline {
  session: SessionRow | null;
  timeline: TimelineEvent[];
}

export interface CustomerSearchRow {
  id: number;
  name: string | null;
  phoneMasked: string | null;
  phone: string | null;
  lastSeenAt: string | null;
}

export interface JourneyResponse {
  customer: { id: number; name: string | null; phoneMasked: string | null; phone: string | null; createdAt: string };
  devices: number;
  lastActivityAt: string | null;
  sessions: Omit<SessionRow, "customer">[];
  topScreens: { screen: string; views: number; totalMs: number }[];
  bookings: {
    id: number;
    bookingNo: string;
    status: string;
    payableTotal: number;
    createdAt: string;
    creationSource: string | null;
    platform: string | null;
  }[];
  dropOffs: { sessionId: string; step: "checkout" | "payment"; at: string }[];
}

export interface FrictionResponse {
  paymentFailures: { outcome: "FAILED" | "CANCELLED"; reason: string; count: number }[];
  couponFailures: { reason: string; count: number; topCodes: { code: string; count: number }[] }[];
  slotUnavailable: { reason: string; count: number; byDaysAhead: { daysAhead: string; count: number }[] }[];
  appErrors: { screen: string; errorType: string; step: string; count: number }[];
}

/** One person (or device, before sign-in) behind an active-users number. */
export interface ActiveUserRow {
  customer: { id: number; name: string | null; phone: string | null } | null;
  anonymousId: string;
  sessions: number;
  lastSeenAt: string;
  totalMs: number;
  platform: string;
  appVersion: string | null;
  bookedSessions: number;
  checkoutSessions: number;
}

export interface ActiveUsersResponse {
  items: ActiveUserRow[];
  total: number;
  page: number;
  pageSize: number;
}

export type MetaCheckZone = "IST" | "PT";

export interface MetaCheckDay {
  date: string;
  appBookings: number;
  purchase: { office: number; website: number; android: number; ios: number; expected: number };
  serverBackup: number;
  bookingCompleted: number;
  registrations: number;
}

export interface MetaCheckResponse {
  from: string;
  to: string;
  zone: MetaCheckZone;
  days: MetaCheckDay[];
  totals: Omit<MetaCheckDay, "date">;
  installSources: { source: string; count: number }[];
  capiConfigured: boolean;
}

/** Where customers and bookings came from (GET /analytics/sources). */
export type SourceKey = "DIRECT" | "DASHBOARD" | "INSTAGRAM" | "FACEBOOK" | "WHATSAPP" | "GOOGLE" | "OTHER" | "NOT_RECORDED";

export interface SourceCounts {
  registrations: number;
  byPlatform: { web: number; android: number; ios: number; office: number; unknown: number };
  /** Of the registrations: saw the app's "not available here" screen and never booked. Absent from an older backend. */
  outOfLocation?: number;
  bookings: number;
  cancelled: number;
  value: number;
}

export interface SourceDay {
  date: string;
  sources: Record<SourceKey, SourceCounts>;
}

export interface SourceReport {
  from: string;
  to: string;
  days: SourceDay[];
  totals: Record<SourceKey, SourceCounts>;
}

/** GET /analytics/sources/out-of-location: where out-of-location registrations were. */
export interface OutOfLocationPlace {
  pincode: string | null;
  /** No location pincode was known; the one the customer typed stands in. */
  typed: boolean;
  locality: string | null;
  state: string | null;
  customers: number;
  latitude: number | null;
  longitude: number | null;
}

export interface OutOfLocationReport {
  from: string;
  to: string;
  source: SourceKey | null;
  customers: number;
  places: OutOfLocationPlace[];
}
