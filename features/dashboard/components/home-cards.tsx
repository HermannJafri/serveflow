"use client";

import Link from "next/link";
import { Skeleton, Tooltip } from "antd";
import { RightOutlined } from "@ant-design/icons";
import { statusColor } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";
import type { HomeBookingSummary, HomeHeroSummary, HomeScheduledSummary } from "../services/dashboard-service";

const INR = new Intl.NumberFormat("en-IN");
const count = (n: number) => INR.format(Math.round(n));

/** Indian short scale — ₹4.2K, ₹3.1L, ₹1.2Cr — as on the rest of Home. */
function rupees(n: number): string {
  const abs = Math.abs(n);
  const short = (v: number, unit: string) => `₹${v >= 100 ? Math.round(v) : Number(v.toFixed(1))}${unit}`;
  if (abs >= 1e7) return short(n / 1e7, "Cr");
  if (abs >= 1e5) return short(n / 1e5, "L");
  if (abs >= 1e3) return short(n / 1e3, "K");
  return `₹${INR.format(Math.round(n))}`;
}

/** Full amounts stay visible for reconciliation, even in a narrow column. */
function rupeesExact(n: number): string {
  return `₹${INR.format(Math.round(n))}`;
}

interface BreakdownRow {
  key: string;
  label: string;
  value: string;
  color: string;
  /** Fraction of the card total shown in the tooltip. */
  share: number;
  /** Exact booked or scheduled value. */
  exact?: string;
  sub?: React.ReactNode;
  /** Opens just this part — Bookings narrowed to these bookings. */
  href?: string;
}

/** Home's four groups, as the bookings a card's row opens. */
export type HomeBucketKey = "completed" | "processing" | "pending" | "cancelled";
/** Where a card and its rows lead; built by Home from its own dates, state and hub. */
export type BookingsLink = (bucket?: HomeBucketKey) => string;

/** Gives each row its own link, for a card whose rows are Home's four groups. */
function linkRows(rows: BreakdownRow[], link?: BookingsLink): BreakdownRow[] {
  return link ? rows.map((row) => ({ ...row, href: link(row.key as HomeBucketKey) })) : rows;
}

function BreakdownCard({
  title, value, exact, caption, detail, rows, loading, error, href,
}: {
  title: string;
  value: string;
  exact?: string;
  caption: React.ReactNode;
  detail?: React.ReactNode;
  rows: BreakdownRow[];
  loading: boolean;
  error: boolean;
  href: string;
}) {
  // A linked total and individually linked statuses must be siblings.
  const split = rows.some((row) => row.href);
  const top = (
    <>
      <div className="jf-metric-heading">{title}<RightOutlined aria-hidden="true" /></div>
      {loading ? (
        <Skeleton.Input size="small" />
      ) : (
        <div className="jf-metric-value">
          <span className={value.length > 10 ? "jf-long-total" : undefined}>{error ? "—" : value}</span>
          {!error && exact && <small>{exact}</small>}
        </div>
      )}
      <div className="jf-metric-caption">{error ? "Couldn’t load" : caption}</div>
    </>
  );

  const content = (
    <>
      {split ? (
        <Link href={href} className="jf-metric-top">{top}</Link>
      ) : (
        <div className="jf-metric-top">{top}</div>
      )}
      {loading ? <Skeleton title={false} paragraph={{ rows: 4 }} /> : !error && (
        <>
          <div className="jf-breakdown">
            {rows.map((row) => {
              const body = (
                <>
                  <span className="jf-status"><i style={{ backgroundColor: row.color }} />{row.label}</span>
                  <span className="jf-status-value">
                    {row.exact && <small>{row.exact}</small>}
                    {row.value}
                  </span>
                </>
              );
              const description = (
                <>
                  {row.sub && <div>{row.sub}</div>}
                  <div>{(row.share * 100).toFixed(1)}% of total</div>
                </>
              );
              return (
                <Tooltip key={row.key} title={description} trigger={["hover", "focus"]}>
                  {row.href ? (
                    <Link href={row.href} className="jf-breakdown-row">{body}</Link>
                  ) : (
                    <div className="jf-breakdown-row">{body}</div>
                  )}
                </Tooltip>
              );
            })}
          </div>
          {detail && <div className="jf-metric-detail">{detail}</div>}
        </>
      )}
    </>
  );

  return split ? (
    <div className="jf-metric">{content}</div>
  ) : (
    <Link className="jf-metric" href={href}>{content}</Link>
  );
}

/**
 * Rupees of the bookings made in the chosen dates, split by where each one
 * stands now.
 *
 * "Booked value", not revenue: work that was cancelled is in this total, the
 * same as the old admin's Orders Overview counted it, because the question is
 * how much work came in — and the rows below say how much of it survived. The
 * Sales report answers the other question, what was actually billed.
 */
export function RevenueBreakdownCard({
  data,
  loading,
  error,
  rangeLabel,
  link,
}: {
  data?: HomeBookingSummary;
  loading: boolean;
  error: boolean;
  rangeLabel: string;
  link?: BookingsLink;
}) {
  const mode = useThemeStore((s) => s.mode);
  const money = data?.money ?? null;
  const total = money?.total ?? 0;
  const share = (v: number) => (total > 0 ? v / total : 0);

  const payments = money && (
    <>
      Cash {rupees(money.completedCash)} · Online {rupees(money.completedOnline)}
      {money.completedNotRecorded > 0 && ` · Unrecorded ${rupees(money.completedNotRecorded)}`}
    </>
  );

  const rows: BreakdownRow[] = money
    ? [
        {
          key: "completed",
          label: "Completed",
          value: rupeesExact(money.completed),
          color: statusColor("success", mode),
          share: share(money.completed),
          sub: payments,
        },
        {
          key: "processing",
          label: "Processing",
          value: rupeesExact(money.processing),
          color: statusColor("active", mode),
          share: share(money.processing),
        },
        {
          key: "pending",
          label: "Pending",
          value: rupeesExact(money.pending),
          color: statusColor("pending", mode),
          share: share(money.pending),
        },
        {
          key: "cancelled",
          label: "Cancelled",
          value: rupeesExact(money.cancelled),
          color: statusColor("danger", mode),
          share: share(money.cancelled),
        },
      ]
    : [];

  return (
    <BreakdownCard
      title="Booked value"
      value={rupeesExact(total)}
      caption={`Booked on ${rangeLabel}`}
      detail={money && (
        <>
          {payments}
          {money.packagesSold > 0 && <div>Includes {rupees(money.packagesSold)} in packages</div>}
        </>
      )}
      rows={linkRows(rows, link)}
      loading={loading}
      error={error || (!loading && Boolean(data) && !money)}
      // The Bookings report, not Sales: it is the one that totals booked value
      // off the same bookings, so the card and the page it opens agree.
      href="/reports/bookings"
    />
  );
}

/** The same split as Revenue, in bookings instead of rupees. */
export function BookingBreakdownCard({
  data,
  loading,
  error,
  rangeLabel,
  link,
}: {
  data?: HomeBookingSummary;
  loading: boolean;
  error: boolean;
  rangeLabel: string;
  link?: BookingsLink;
}) {
  const mode = useThemeStore((s) => s.mode);
  const counts = data?.counts;
  const total = counts?.total ?? 0;
  const share = (v: number) => (total > 0 ? v / total : 0);

  const rows: BreakdownRow[] = counts
    ? [
        { key: "completed", label: "Completed", value: count(counts.completed), color: statusColor("success", mode), share: share(counts.completed) },
        {
          key: "processing",
          label: "Processing",
          value: count(counts.processing),
          color: statusColor("active", mode),
          share: share(counts.processing),
          sub: "A hero is assigned or the work is under way",
        },
        {
          key: "pending",
          label: "Pending",
          value: count(counts.pending),
          color: statusColor("pending", mode),
          share: share(counts.pending),
          sub: "No hero yet, on hold, or waiting for payment",
        },
        { key: "cancelled", label: "Cancelled", value: count(counts.cancelled), color: statusColor("danger", mode), share: share(counts.cancelled) },
      ]
    : [];

  return (
    <BreakdownCard
      title="Bookings"
      value={count(total)}
      caption={`Booked on ${rangeLabel}`}
      detail={counts && counts.packages > 0 ? `Plus ${count(counts.packages)} ${counts.packages === 1 ? "package" : "packages"} sold` : null}
      rows={linkRows(rows, link)}
      loading={loading}
      error={error}
      href={link ? link() : "/bookings"}
    />
  );
}

/**
 * The work due on the chosen dates: bookings by their service date, not by the
 * day they were made as on the two cards beside it. How many, what they are
 * worth, and how many are done, cancelled or still waiting. The rupees appear
 * only for someone who may see revenue.
 */
export function ScheduledWorkCard({
  data,
  loading,
  error,
  rangeLabel,
  link,
}: {
  data?: HomeScheduledSummary;
  loading: boolean;
  error: boolean;
  rangeLabel: string;
  link?: BookingsLink;
}) {
  const mode = useThemeStore((s) => s.mode);
  const counts = data?.counts;
  const money = data?.money ?? null;
  const total = counts?.total ?? 0;
  const share = (v: number) => (total > 0 ? v / total : 0);
  const worth = (bucket: "completed" | "processing" | "pending" | "cancelled") =>
    money ? { exact: rupeesExact(money[bucket]) } : {};

  const rows: BreakdownRow[] = counts
    ? [
        {
          key: "completed",
          label: "Completed",
          value: count(counts.completed),
          ...worth("completed"),
          color: statusColor("success", mode),
          share: share(counts.completed),
        },
        {
          key: "processing",
          label: "In progress",
          value: count(counts.processing),
          ...worth("processing"),
          color: statusColor("active", mode),
          share: share(counts.processing),
          sub: "A hero is assigned or the work is under way",
        },
        {
          key: "pending",
          label: "Pending",
          value: count(counts.pending),
          ...worth("pending"),
          color: statusColor("pending", mode),
          share: share(counts.pending),
          sub: "No hero yet, on hold, or waiting for payment",
        },
        {
          key: "cancelled",
          label: "Cancelled",
          value: count(counts.cancelled),
          ...worth("cancelled"),
          color: statusColor("danger", mode),
          share: share(counts.cancelled),
        },
      ]
    : [];

  return (
    <BreakdownCard
      title="Scheduled work"
      value={count(total)}
      exact={money ? rupeesExact(money.total) : undefined}
      caption={`Due on ${rangeLabel}`}
      detail={data && data.packageVisits > 0 ? `Includes ${count(data.packageVisits)} package ${data.packageVisits === 1 ? "visit" : "visits"}` : null}
      rows={linkRows(rows, link)}
      loading={loading}
      error={error}
      href={link ? link() : "/bookings"}
    />
  );
}

/**
 * Heroes on the chosen dates, counted the way Hero Attendance counts them —
 * the same records, day rules and shift lengths — so the two never disagree.
 * One day is people; a longer range is hero-days, every hero for every day.
 * The parts add up: active + absent = total, and on a job + not on a job +
 * half day = active.
 */
export function HeroCard({
  data,
  loading,
  error,
  rangeLabel,
}: {
  data?: HomeHeroSummary;
  loading: boolean;
  error: boolean;
  rangeLabel: string;
}) {
  const mode = useThemeStore((s) => s.mode);
  const total = data?.heroDays ?? 0;
  const multiDay = (data?.days ?? 1) > 1;
  const share = (v: number) => (total > 0 ? v / total : 0);

  const rows: BreakdownRow[] = data
    ? [
        {
          key: "active",
          label: "Active",
          value: count(data.active),
          color: statusColor("success", mode),
          share: share(data.active),
          sub: `Punched in · ${count(data.fullDays)} full${
            data.belowHalfDay > 0 ? ` · ${count(data.belowHalfDay)} under the half-day mark` : ""
          }${multiDay ? ` · ${count(data.uniqueActive)} heroes` : ""}`,
        },
        {
          key: "on-job",
          label: "On a job",
          value: count(data.onJob),
          color: statusColor("active", mode),
          share: share(data.onJob),
          sub: "Did at least one booking or task",
        },
        { key: "free", label: "Not on a job", value: count(data.notOnJob), color: statusColor("muted", mode), share: share(data.notOnJob) },
        {
          key: "half-day",
          label: "Half day",
          value: count(data.halfDay),
          color: statusColor("pending", mode),
          share: share(data.halfDay),
          sub: "As on Hero Attendance",
        },
        {
          key: "absent",
          label: "Absent",
          value: count(data.absent),
          color: statusColor("danger", mode),
          share: share(data.absent),
          sub: "Did not punch in",
        },
      ]
    : [];

  return (
    <BreakdownCard
      title="Heroes"
      value={count(total)}
      caption={multiDay ? `Hero-days · ${rangeLabel}` : `Roster · ${rangeLabel}`}
      detail={data && (
        <>
          {multiDay && <div>{count(data.heroes)} heroes × {data.days} days · {count(data.uniqueActive)} active heroes</div>}
          {count(data.fullDays)} full {data.fullDays === 1 ? "day" : "days"}
          {data.belowHalfDay > 0 && ` · ${count(data.belowHalfDay)} below half day`}
        </>
      )}
      rows={rows}
      loading={loading}
      error={error}
      href="/hra/leaves"
    />
  );
}
