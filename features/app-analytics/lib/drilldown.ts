/**
 * What opens when an Overview card is clicked: the people or sessions behind
 * the number, worked out from the card and the filters in force. Pure (type
 * imports only) so it is tested with `node --test`.
 */

import type { AnalyticsFilterState } from "./filters";

// Kept here, not imported from filters.ts, so this file has no value imports and runs under `node --test`.
function addDays(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export type KpiKey =
  | "dau" | "wau" | "mau" | "sessions" | "avgSessionMs" | "screensPerSession"
  | "bookingConversionRate" | "checkoutAbandonmentRate" | "paymentFailureRate";

export type DrillOutcome = "booked" | "reached_payment_not_booked" | "checkout_abandoned";
export type DrillSort = "startedAt" | "durationMs" | "screensCount";

export type Drilldown =
  | { kind: "users"; title: string; note: string; filters: AnalyticsFilterState }
  | { kind: "sessions"; title: string; note: string; filters: AnalyticsFilterState; outcome: DrillOutcome | null; sort: DrillSort };

export function drilldownFor(metric: KpiKey, filters: AnalyticsFilterState): Drilldown {
  switch (metric) {
    case "dau":
      return {
        kind: "users", filters,
        title: "Daily active users",
        note: "Everyone who used the app in the dates you picked. The card shows the average per day, so this list is longer than that number.",
      };
    case "wau":
      return {
        kind: "users", filters: { ...filters, from: addDays(filters.to, -6) },
        title: "Weekly active users",
        note: `Everyone who used the app in the 7 days up to ${filters.to}.`,
      };
    case "mau":
      return {
        kind: "users", filters: { ...filters, from: addDays(filters.to, -29) },
        title: "Monthly active users",
        note: `Everyone who used the app in the 30 days up to ${filters.to}.`,
      };
    case "sessions":
      return { kind: "sessions", filters, outcome: null, sort: "startedAt", title: "Sessions", note: "Every visit in the dates you picked, newest first." };
    case "avgSessionMs":
      return { kind: "sessions", filters, outcome: null, sort: "durationMs", title: "Longest sessions", note: "Longest visits first." };
    case "screensPerSession":
      return { kind: "sessions", filters, outcome: null, sort: "screensCount", title: "Sessions with the most screens", note: "Visits that opened the most screens first." };
    case "bookingConversionRate":
      return { kind: "sessions", filters, outcome: "booked", sort: "startedAt", title: "Sessions that ended in a booking", note: "Customers who booked." };
    case "checkoutAbandonmentRate":
      return {
        kind: "sessions", filters, outcome: "checkout_abandoned", sort: "startedAt",
        title: "Reached checkout, did not book",
        note: "Customers who got to checkout and left without a booking, including those who reached payment. Good people to call and help.",
      };
    case "paymentFailureRate":
      return {
        kind: "sessions", filters, outcome: "reached_payment_not_booked", sort: "startedAt",
        title: "Reached payment, did not book",
        note: "Customers who got to the payment step and did not end up with a booking. Good people to call and help.",
      };
  }
}
