"use client";

import { useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Avatar, Badge, Button, Empty, Input, Segmented, Select, Skeleton, Tooltip, Typography, theme } from "antd";
import {
  AppstoreOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  EnvironmentOutlined,
  ExclamationCircleOutlined,
  PauseCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
  ToolOutlined,
  UnorderedListOutlined,
  UserAddOutlined,
  UserOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { getLiveBoard } from "../services/bookings-service";
import type { LiveBooking, LiveStep, PaymentStatus } from "../types";

const { Text } = Typography;

// ── What a job is doing ──────────────────────────────────────────────────────

/** The seven steps the backend reports, in order. */
const STEPS: { key: LiveStep; label: string }[] = [
  { key: "BOOKED", label: "Booked" },
  { key: "ASSIGNED", label: "Assigned" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "ON_THE_WAY", label: "On the way" },
  { key: "ARRIVED", label: "Arrived" },
  { key: "WORKING", label: "Working" },
  { key: "PAYMENT", label: "Payment" },
];

/**
 * The stages an operator thinks in. Seven steps are what the hero app records;
 * six columns are what someone running the day needs: who still needs a hero,
 * who has one, who is travelling, who is at the door, and what is finished.
 */
type Stage = "WAITING" | "ASSIGNED" | "ON_THE_WAY" | "ON_SITE" | "DONE" | "CANCELLED";

const STAGES: { key: Stage; label: string; hint: string; icon: ReactNode }[] = [
  { key: "WAITING", label: "Needs a hero", hint: "Booked, no hero yet (or waiting for payment)", icon: <UserAddOutlined /> },
  { key: "ASSIGNED", label: "Hero assigned", hint: "Assigned or accepted, not left yet", icon: <UserOutlined /> },
  { key: "ON_THE_WAY", label: "On the way", hint: "Hero is travelling to the customer", icon: <EnvironmentOutlined /> },
  { key: "ON_SITE", label: "At the site", hint: "Arrived, working, or collecting payment", icon: <ToolOutlined /> },
  { key: "DONE", label: "Done", hint: "Completed today", icon: <CheckCircleOutlined /> },
  { key: "CANCELLED", label: "Cancelled", hint: "Called off today", icon: <CloseCircleOutlined /> },
];

function stageOf(booking: LiveBooking): Stage {
  if (booking.settled === "CANCELLED") return "CANCELLED";
  if (booking.settled === "DONE") return "DONE";
  switch (booking.step) {
    case "BOOKED":
      return "WAITING";
    case "ASSIGNED":
    case "ACCEPTED":
      return "ASSIGNED";
    case "ON_THE_WAY":
      return "ON_THE_WAY";
    default:
      return "ON_SITE";
  }
}

/** Steps before the hero is at the door: past the start time, a job here is late. */
const BEFORE_ARRIVAL = new Set<LiveStep>(["BOOKED", "ASSIGNED", "ACCEPTED", "ON_THE_WAY"]);

const SUBSCRIPTION_SOURCES = new Set(["TASK_RUNNER_VISIT", "PACKAGE_VISIT"]);

const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  UNPAID: "Unpaid",
  PENDING: "Payment pending",
  PAID: "Paid",
  PARTIALLY_PAID: "Part paid",
  FAILED: "Payment failed",
  REFUNDED: "Refunded",
  PARTIALLY_REFUNDED: "Partly refunded",
};

/** When the job is due to start, in India time; null without a date and time. */
function startsAt(booking: LiveBooking): number | null {
  if (!booking.scheduledDate || !booking.fromTime) return null;
  const at = dayjs(`${booking.scheduledDate}T${booking.fromTime}:00+05:30`);
  return at.isValid() ? at.valueOf() : null;
}

/** Minutes past the start time for a job the hero has not reached yet; 0 when not late. */
function lateBy(booking: LiveBooking, now: number): number {
  // A job that is over cannot still be running late, whatever hour it ended at.
  if (booking.settled || booking.onHold || !BEFORE_ARRIVAL.has(booking.step)) return 0;
  const start = startsAt(booking);
  if (start === null || now <= start) return 0;
  return Math.floor((now - start) / 60_000);
}

function clock(time: string): string {
  return dayjs(`2000-01-01T${time}`).format("h:mm A");
}

function at(iso: string | null | undefined): string {
  return iso ? dayjs(iso).format("h:mm A") : "";
}

function duration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** One line saying where the job is, in plain words, with the time it got there. */
function statusLine(booking: LiveBooking): string {
  const t = booking.stepTimes;
  if (booking.settled === "CANCELLED") return `Cancelled${booking.settledAt ? ` at ${at(booking.settledAt)}` : ""}`;
  if (booking.settled === "DONE") return `Completed${booking.settledAt ? ` at ${at(booking.settledAt)}` : ""}`;
  if (booking.onHold) return "On hold";
  switch (booking.step) {
    case "BOOKED":
      return booking.status === "PENDING_PAYMENT" ? "Waiting for the customer to pay" : "Waiting for a hero";
    case "ASSIGNED":
      return `Waiting for the hero to accept${t.ASSIGNED ? ` · assigned ${at(t.ASSIGNED)}` : ""}`;
    case "ACCEPTED":
      return `Accepted${t.ACCEPTED ? ` ${at(t.ACCEPTED)}` : ""} · not left yet`;
    case "ON_THE_WAY":
      return `On the way${t.ON_THE_WAY ? ` since ${at(t.ON_THE_WAY)}` : ""}`;
    case "ARRIVED":
      return `Arrived${t.ARRIVED ? ` at ${at(t.ARRIVED)}` : ""}`;
    case "WORKING":
      return `Working${t.WORKING ? ` since ${at(t.WORKING)}` : ""}`;
    case "PAYMENT":
      return `Collecting payment${t.PAYMENT ? ` · asked ${at(t.PAYMENT)}` : ""}`;
    default:
      return "";
  }
}

function serviceTitle(booking: LiveBooking): string {
  return booking.services.length ? booking.services.join(", ") : "Service";
}

// ── Styles ───────────────────────────────────────────────────────────────────

const CSS = `
.lt { display: flex; flex-direction: column; gap: 14px; }
.lt-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; }
.lt-top-left, .lt-top-right { min-width: 0; max-width: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px; }
.lt-live { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--lt-muted); white-space: nowrap; }

.lt-kpis { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
.lt-kpi { text-align: left; border: 1px solid var(--lt-border); background: var(--lt-bg); border-radius: 12px;
  padding: 10px 12px; cursor: pointer; display: flex; flex-direction: column; gap: 2px; font: inherit; color: inherit;
  transition: border-color .15s ease, box-shadow .15s ease; position: relative; overflow: hidden; }
.lt-kpi::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 3px; background: var(--k); }
.lt-kpi:hover { border-color: var(--k); }
.lt-kpi:focus-visible { outline: 2px solid var(--k); outline-offset: 2px; }
.lt-kpi.is-on { border-color: var(--k); box-shadow: 0 0 0 1px var(--k) inset; background: var(--lt-soft); }
.lt-kpi-label { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--lt-muted); }
.lt-kpi-label .anticon { color: var(--k); }
.lt-kpi-value { font-size: 22px; font-weight: 700; line-height: 1.2; font-variant-numeric: tabular-nums; }
.lt-kpi.is-zero .lt-kpi-value { color: var(--lt-muted); font-weight: 600; }

.lt-board { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(270px, 1fr); gap: 12px;
  overflow-x: auto; padding-bottom: 6px; align-items: start; }
.lt-col { background: var(--lt-soft); border: 1px solid var(--lt-border); border-radius: 12px; display: flex;
  flex-direction: column; min-height: 140px; max-height: calc(100vh - 330px); }
.lt-col-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px;
  border-bottom: 1px solid var(--lt-border); position: sticky; top: 0; }
.lt-col-title { display: flex; align-items: center; gap: 8px; font-weight: 600; }
.lt-col-title .anticon { color: var(--k); }
.lt-col-count { min-width: 24px; padding: 0 8px; border-radius: 10px; background: var(--lt-bg); border: 1px solid var(--lt-border);
  font-size: 12px; text-align: center; font-variant-numeric: tabular-nums; }
.lt-col-body { padding: 10px; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; }
.lt-col-empty { padding: 18px 8px; text-align: center; font-size: 12px; color: var(--lt-muted); }

.lt-card { background: var(--lt-bg); border: 1px solid var(--lt-border); border-radius: 10px; padding: 10px 12px;
  cursor: pointer; display: flex; flex-direction: column; gap: 6px; transition: box-shadow .15s ease, border-color .15s ease; }
.lt-card:hover { box-shadow: 0 4px 14px rgba(0,0,0,.08); border-color: var(--k); }
.lt-card:focus-visible { outline: 2px solid var(--k); outline-offset: 2px; }
.lt-card.is-late { border-color: var(--lt-late); box-shadow: 0 0 0 1px var(--lt-late) inset; }
.lt-card.is-muted { opacity: .72; }
.lt-row1 { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.lt-time { font-weight: 700; font-variant-numeric: tabular-nums; }
.lt-date { font-size: 11px; color: var(--lt-muted); margin-left: 6px; font-weight: 500; }
.lt-amount { font-size: 12px; color: var(--lt-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.lt-service { font-weight: 600; line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.lt-sub { font-size: 12px; color: var(--lt-muted); display: flex; flex-wrap: wrap; gap: 2px 8px; }
.lt-hero { display: flex; align-items: center; gap: 6px; font-size: 12.5px; min-width: 0; }
.lt-hero-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lt-nohero { color: var(--lt-warn); font-weight: 600; font-size: 12.5px; display: inline-flex; gap: 6px; align-items: center; }
.lt-status { font-size: 12px; color: var(--lt-text); display: flex; align-items: center; gap: 6px; }
.lt-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.lt-chip { font-size: 11px; line-height: 18px; padding: 0 7px; border-radius: 9px; border: 1px solid var(--c); color: var(--c);
  background: color-mix(in srgb, var(--c) 10%, transparent); white-space: nowrap; }

.lt-progress { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; }
.lt-seg { height: 4px; border-radius: 2px; background: var(--lt-rail); }
.lt-seg.is-done { background: var(--k); }
.lt-seg.is-now { background: var(--k); animation: lt-pulse 1.6s ease-in-out infinite; }
@keyframes lt-pulse { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }

.lt-list { display: flex; flex-direction: column; gap: 8px; }
.lt-line { display: grid; grid-template-columns: 110px minmax(200px, 1.4fr) minmax(170px, 1fr) minmax(380px, 2fr) 110px;
  gap: 14px; align-items: center; border: 1px solid var(--lt-border); border-left: 4px solid var(--k);
  background: var(--lt-bg); border-radius: 10px; padding: 10px 14px; cursor: pointer; }
.lt-line:hover { box-shadow: 0 4px 14px rgba(0,0,0,.08); }
.lt-line:focus-visible { outline: 2px solid var(--k); outline-offset: 2px; }
.lt-line.is-late { border-color: var(--lt-late); border-left-color: var(--lt-late); }
.lt-list-wrap { overflow-x: auto; }
.lt-list-inner { min-width: 1050px; }
.lt-steps { display: grid; grid-template-columns: repeat(7, 1fr); position: relative; }
.lt-steps::before { content: ""; position: absolute; left: 7%; right: 7%; top: 6px; height: 2px; background: var(--lt-rail); }
.lt-stp { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; text-align: center; }
.lt-dot { width: 14px; height: 14px; border-radius: 50%; background: var(--lt-bg); border: 2px solid var(--lt-rail); z-index: 1; }
.lt-stp.is-done .lt-dot { background: var(--k); border-color: var(--k); }
.lt-stp.is-now .lt-dot { border-color: var(--k); box-shadow: 0 0 0 4px color-mix(in srgb, var(--k) 22%, transparent); background: var(--lt-bg); }
.lt-stp-label { font-size: 11px; color: var(--lt-muted); line-height: 1.2; }
.lt-stp.is-done .lt-stp-label { color: var(--lt-text); }
.lt-stp.is-now .lt-stp-label { color: var(--k); font-weight: 600; }
.lt-stp-at { font-size: 10.5px; color: var(--lt-muted); font-variant-numeric: tabular-nums; min-height: 14px; }

@media (prefers-reduced-motion: reduce) { .lt-seg.is-now { animation: none; } }
`;

// ── Pieces ───────────────────────────────────────────────────────────────────

function Chip({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="lt-chip" style={{ "--c": color } as CSSProperties}>
      {children}
    </span>
  );
}

function Flags({ booking, late, today, colors }: { booking: LiveBooking; late: number; today: string; colors: Colors }) {
  return (
    <div className="lt-chips">
      {late > 0 ? <Chip color={colors.late}>Late {duration(late)}</Chip> : null}
      {booking.onHold ? <Chip color={colors.warn}>On hold</Chip> : null}
      {booking.carriedOver ? (
        <Chip color={colors.gold}>
          From {booking.scheduledDate && booking.scheduledDate !== today ? dayjs(booking.scheduledDate).format("D MMM") : "earlier"}
        </Chip>
      ) : null}
      {SUBSCRIPTION_SOURCES.has(booking.source) ? <Chip color={colors.purple}>Package visit</Chip> : null}
    </div>
  );
}

function HeroLine({ booking, color }: { booking: LiveBooking; color: string }) {
  if (!booking.hero) {
    return (
      <span className="lt-nohero">
        <ExclamationCircleOutlined /> No hero yet
      </span>
    );
  }
  const team = booking.team.map((m) => m.name).filter((n): n is string => Boolean(n));
  return (
    <span className="lt-hero">
      <Avatar size={20} src={booking.hero.profilePhotoUrl ?? undefined} style={{ background: color, fontSize: 11, flex: "none" }}>
        {(booking.hero.name ?? "H").trim().charAt(0).toUpperCase()}
      </Avatar>
      <span className="lt-hero-name">
        {booking.hero.name ?? `Hero #${booking.hero.id}`}
        {booking.hero.hub ? <Text type="secondary"> · {booking.hero.hub.name}</Text> : null}
      </span>
      {team.length ? (
        <Tooltip title={team.join(", ")}>
          <Text type="secondary" style={{ fontSize: 12, flex: "none" }}>
            +{team.length}
          </Text>
        </Tooltip>
      ) : null}
    </span>
  );
}

function MiniProgress({ booking }: { booking: LiveBooking }) {
  const current = STEPS.findIndex((s) => s.key === booking.step);
  // Pulses only while the job is moving; a held or finished job shows where
  // it stopped, and a cancelled one lights nothing.
  const live = !booking.settled && !booking.onHold;
  const segClass = (i: number) => {
    if (booking.settled === "CANCELLED") return "lt-seg";
    if (i < current) return "lt-seg is-done";
    if (i === current) return live ? "lt-seg is-now" : "lt-seg is-done";
    return "lt-seg";
  };
  return (
    <div className="lt-progress" aria-hidden>
      {STEPS.map((step, i) => (
        <span key={step.key} className={segClass(i)} />
      ))}
    </div>
  );
}

function FullSteps({ booking }: { booking: LiveBooking }) {
  const current = STEPS.findIndex((s) => s.key === booking.step);
  if (booking.settled === "CANCELLED") {
    return <Text type="secondary">Cancelled{booking.settledAt ? ` at ${at(booking.settledAt)}` : ""} — no steps to show</Text>;
  }
  return (
    <div className="lt-steps">
      {STEPS.map((step, i) => {
        const state = i < current || booking.settled === "DONE" ? "is-done" : i === current ? "is-now" : "";
        return (
          <div key={step.key} className={`lt-stp ${state}`}>
            <span className="lt-dot" />
            <span className="lt-stp-label">{step.label}</span>
            <span className="lt-stp-at">{at(booking.stepTimes[step.key])}</span>
          </div>
        );
      })}
    </div>
  );
}

function openProps(onOpen: () => void) {
  return {
    role: "button" as const,
    tabIndex: 0,
    onClick: onOpen,
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onOpen();
      }
    },
  };
}

function Amount({ booking }: { booking: LiveBooking }) {
  return (
    <span className="lt-amount">
      ₹{booking.payment.amount.toLocaleString("en-IN")} · {PAYMENT_LABEL[booking.payment.status] ?? booking.payment.status}
    </span>
  );
}

function when(booking: LiveBooking, today: string) {
  return (
    <>
      <span className="lt-time">{booking.fromTime ? clock(booking.fromTime) : "No time"}</span>
      {booking.scheduledDate && booking.scheduledDate !== today ? (
        <span className="lt-date">{dayjs(booking.scheduledDate).format("D MMM")}</span>
      ) : !booking.scheduledDate ? (
        <span className="lt-date">No date</span>
      ) : null}
    </>
  );
}

function BoardCard({ booking, today, now, color, colors, onSelect }: CardProps) {
  const late = lateBy(booking, now);
  const muted = Boolean(booking.settled);
  return (
    <div
      className={`lt-card${late ? " is-late" : ""}${muted ? " is-muted" : ""}`}
      style={{ "--k": color } as CSSProperties}
      aria-label={`Booking ${booking.bookingNo}: ${statusLine(booking)}`}
      {...openProps(() => onSelect(booking.id))}
    >
      <div className="lt-row1">
        <span>{when(booking, today)}</span>
        <Amount booking={booking} />
      </div>
      <div className="lt-service">{serviceTitle(booking)}</div>
      <div className="lt-sub">
        <span>#{booking.bookingNo}</span>
        <span>{booking.customer.name}</span>
        <span>{booking.city.name}</span>
      </div>
      <HeroLine booking={booking} color={color} />
      <MiniProgress booking={booking} />
      <div className="lt-status">
        <ClockCircleOutlined style={{ color }} />
        {statusLine(booking)}
      </div>
      <Flags booking={booking} late={late} today={today} colors={colors} />
    </div>
  );
}

function ListRow({ booking, today, now, color, colors, onSelect }: CardProps) {
  const late = lateBy(booking, now);
  return (
    <div
      className={`lt-line${late ? " is-late" : ""}`}
      style={{ "--k": color } as CSSProperties}
      aria-label={`Booking ${booking.bookingNo}: ${statusLine(booking)}`}
      {...openProps(() => onSelect(booking.id))}
    >
      <div>{when(booking, today)}</div>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <div className="lt-service">{serviceTitle(booking)}</div>
        <div className="lt-sub">
          <span>#{booking.bookingNo}</span>
          <span>{booking.customer.name}</span>
          <span>{booking.city.name}</span>
        </div>
        <Flags booking={booking} late={late} today={today} colors={colors} />
      </div>
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <HeroLine booking={booking} color={color} />
        <span className="lt-status">{statusLine(booking)}</span>
      </div>
      <FullSteps booking={booking} />
      <div style={{ textAlign: "right" }}>
        <Amount booking={booking} />
      </div>
    </div>
  );
}

interface Colors {
  late: string;
  warn: string;
  gold: string;
  purple: string;
}

interface CardProps {
  booking: LiveBooking;
  today: string;
  now: number;
  color: string;
  colors: Colors;
  onSelect: (bookingId: number) => void;
}

// ── The tab ──────────────────────────────────────────────────────────────────

type DayScope = "TODAY" | "EARLIER" | "ALL";
type Focus = Stage | "ALL" | "LATE" | "HOLD";
type View = "board" | "list";

const VIEW_KEY = "jf.liveTracker.view";

/**
 * Bookings → Live Tracker: the day's work at a glance.
 *
 * Counts across the top say how the day stands and double as filters; the
 * board puts every job in the column of the stage it is at, the list shows
 * each job's full trail with the time of every step. Hero app steps arrive
 * over the dashboard socket (bookings-view.tsx refreshes every ["bookings", …]
 * query on a booking event), and the board re-reads every 30 seconds so
 * "late" stays current between events.
 */
export function LiveTrackerTab({ onSelect }: { onSelect: (bookingId: number) => void }) {
  const { token } = theme.useToken();
  const [scope, setScope] = useState<DayScope>("TODAY");
  const [focus, setFocus] = useState<Focus>("ALL");
  const [search, setSearch] = useState("");
  const [stateId, setStateId] = useState<number | "ALL">("ALL");
  // The chosen view is a per-person convenience, remembered on this browser.
  const [view, setView] = useState<View>(() => {
    try {
      const saved = typeof window === "undefined" ? null : window.localStorage.getItem(VIEW_KEY);
      return saved === "list" ? "list" : "board";
    } catch {
      return "board";
    }
  });
  const changeView = (next: View) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* nothing to do */
    }
  };

  const { data, isLoading, isError, isFetching, refetch, dataUpdatedAt } = useQuery({
    queryKey: ["bookings", "live"],
    queryFn: getLiveBoard,
    refetchInterval: 30_000,
  });
  const bookings = useMemo(() => data?.bookings ?? [], [data]);
  const today = data?.today ?? "";
  // "Late" is measured against the moment the board was fetched, so every
  // card on it agrees and the view stays a pure function of its data.
  const now = dataUpdatedAt;

  const colors: Colors = {
    late: token.colorError,
    warn: token.colorWarning,
    gold: token.colorWarningText,
    purple: token.colorPrimaryText,
  };
  const stageColor: Record<Stage, string> = {
    WAITING: token.colorWarning,
    ASSIGNED: token.colorPrimaryText,
    ON_THE_WAY: "#13a8a8",
    ON_SITE: token.colorPrimaryText,
    DONE: token.colorSuccess,
    CANCELLED: token.colorTextQuaternary,
  };

  const states = useMemo(() => {
    const names = new Map<number, string>();
    for (const b of bookings) if (b.state) names.set(b.state.id, b.state.name);
    return [...names.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [bookings]);

  const inState = useMemo(
    () => bookings.filter((b) => stateId === "ALL" || b.state?.id === stateId),
    [bookings, stateId],
  );
  const earlierCount = useMemo(() => inState.filter((b) => b.scheduledDate !== today).length, [inState, today]);
  const todayCount = inState.length - earlierCount;

  // Everything the counts describe: the chosen days and state. Search narrows
  // what is on screen, not what the day looks like, so it is applied after.
  const scoped = useMemo(
    () =>
      inState.filter((b) =>
        scope === "ALL" ? true : scope === "TODAY" ? b.scheduledDate === today : b.scheduledDate !== today,
      ),
    [inState, scope, today],
  );

  const counts = useMemo(() => {
    const tally: Record<Focus, number> = {
      ALL: scoped.length, LATE: 0, HOLD: 0,
      WAITING: 0, ASSIGNED: 0, ON_THE_WAY: 0, ON_SITE: 0, DONE: 0, CANCELLED: 0,
    };
    for (const b of scoped) {
      tally[stageOf(b)] += 1;
      if (lateBy(b, now) > 0) tally.LATE += 1;
      if (b.onHold && !b.settled) tally.HOLD += 1;
    }
    return tally;
  }, [scoped, now]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return scoped.filter((b) => {
      if (focus === "LATE" && lateBy(b, now) === 0) return false;
      if (focus === "HOLD" && !(b.onHold && !b.settled)) return false;
      if (focus !== "ALL" && focus !== "LATE" && focus !== "HOLD" && stageOf(b) !== focus) return false;
      if (!query) return true;
      return [b.bookingNo, b.customer.name, b.hero?.name ?? "", b.city.name, ...b.services].some((v) =>
        v.toLowerCase().includes(query),
      );
    });
  }, [scoped, focus, search, now]);

  /** Within a stage: late first, then by start time; finished work by when it finished, latest first. */
  const sorted = useMemo(() => {
    const list = [...visible];
    list.sort((a, b) => {
      const la = lateBy(a, now);
      const lb = lateBy(b, now);
      if ((la > 0) !== (lb > 0)) return la > 0 ? -1 : 1;
      if (a.settled && b.settled) return (b.settledAt ?? "").localeCompare(a.settledAt ?? "");
      return (startsAt(a) ?? Number.MAX_SAFE_INTEGER) - (startsAt(b) ?? Number.MAX_SAFE_INTEGER);
    });
    return list;
  }, [visible, now]);

  const vars = {
    "--lt-border": token.colorBorderSecondary,
    "--lt-bg": token.colorBgContainer,
    "--lt-soft": token.colorFillQuaternary,
    "--lt-rail": token.colorBorder,
    "--lt-muted": token.colorTextSecondary,
    "--lt-text": token.colorText,
    "--lt-late": token.colorError,
    "--lt-warn": token.colorWarning,
  } as CSSProperties;

  const kpis: { key: Focus; label: string; icon: ReactNode; color: string; hint: string }[] = [
    { key: "ALL", label: "All jobs", icon: <AppstoreOutlined />, color: token.colorText, hint: "Everything in the chosen days" },
    ...STAGES.map((s) => ({ key: s.key as Focus, label: s.label, icon: s.icon, color: stageColor[s.key], hint: s.hint })),
    { key: "LATE", label: "Running late", icon: <ExclamationCircleOutlined />, color: token.colorError, hint: "Start time passed, hero not there yet" },
    { key: "HOLD", label: "On hold", icon: <PauseCircleOutlined />, color: colors.gold, hint: "Parked by the office" },
  ];

  const columns = STAGES.filter((s) => focus === "ALL" || focus === "LATE" || focus === "HOLD" || focus === s.key);
  const cardProps = (b: LiveBooking) => ({
    booking: b,
    today,
    now,
    color: stageColor[stageOf(b)],
    colors,
    onSelect,
  });

  return (
    <div className="lt" style={vars}>
      <style>{CSS}</style>

      <div className="lt-top">
        <div className="lt-top-left">
          <Segmented<DayScope>
            value={scope}
            onChange={(v) => setScope(v)}
            options={[
              { value: "TODAY", label: `Today (${todayCount})` },
              { value: "EARLIER", label: `Earlier, still open (${earlierCount})` },
              { value: "ALL", label: "All" },
            ]}
          />
          {states.length > 1 ? (
            <Select
              value={stateId}
              onChange={setStateId}
              style={{ width: 170 }}
              options={[{ value: "ALL" as const, label: "All states" }, ...states.map((s) => ({ value: s.id, label: s.name }))]}
            />
          ) : null}
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Booking, customer, hero, service or city"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 300, maxWidth: "100%" }}
          />
        </div>
        <div className="lt-top-right">
          {dataUpdatedAt ? (
            <span className="lt-live">
              <Badge status="processing" /> Live · {dayjs(dataUpdatedAt).format("h:mm:ss A")}
            </span>
          ) : null}
          <Tooltip title="Refresh now">
            <Button size="small" icon={<ReloadOutlined spin={isFetching} />} onClick={() => void refetch()} />
          </Tooltip>
          <Segmented<View>
            value={view}
            onChange={(v) => changeView(v)}
            options={[
              { value: "board", label: "Board", icon: <AppstoreOutlined /> },
              { value: "list", label: "List", icon: <UnorderedListOutlined /> },
            ]}
          />
        </div>
      </div>

      {scope === "TODAY" && earlierCount > 0 ? (
        <Alert
          type="warning"
          showIcon
          title={`${earlierCount} job${earlierCount === 1 ? "" : "s"} from earlier days ${earlierCount === 1 ? "is" : "are"} still open.`}
          action={
            <Button size="small" onClick={() => setScope("EARLIER")}>
              Show them
            </Button>
          }
        />
      ) : null}

      <div className="lt-kpis" role="group" aria-label="Filter by stage">
        {kpis.map((k) => (
          <Tooltip key={k.key} title={k.hint}>
            <button
              type="button"
              className={`lt-kpi${focus === k.key ? " is-on" : ""}${counts[k.key] === 0 ? " is-zero" : ""}`}
              style={{ "--k": k.color } as CSSProperties}
              aria-pressed={focus === k.key}
              onClick={() => setFocus(focus === k.key && k.key !== "ALL" ? "ALL" : k.key)}
            >
              <span className="lt-kpi-label">
                {k.icon} {k.label}
              </span>
              <span className="lt-kpi-value">{isLoading ? "–" : counts[k.key]}</span>
            </button>
          </Tooltip>
        ))}
      </div>

      {isLoading ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : isError ? (
        <Alert
          type="error"
          showIcon
          title="The live board could not be loaded."
          action={<Button size="small" onClick={() => void refetch()}>Try again</Button>}
        />
      ) : sorted.length === 0 ? (
        <Empty
          style={{ padding: "32px 0" }}
          description={
            scoped.length
              ? "No job matches this filter."
              : scope === "TODAY"
                ? "No jobs scheduled for today yet. New bookings appear here the moment they come in."
                : "Nothing to show."
          }
        />
      ) : view === "board" ? (
        <div className="lt-board">
          {columns.map((stage) => {
            const jobs = sorted.filter((b) => stageOf(b) === stage.key);
            return (
              <section key={stage.key} className="lt-col" style={{ "--k": stageColor[stage.key] } as CSSProperties}>
                <header className="lt-col-head">
                  <span className="lt-col-title">
                    {stage.icon} {stage.label}
                  </span>
                  <span className="lt-col-count">{jobs.length}</span>
                </header>
                <div className="lt-col-body">
                  {jobs.length === 0 ? (
                    <div className="lt-col-empty">Nothing here</div>
                  ) : (
                    jobs.map((b) => <BoardCard key={b.id} {...cardProps(b)} />)
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="lt-list-wrap">
          <div className="lt-list lt-list-inner">
            {sorted.map((b) => (
              <ListRow key={b.id} {...cardProps(b)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
