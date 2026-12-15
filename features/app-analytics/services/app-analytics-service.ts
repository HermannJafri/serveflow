import apiClient from "@/services/api/client";
import type { AnalyticsFilterState } from "../lib/filters";
import { filtersToQuery } from "../lib/filters";
import type {
  ActiveUsersResponse, CustomerSearchRow, FilterOptions, FlowResponse, FrictionResponse, FunnelBreakdown, FunnelResponse, JourneyResponse, LiveSnapshot,
  MetaCheckResponse, OutOfLocationReport, SourceKey, SourceReport, MetaCheckZone, OverviewResponse, ScreenDetail, ScreenRow, ScreenSortKey, SessionOutcome, SessionSort, SessionTimeline, SessionsResponse,
} from "../types";

/** Every analytics read, under /api/v1/analytics. Each unwraps the { success, data } envelope. */

async function get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T> {
  const { data } = await apiClient.get<{ data: T }>(`/analytics${path}`, { params });
  return data.data;
}

export const appAnalyticsService = {
  filterOptions: () => get<FilterOptions>("/filters"),

  overview: (filters: AnalyticsFilterState) => get<OverviewResponse>("/overview", filtersToQuery(filters)),

  live: () => get<LiveSnapshot>("/live"),

  screens: (filters: AnalyticsFilterState, sort: ScreenSortKey, order: "asc" | "desc") =>
    get<ScreenRow[]>("/screens", { ...filtersToQuery(filters), sort, order }),

  screenDetail: (screenName: string, filters: AnalyticsFilterState) =>
    get<ScreenDetail>(`/screens/${encodeURIComponent(screenName)}`, filtersToQuery(filters)),

  funnel: (filters: AnalyticsFilterState, breakdown: FunnelBreakdown | null) =>
    get<FunnelResponse>("/funnel", { ...filtersToQuery(filters), ...(breakdown ? { breakdown } : {}) }),

  flow: (filters: AnalyticsFilterState, limit: number) => get<FlowResponse>("/flow", { ...filtersToQuery(filters), limit }),

  sessions: (filters: AnalyticsFilterState, paging: { page: number; pageSize: number }, outcome: SessionOutcome | null, sort: SessionSort = "startedAt") =>
    get<SessionsResponse>("/sessions", {
      ...filtersToQuery(filters),
      page: paging.page,
      pageSize: paging.pageSize,
      ...(outcome ? { outcome } : {}),
      ...(sort !== "startedAt" ? { sort } : {}),
    }),

  users: (filters: AnalyticsFilterState, paging: { page: number; pageSize: number }) =>
    get<ActiveUsersResponse>("/users", { ...filtersToQuery(filters), page: paging.page, pageSize: paging.pageSize }),

  sessionTimeline: (sessionId: string) => get<SessionTimeline>(`/sessions/${encodeURIComponent(sessionId)}`),

  searchCustomers: (q: string) => get<CustomerSearchRow[]>("/customers/search", { q }),

  journey: (customerId: number, filters: AnalyticsFilterState) =>
    get<JourneyResponse>(`/customers/${customerId}/journey`, filtersToQuery(filters)),

  friction: (filters: AnalyticsFilterState) => get<FrictionResponse>("/friction", filtersToQuery(filters)),

  metaCheck: (from: string, to: string, zone: MetaCheckZone) => get<MetaCheckResponse>("/meta-check", { from, to, zone }),

  sources: (from: string, to: string) => get<SourceReport>("/sources", { from, to }),

  outOfLocation: (from: string, to: string, source?: SourceKey) =>
    get<OutOfLocationReport>("/sources/out-of-location", { from, to, ...(source ? { source } : {}) }),
};
