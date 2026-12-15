"use client";

import type { BookingChannel, HomeSources } from "../services/dashboard-service";
import { DashboardPanel, PanelEmpty, PanelError, PanelLoading } from "./dashboard-panel";

const INR = new Intl.NumberFormat("en-IN");

const LABELS: Record<BookingChannel, string> = {
  WEB: "Website",
  ANDROID: "Android app",
  IOS: "iOS app",
  APP_NOT_RECORDED: "App (old version)",
  DASHBOARD: "Dashboard",
  OFFLINE_SETTLEMENT: "Offline settlement",
  SUBSCRIPTION: "Subscription visits",
  SOURCE_NOT_RECORDED: "Source not recorded",
  OTHER: "Other",
};

/** Shown even at zero, so it is plain that the three platforms are counted. */
const ALWAYS_SHOWN = new Set<BookingChannel>(["WEB", "ANDROID", "IOS"]);

/**
 * Where the bookings in the chosen dates came from.
 *
 * One set of sources, old system or new: an old-system booking counts under
 * Website or Dashboard exactly as a new one would. An app booking from a build
 * that did not send X-Client-Platform is "platform not recorded" rather than
 * spread across web, Android and iOS by guesswork.
 *
 * This card counts EVERY booking made in the range, subscription visits
 * included. The other Home cards leave visits out because they count
 * operational jobs; this one is asking a different question and its total is
 * higher for that reason, not by mistake.
 */
export function SourcesPanel({
  data,
  loading,
  error,
  onRetry,
  rangeLabel,
}: {
  data?: HomeSources;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  rangeLabel: string;
}) {
  const rows = (data?.channels ?? [])
    .filter((row) => ALWAYS_SHOWN.has(row.channel) || row.count > 0)
    .sort((a, b) => b.count - a.count);
  const total = data?.total ?? 0;
  const appNotRecorded = rows.some((row) => row.channel === "APP_NOT_RECORDED");

  return (
    <DashboardPanel
      title="Bookings by source"
      subtitle={`Bookings made ${rangeLabel} · Includes subscription visits`}
      extra={!loading && !error && data ? <div className="jf-big-number">{INR.format(total)}</div> : null}
    >
      {error ? (
        <PanelError onRetry={onRetry} />
      ) : loading || !data ? (
        <PanelLoading rows={6} />
      ) : total === 0 ? (
        <PanelEmpty>No bookings in this period</PanelEmpty>
      ) : (
        <>
          <div className="jf-sources">
            {rows.map((row) => (
              <div key={row.channel} className="jf-source">
                <span>{LABELS[row.channel] ?? LABELS.OTHER}</span>
                <div className="jf-source-track" aria-hidden="true">
                  <div style={{ width: `${(row.count / total) * 100}%` }} />
                </div>
                <span>{INR.format(row.count)}</span>
                <span>{((row.count / total) * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
          {appNotRecorded && (
            <p className="jf-source-note">App versions before 14 Sep did not record the platform</p>
          )}
        </>
      )}
    </DashboardPanel>
  );
}
