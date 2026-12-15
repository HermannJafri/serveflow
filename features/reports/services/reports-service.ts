import apiClient from "@/services/api/client";
import type { BookingsReport, LifetimeMetrics, SalesByCity, SalesReport, TasksReport, UsersReport } from "../types";

export interface ReportDateRange {
  dateFrom: string;
  dateTo: string;
}

export type ReportKind = "bookings" | "sales" | "tasks" | "users";

/**
 * Streams the workbook straight to a download. Uses a blob URL rather than a
 * plain link because the request needs the auth header apiClient attaches.
 */
export async function downloadReportExcel(
  kind: ReportKind,
  params: ReportDateRange & Record<string, unknown>,
): Promise<void> {
  const response = await apiClient.get<Blob>(`/reports/export/${kind}.xlsx`, {
    params,
    responseType: "blob",
  });

  const disposition = String(response.headers["content-disposition"] ?? "");
  const filename = /filename="?([^"]+)"?/.exec(disposition)?.[1]
    ?? `${kind}-report-${params.dateFrom}-to-${params.dateTo}.xlsx`;

  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function getLifetimeMetrics(): Promise<LifetimeMetrics> {
  return apiClient.get<{ data: LifetimeMetrics }>("/reports/lifetime-metrics").then((r) => r.data.data);
}

export function getBookingsReport(
  params: ReportDateRange & { cityId?: number; serviceCategoryId?: number; status?: string; paymentMethod?: string },
): Promise<BookingsReport> {
  return apiClient.get<{ data: BookingsReport }>("/reports/bookings", { params }).then((r) => r.data.data);
}

export function getSalesReport(
  params: ReportDateRange & { cityId?: number; status?: string },
): Promise<SalesReport> {
  return apiClient.get<{ data: SalesReport }>("/reports/sales", { params }).then((r) => r.data.data);
}

/** The same billing as getSalesReport, one series per city. */
/** One row per kind of work — the same sales, split by category. */
export interface SalesByCategoryRow {
  category: string;
  billed: number;
  paid: number;
  bookings: number;
  /** True only for money from bookings that carried no service lines at all. */
  unitemised: boolean;
}

export function getSalesByCategory(
  params: { dateFrom: string; dateTo: string; cityId?: number; status?: string },
): Promise<SalesByCategoryRow[]> {
  return apiClient
    .get<{ data: SalesByCategoryRow[] }>("/reports/sales/by-category", { params })
    .then((r) => r.data.data);
}

export function getSalesByCity(
  params: ReportDateRange & { cityId?: number; status?: string },
): Promise<SalesByCity> {
  return apiClient.get<{ data: SalesByCity }>("/reports/sales/by-city", { params }).then((r) => r.data.data);
}

export function getTasksReport(
  params: ReportDateRange & { status?: string; taskType?: string; outcome?: string },
): Promise<TasksReport> {
  return apiClient.get<{ data: TasksReport }>("/reports/tasks", { params }).then((r) => r.data.data);
}

export function getUsersReport(
  params: ReportDateRange & { userType?: string; status?: string },
): Promise<UsersReport> {
  return apiClient.get<{ data: UsersReport }>("/reports/users", { params }).then((r) => r.data.data);
}

export interface CustomersReport {
  granularity: string;
  summary: {
    newCustomers: number;
    bookingCustomers: number;
    repeatCustomers: number;
    neverBooked: number;
    bookings: number;
  };
  signups: { bucket: string; count: number; amount: number }[];
  signupsByCity: { label: string; count: number }[];
  signupsBySource: { label: string; count: number }[];
  bookingsByPlatform: { label: string; count: number; amount: number }[];
  newVsRepeat: { bucket: string; newCount: number; repeatCount: number }[];
  topCustomers: { id: number; name: string; bookings: number; amount: number }[];
}

export function getCustomersReport(params: ReportDateRange): Promise<CustomersReport> {
  return apiClient
    .get<{ data: CustomersReport }>("/reports/customers", { params })
    .then((r) => r.data.data);
}

// ── Service performance ─────────────────────────────────────────────────────

export type BookingKind = "ONE_TIME" | "SUBSCRIPTION" | "VISIT" | "ALL";

export interface OutcomeCounts {
  bookings: number;
  completed: number;
  cancelled: number;
  /** Still to be done today: assigned, on the way, on hold and so on. */
  open: number;
  /** Left open on the old system, which never closed them. */
  unclosed: number;
  /** What the completed ones were billed: an old order at its invoice, not its booking estimate. */
  completedValue: number;
  /** Money actually received. */
  collected: number;
}

export interface PerformanceServiceRow extends OutcomeCounts {
  key: string;
  name: string;
  old: boolean;
  customers: number;
  repeatCustomers: number;
  firstBookedAt: string | null;
  lastBookedAt: string | null;
}

export interface PerformanceLineRow extends OutcomeCounts {
  line: string;
  customers: number;
  repeatCustomers: number;
  repeatBookings: number;
  services: PerformanceServiceRow[];
}

export interface PerformanceStateRow extends OutcomeCounts {
  stateId: number;
  state: string;
  customers: number;
  lines: (OutcomeCounts & { line: string })[];
}

export interface ServicePerformanceReport {
  granularity: "day" | "month";
  summary: OutcomeCounts & {
    customers: number;
    repeatCustomers: number;
    completionRate: number | null;
    cancellationRate: number | null;
    averageValue: number | null;
    abandoned: number;
  };
  trend: { bucket: string; bookings: number; completed: number; cancelled: number }[];
  lines: PerformanceLineRow[];
  states: PerformanceStateRow[];
  cancellationReasons: { reason: string; count: number }[];
  repeatCustomers: {
    id: number;
    name: string;
    bookings: number;
    completed: number;
    cancelled: number;
    value: number;
    collected: number;
    firstBookedAt: string;
    lastBookedAt: string;
    lines: { line: string; count: number }[];
  }[];
}

export function getServicePerformanceReport(
  params: ReportDateRange & { kind: BookingKind; stateId?: number; cityId?: number },
): Promise<ServicePerformanceReport> {
  return apiClient
    .get<{ data: ServicePerformanceReport }>("/reports/service-performance", { params })
    .then((r) => r.data.data);
}

// ── Profit & Loss ───────────────────────────────────────────────────────────

export interface PnlCell {
  /** What the report uses: the typed-in number where there is one, else the worked-out one. */
  value: number;
  /** Worked out from Jiffit's records; null on totals. */
  auto: number | null;
  manual: { amount: number; note: string | null; updatedAt: string } | null;
}

export interface PnlRow {
  key: string;
  label: string;
  kind: "input" | "total";
  source: string | null;
  cells: Record<string, PnlCell>;
  total: number;
}

export interface ProfitLossReport {
  /** 2026 = April 2026 to March 2027. */
  fyStartYear: number;
  months: string[];
  rows: PnlRow[];
  warnings: Record<string, string[]>;
}

export function getProfitLossReport(fy: number): Promise<ProfitLossReport> {
  return apiClient
    .get<{ data: ProfitLossReport }>("/reports/profit-loss", { params: { fy } })
    .then((r) => r.data.data);
}

/** amount null puts the cell back on the number Jiffit works out. */
export function setProfitLossValue(body: { month: string; lineKey: string; amount: number | null; note?: string | null }) {
  return apiClient.put("/reports/profit-loss/value", body);
}
