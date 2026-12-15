export type Granularity = "day" | "month";

export interface TimeBucket {
  bucket: string;
  count: number;
  amount: number;
  paid?: number;
}

export interface OutcomeBreakdown {
  IN_PROGRESS: number;
  COMPLETED: number;
  FAILED: number;
  CANCELLED: number;
  TOTAL: number;
}

export interface LifetimeMetrics {
  bookingTotal: number;
  bookingsPerUser: number | null;
  bookingAverage: number | null;
  averageRevenuePerUser: number | null;
  tasksOutcome: OutcomeBreakdown;
}

export interface BookingsReport {
  granularity: Granularity;
  series: TimeBucket[];
  summary: { totalBookings: number; bookedValue: number; averageBooking: number | null };
}

export interface SalesReport {
  granularity: Granularity;
  series: TimeBucket[];
  summary: {
    totalInvoices: number;
    totalBilled: number;
    totalPaid: number;
    totalDue: number;
    averageInvoice: number | null;
  };
}

export interface TasksReport {
  granularity: Granularity;
  series: TimeBucket[];
  outcome: OutcomeBreakdown;
}

export interface UsersReport {
  granularity: Granularity;
  series: TimeBucket[];
  summary: { total: number; active: number; inactive: number; blocked: number };
}

/**
 * The sales report's billing split by city, for comparing the three against
 * each other. Only billed — two values per city would be six lines on one
 * chart, which is not a comparison anyone can read.
 */
export interface SalesByCity {
  granularity: Granularity;
  /** Cities with something billed in the range, largest first. */
  cities: { id: number; name: string; total: number }[];
  /** One row per bucket; `values` is city id (as a string) → billed. */
  series: { bucket: string; values: Record<string, number> }[];
}
