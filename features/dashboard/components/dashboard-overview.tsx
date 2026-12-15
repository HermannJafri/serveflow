"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dayjs from "dayjs";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Avatar, Button } from "antd";
import {
  ArrowRightOutlined,
  BarChartOutlined,
  CalendarOutlined,
  CustomerServiceOutlined,
  LockOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import {
  Line,
  LineChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  chartChrome,
  palette,
  type SemanticPalette,
} from "@/constants/brand";
import type { CashPending } from "@/features/cash-collection/services/cash-service";
import type { TimeBucket } from "@/features/reports/types";
import { useAccess } from "@/features/access/hooks/use-access";
import { useThemeStore } from "@/stores/theme-store";
import type { ThemeMode } from "@/types";
import { DashboardPanel, PanelEmpty, PanelError, PanelLoading } from "./dashboard-panel";
import {
  BookingBreakdownCard, HeroCard, RevenueBreakdownCard, ScheduledWorkCard, type BookingsLink, type HomeBucketKey,
} from "./home-cards";
import { HomeFilters, type HomeFilterValue } from "./home-filters";
import { SourcesPanel } from "./sources-panel";
import { WhoBookedPanel } from "./who-booked-panel";
import { HeroLeaderboardPanel } from "./hero-leaderboard-panel";
import {
  fillDailySeries,
  loadCashOutstanding,
  loadCustomerGrowth,
  loadHomeBookings,
  loadHomeHeroes,
  loadHomeHeroLeaderboard,
  loadHomeScheduled,
  loadHomeSources,
  percentChange,
  presetRange,
  windowBetween,
} from "../services/dashboard-service";

// ── Formatting ─────────────────────────────────────────────────────────────

const INR = new Intl.NumberFormat("en-IN");

function formatCount(n: number): string {
  return INR.format(Math.round(n));
}

function formatINR(n: number): string {
  return `₹${INR.format(Math.round(n))}`;
}

function bucketLabel(bucket: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(bucket)) return dayjs(bucket).format("D MMM");
  if (/^\d{4}-\d{2}$/.test(bucket)) return dayjs(`${bucket}-01`).format("MMM YYYY");
  return bucket;
}

function formatDelta(delta: number | null): string {
  if (delta === null) return "No previous signups";
  if (Math.abs(delta) < 0.05) return "No change";
  return `${delta > 0 ? "+" : "−"}${Math.abs(delta).toFixed(Math.abs(delta) < 10 ? 1 : 0)}%`;
}

function initials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : parts[0].slice(0, 2)).toUpperCase();
}

function tooltipProps(p: SemanticPalette) {
  return {
    contentStyle: {
      background: p.surfaceRaised,
      border: `1px solid ${p.border}`,
      borderRadius: 10,
      boxShadow: p.shadowRaised,
      fontSize: 12,
      padding: "8px 12px",
    },
    labelStyle: { color: p.text, fontWeight: 600, marginBottom: 4 },
    itemStyle: { color: p.textSecondary, padding: 0 },
  };
}

/** Two panels side by side, or one full-width when the role can only see one. */
function Split({
  main,
  side,
  variant = "1-1",
}: {
  main?: React.ReactNode;
  side?: React.ReactNode;
  variant?: "sources" | "1-1";
}) {
  const present = [main, side].filter(Boolean);
  if (present.length === 0) return null;
  if (present.length === 1) return <>{present[0]}</>;
  return (
    <div className={variant === "sources" ? "jf-home-pair jf-home-sources" : "jf-home-pair"}>
      {main}
      {side}
    </div>
  );
}

function PanelLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="jf-panel-link">
      {children} <ArrowRightOutlined />
    </Link>
  );
}

// ── Panels ─────────────────────────────────────────────────────────────────

function CashPanel({
  data,
  loading,
  error,
  onRetry,
}: {
  data?: CashPending;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const top = useMemo(
    () => (data?.heroes ?? []).slice().sort((a, b) => b.totalOwed - a.totalOwed).slice(0, 5),
    [data],
  );

  return (
    <DashboardPanel
      title="Cash with heroes"
      subtitle="Collected on cash bookings, not yet settled"
      extra={<PanelLink href="/cash-collection">Settle cash</PanelLink>}
      flush
    >
      {error ? (
        <PanelError onRetry={onRetry} />
      ) : loading || !data ? (
        <div style={{ padding: "0 20px" }}>
          <PanelLoading rows={5} />
        </div>
      ) : (
        <>
          <div className="jf-cash-total">
            <div className="jf-big-number">{formatINR(data.totalPending)}</div>
            <div className="jf-big-caption">
              Held by {formatCount(data.heroes.length)} {data.heroes.length === 1 ? "hero" : "heroes"}
            </div>
          </div>
          {top.length === 0 ? (
            <PanelEmpty>All cash is settled</PanelEmpty>
          ) : (
            <div className="jf-list">
              {top.map((h) => (
                <div key={h.heroId} className="jf-list-row">
                  <Avatar size={32} src={h.profilePhotoUrl || undefined}>
                    {initials(h.name)}
                  </Avatar>
                  <div className="jf-list-main">
                    <div className="jf-list-title">{h.name ?? "Unnamed hero"}</div>
                    <div className="jf-list-sub">
                      {formatCount(h.bookingsCount)} {h.bookingsCount === 1 ? "booking" : "bookings"}
                      {h.phone ? ` · ${h.phone}` : ""}
                    </div>
                  </div>
                  <span className="jf-list-amount">{formatINR(h.totalOwed)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </DashboardPanel>
  );
}

function CustomerGrowthPanel({
  series,
  total,
  delta,
  previous,
  comparison,
  period,
  loading,
  error,
  onRetry,
  mode,
}: {
  series: TimeBucket[];
  total: number;
  delta: number | null | undefined;
  previous: number;
  comparison: string;
  period: string;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  mode: ThemeMode;
}) {
  const p = palette(mode);
  const chrome = chartChrome(mode);

  return (
    <DashboardPanel
      title="New customers"
      subtitle={`Signups · ${period}`}
      extra={<PanelLink href="/reports/users">Users report</PanelLink>}
    >
      {error ? (
        <PanelError onRetry={onRetry} />
      ) : loading ? (
        <PanelLoading rows={6} />
      ) : (
        <>
          <div className="jf-big-number">{formatCount(total)}</div>
          <div className="jf-big-caption">
            {delta !== undefined && <span>{formatDelta(delta)} · </span>}
            {formatCount(previous)} {comparison}
          </div>
          {series.length > 1 && total > 0 && (
            <ResponsiveContainer width="100%" height={192}>
              <LineChart data={series} margin={{ top: 16, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke={chrome.grid} />
                <XAxis
                  dataKey="bucket"
                  tickFormatter={bucketLabel}
                  tick={{ fill: chrome.axis, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: chrome.axis, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={40}
                />
                <ChartTooltip
                  {...tooltipProps(p)}
                  cursor={{ stroke: p.border }}
                  labelFormatter={(label) => bucketLabel(String(label))}
                  formatter={(value) => [formatCount(Number(value ?? 0)), "Signups"]}
                />
                <Line dataKey="count" name="Signups" stroke={p.primary} strokeWidth={2}
                  type="monotone" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </>
      )}
    </DashboardPanel>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────

const QUICK_LINKS = [
  { href: "/bookings", label: "Bookings", icon: <CalendarOutlined /> },
  { href: "/heroes", label: "Heroes", icon: <ThunderboltOutlined /> },
  { href: "/customers", label: "Customers", icon: <TeamOutlined /> },
  { href: "/cash-collection", label: "Cash collection", icon: <WalletOutlined /> },
  { href: "/support", label: "Support chat", icon: <CustomerServiceOutlined /> },
  { href: "/reports", label: "Reports", icon: <BarChartOutlined /> },
];

export function DashboardOverview() {
  const router = useRouter();
  const mode = useThemeStore((s) => s.mode);
  // A state or hub narrows the Home summaries to one place.
  const [filters, setFilters] = useState<HomeFilterValue>(() => ({ preset: "today", ...presetRange("today") }));
  const win = useMemo(() => windowBetween(filters.from, filters.to), [filters.from, filters.to]);
  const todayKey = dayjs().format("YYYY-MM-DD");
  const homeFilters = { from: filters.from, to: filters.to, stateId: filters.stateId, hubId: filters.hubId };
  const singleDay = win.days === 1;
  const start = dayjs(filters.from);
  const end = dayjs(filters.to);
  const period = singleDay
    ? start.format("D MMM YYYY")
    : `${start.format(start.year() === end.year() ? "D MMM" : "D MMM YYYY")} – ${end.format("D MMM YYYY")}`;
  const rangeLabel = singleDay ? (filters.from === todayKey ? "today" : `on ${period}`) : period;
  const comparison = singleDay
    ? filters.from === todayKey ? "yesterday" : `on ${dayjs(win.prevFrom).format("D MMM YYYY")}`
    : `in the previous ${win.days} days`;

  // Every block on Home is granted on its own (Access Control → Overview → Home).
  const { can, canView } = useAccess();
  const canRevenue = can("home.revenue");
  const canBookingsTrend = can("home.bookings-trend");
  const canCustomers = can("home.customers");
  const canPipeline = can("home.pipeline");
  const canHeroes = can("home.heroes");
  const canCash = can("home.cash");
  const canSources = can("home.sources");
  const canLeaderboard = can("home.leaderboard");
  // The bookings card: the old trend key or the old pipeline key both open it.
  const canBookingCard = canBookingsTrend || canPipeline;
  const canReports = canRevenue || canBookingsTrend || canCustomers;
  const canBookings = canPipeline;

  // Preserve the previous result while the new period loads.
  const customers = useQuery({
    queryKey: ["home", "customers", homeFilters],
    queryFn: () => loadCustomerGrowth(win, {stateId: filters.stateId, hubId: filters.hubId}),
    enabled: canCustomers,
    placeholderData: keepPreviousData,
  });

  // The three cards and the two panels under them follow every filter.
  // Bookings and heroes are live, so they refresh each minute as work comes in.
  const homeBookings = useQuery({
    queryKey: ["home", "bookings-summary", filters.from, filters.to, filters.stateId, filters.hubId],
    queryFn: () => loadHomeBookings(homeFilters),
    enabled: canRevenue || canBookingCard,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
  // The same bookings card's people, counted by service date instead.
  const scheduled = useQuery({
    queryKey: ["home", "scheduled", filters.from, filters.to, filters.stateId, filters.hubId],
    queryFn: () => loadHomeScheduled(homeFilters),
    enabled: canRevenue || canBookingCard,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
  const heroSummary = useQuery({
    queryKey: ["home", "heroes", filters.from, filters.to, filters.stateId, filters.hubId],
    queryFn: () => loadHomeHeroes(homeFilters),
    enabled: canHeroes,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
  const sources = useQuery({
    queryKey: ["home", "sources", filters.from, filters.to, filters.stateId, filters.hubId],
    queryFn: () => loadHomeSources(homeFilters),
    enabled: canSources,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  });
  const leaderboard = useQuery({
    queryKey: ["home", "hero-leaderboard", filters.from, filters.to, filters.stateId, filters.hubId],
    queryFn: () => loadHomeHeroLeaderboard(homeFilters),
    enabled: canLeaderboard,
    placeholderData: keepPreviousData,
  });
  const cash = useQuery({
    queryKey: ["home", "cash", homeFilters],
    queryFn: () => loadCashOutstanding(homeFilters),
    enabled: canCash,
    refetchInterval: 5 * 60_000,
  });

  const customerSeries = useMemo(
    () => (customers.data ? fillDailySeries(customers.data.current.series, win.dateFrom, win.dateTo) : []),
    [customers.data, win.dateFrom, win.dateTo],
  );
  // Signups are summed from the series rather than read from `summary`, so
  // the number is always "joined in this window" whatever `summary` counts.
  const signups = customerSeries.reduce((sum, b) => sum + b.count, 0);
  const prevSignups = (customers.data?.previous.series ?? []).reduce((sum, b) => sum + b.count, 0);

  const hasAnyData = canReports || canBookings || canHeroes || canCash || canSources || canLeaderboard;
  const showFilters = canReports || canBookingCard || canHeroes || canSources || canLeaderboard;
  const quickLinks = QUICK_LINKS.filter((l) => canView(l.href));

  // Each card opens Bookings holding what it counted: the same dates, read
  // the same way (made on, or due on), state and hub, and the row's group.
  const BUCKET_STATUS: Record<HomeBucketKey, string> = {
    completed: "COMPLETED", processing: "PROCESSING_ANY", pending: "PENDING_ANY", cancelled: "CANCELLED_ANY",
  };
  const bookingsLink = (basis: "BOOKED" | "JOB"): BookingsLink => (bucket) => {
    const query = new URLSearchParams({ from: filters.from, to: filters.to, basis, kind: "SINGLE" });
    if (bucket) query.set("status", BUCKET_STATUS[bucket]);
    if (filters.stateId || filters.hubId) {
      query.set("region", "home");
      if (filters.stateId) query.set("stateId", String(filters.stateId));
      if (filters.hubId) query.set("hubId", String(filters.hubId));
    }
    return `/bookings?${query.toString()}`;
  };

  const kpis: React.ReactNode[] = [];
  // Keep the order when a role has just a subset of the summaries.
  if (canRevenue) {
    kpis.push(
      <RevenueBreakdownCard
        key="revenue"
        data={homeBookings.data}
        loading={homeBookings.isLoading}
        error={homeBookings.isError}
        rangeLabel={period}
        link={canView("/bookings") ? bookingsLink("BOOKED") : undefined}
      />,
    );
  }
  if (canBookingCard) {
    kpis.push(
      <BookingBreakdownCard
        key="bookings"
        data={homeBookings.data}
        loading={homeBookings.isLoading}
        error={homeBookings.isError}
        rangeLabel={period}
        link={canView("/bookings") ? bookingsLink("BOOKED") : undefined}
      />,
    );
  }
  if (canRevenue || canBookingCard) {
    kpis.push(
      <ScheduledWorkCard
        key="scheduled"
        data={scheduled.data}
        loading={scheduled.isLoading}
        error={scheduled.isError}
        rangeLabel={period}
        link={canView("/bookings") ? bookingsLink("JOB") : undefined}
      />,
    );
  }
  if (canHeroes) {
    kpis.push(
      <HeroCard
        key="heroes"
        data={heroSummary.data}
        loading={heroSummary.isLoading}
        error={heroSummary.isError}
        rangeLabel={period}
      />,
    );
  }

  return (
    <div className="jf-overview">
      <header className="jf-overview-hero">
        <div>
          <h2>Operations overview</h2>
          <p>{singleDay ? start.format("dddd, D MMMM YYYY") : period}</p>
        </div>
        {canView("/bookings") && (
          <Button type="primary" icon={<CalendarOutlined />} onClick={() => router.push("/bookings")}>
            Manage bookings
          </Button>
        )}
      </header>
      {showFilters && <HomeFilters value={filters} onChange={setFilters} />}

      {!hasAnyData ? (
        <DashboardPanel title="Nothing to show yet">
          <PanelEmpty>
            <div style={{ maxWidth: 420 }}>
              <LockOutlined style={{ fontSize: 22, marginBottom: 8 }} />
              <div>
                None of the Home blocks have been given to you yet. A
                super admin can grant access under <strong>Admin → Access Control</strong>.
              </div>
            </div>
          </PanelEmpty>
        </DashboardPanel>
      ) : null}

      {kpis.length > 0 ? <div className="jf-kpi-grid">{kpis}</div> : null}

      {/* Who placed the bookings beside where they came from: both read the
          bookings made in these dates, so they sit together as one row. */}
      <Split
        variant="sources"
        main={
          canBookingCard && (
            <WhoBookedPanel
              data={homeBookings.data}
              loading={homeBookings.isLoading}
              error={homeBookings.isError}
              onRetry={() => void homeBookings.refetch()}
              rangeLabel={rangeLabel}
            />
          )
        }
        side={
          canSources && (
            <SourcesPanel
              data={sources.data}
              loading={sources.isLoading}
              error={sources.isError}
              onRetry={() => void sources.refetch()}
              rangeLabel={rangeLabel}
            />
          )
        }
      />

      {canLeaderboard ? (
        <HeroLeaderboardPanel
          heroes={leaderboard.data ?? []}
          loading={leaderboard.isLoading}
          error={leaderboard.isError}
          onRetry={() => void leaderboard.refetch()}
          rangeLabel={rangeLabel}
        />
      ) : null}

      <Split
        main={
          canCash && (
            <CashPanel
              data={cash.data}
              loading={cash.isLoading}
              error={cash.isError}
              onRetry={() => void cash.refetch()}
            />
          )
        }
        side={
          canCustomers && (
            <CustomerGrowthPanel
              series={customerSeries}
              total={signups}
              period={period}
              previous={prevSignups}
              comparison={comparison}
              delta={customers.data ? percentChange(signups, prevSignups) : undefined}
              loading={customers.isLoading}
              error={customers.isError}
              onRetry={() => void customers.refetch()}
              mode={mode}
            />
          )
        }
      />

      {quickLinks.length > 0 ? (
        <>
          <h2 className="jf-section-label">Quick links</h2>
          <div className="jf-quick-grid">
            {quickLinks.map((link) => (
              <Link key={link.href} href={link.href} className="jf-quick">
                <span className="jf-quick-icon">{link.icon}</span>
                {link.label}
              </Link>
            ))}
          </div>
        </>
      ) : null}

      {hasAnyData && (
        <details className="jf-footnote">
          <summary>How these figures are counted</summary>
          {(canBookingCard || canRevenue) && (
            <p>Booked value and bookings use the date a booking was made. Booked value includes cancellations.
              Scheduled work uses the service date. Processing includes assigned jobs and work under way.
              Pending includes unassigned jobs, holds and bookings awaiting payment.</p>
          )}
          {canSources && <p>Sources include subscription visits and combine older website and office bookings with their current channels.</p>}
          {canHeroes && <p>Heroes follow Hero Attendance. Active heroes have punched in. “On a job” means they worked on at least one booking or task. A range counts each hero once per day.</p>}
          {canLeaderboard && <p>The leaderboard uses completion dates and incentives credited during the period.</p>}
          {canCustomers && <p>Customer signups cover the selected dates in the selected region.</p>}
          {canCash && <p>Cash with heroes includes unsettled payments collected in the selected dates and region.</p>}
        </details>
      )}
    </div>
  );
}
