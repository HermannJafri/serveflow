"use client";

import { SLATE, palette } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";
import type { HomeBookingSummary } from "../services/dashboard-service";
import { DashboardPanel, PanelEmpty, PanelError, PanelLoading } from "./dashboard-panel";

const INR = new Intl.NumberFormat("en-IN");

/** One decimal, because 23.4% and 23% are the same decision but not the same number. */
function percent(part: number, whole: number): string {
  if (whole <= 0) return "0%";
  return `${((part / whole) * 100).toFixed(1)}%`;
}

/**
 * How many of the bookings in these dates came from someone booking for the
 * first time, and how many from a customer who had booked before.
 *
 * "First" is decided by the API against every booking that customer holds —
 * earlier dates, another city, the old system — so someone who booked in Ranchi
 * last year counts as returning when they book in Patna today.
 *
 * Its own panel rather than more rows under the Bookings card: this split adds
 * up to the same total as the status rows there, and two sets of bars summing
 * to one number read as double counting however they are labelled.
 */
export function WhoBookedPanel({
  data,
  loading,
  error,
  onRetry,
  rangeLabel,
}: {
  data?: HomeBookingSummary;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  rangeLabel: string;
}) {
  const mode = useThemeStore((s) => s.mode);
  const p = palette(mode);
  const customers = data?.customers;
  const total = (customers?.firstTime ?? 0) + (customers?.returning ?? 0) + (customers?.unknown ?? 0);
  // The Bookings request answered, but without the split — an API older than
  // this card. Saying so beats rendering nothing and leaving someone to guess
  // whether the card is broken, empty, or simply not deployed yet.
  const apiTooOld = Boolean(data) && !customers;

  const slices = customers
    ? [
        { key: "firstTime", label: "New customers", value: customers.firstTime, color: p.primary },
        { key: "returning", label: "Repeat customers", value: customers.returning, color: mode === "dark" ? SLATE[400] : SLATE[300] },
        // Only when it exists: a permanent "0" row for bookings with no customer
        // is noise on every other day.
        ...(customers.unknown > 0
          ? [{ key: "unknown", label: "No customer recorded", value: customers.unknown, color: mode === "dark" ? SLATE[600] : SLATE[500] }]
          : []),
      ].filter((slice) => slice.value > 0)
    : [];

  return (
    <DashboardPanel title="Who booked" subtitle={`Bookings made ${rangeLabel}`}>
      {error ? (
        <PanelError onRetry={onRetry} />
      ) : loading || !data ? (
        <PanelLoading rows={5} />
      ) : apiTooOld ? (
        <PanelEmpty>
          Customer breakdown unavailable for these bookings
        </PanelEmpty>
      ) : total === 0 ? (
        <PanelEmpty>No bookings in this period</PanelEmpty>
      ) : (
        <>
          <div className="jf-big-number">{INR.format(total)} <small>bookings</small></div>
          <div className="jf-composition" aria-hidden="true">
            {slices.map((slice) => (
              <span key={slice.key} style={{ flex: slice.value, backgroundColor: slice.color }} />
            ))}
          </div>
          {slices.map((slice) => (
            <div className="jf-composition-row" key={slice.key}>
              <span className="jf-status"><i style={{ backgroundColor: slice.color }} />{slice.label}</span>
              <span>{INR.format(slice.value)}</span>
              <span>{percent(slice.value, total)}</span>
            </div>
          ))}
        </>
      )}
    </DashboardPanel>
  );
}
