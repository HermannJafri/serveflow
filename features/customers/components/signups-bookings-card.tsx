"use client";

import type { ReactNode } from "react";
import { Button, Card, Tooltip, Typography } from "antd";
import { CalendarOutlined, UserAddOutlined } from "@ant-design/icons";
import type { BookingSplit, MetaSent, SignupSplit } from "../types";
import { LEAD_SOURCE_LABEL, isLeadSource } from "../lib/lead-source";

const { Text } = Typography;

interface Props {
  /** "Today", or the days the list is filtered to ("3 Oct", "1 Oct – 3 Oct"). */
  period: string;
  signups?: SignupSplit;
  /** Undefined from a backend older than the booking split: the card then shows signups only. */
  bookings?: BookingSplit;
  /** What Meta should have been told on the same days. */
  meta?: MetaSent;
  /** Points the list at today's sign-ups; only offered when the card shows today. */
  onShowThem?: () => void;
}

interface Platform {
  key: string;
  label: string;
  /** The Registered from tag colour, so a tile reads as the same thing as the tag. */
  color: string;
  signups: number | null;
  bookings: number | null;
  hint?: string;
}

/**
 * Who signed up and who booked, on the same days, per platform.
 *
 * Each platform is one tile, "24 / 10": accounts opened there over bookings
 * made there. They are different people as often as not - a booking today can
 * come from a customer who joined last year - so the pair is two counts side
 * by side, not a conversion rate, and the legend says which is which.
 *
 * A platform with nothing on either side is left out; on most days that is
 * iOS or the old app, and a row of 0 / 0 tiles hides the ones that matter.
 */
export function SignupsBookingsCard({ period, signups, bookings, meta, onShowThem }: Props) {
  const showBookings = !!bookings;
  const platforms: Platform[] = [
    { key: "web", label: "Website", color: "#2f54eb", signups: signups?.web ?? 0, bookings: bookings?.web ?? 0 },
    { key: "android", label: "Android", color: "#52c41a", signups: signups?.android ?? 0, bookings: bookings?.android ?? 0 },
    { key: "ios", label: "iOS", color: "#722ed1", signups: signups?.ios ?? 0, bookings: bookings?.ios ?? 0 },
    { key: "admin", label: "Admin", color: "#1677ff", signups: signups?.admin ?? 0, bookings: bookings?.admin ?? 0 },
    {
      key: "old",
      label: "Old app version",
      color: "#8c8c8c",
      signups: signups?.notRecorded ?? 0,
      bookings: bookings?.appNotRecorded ?? 0,
      hint: "From an app version older than 14 Sep, which does not say whether it is Android, iOS or the website",
    },
    {
      key: "other",
      label: "Visits & other",
      color: "#8c8c8c",
      signups: null,
      bookings: bookings?.other ?? 0,
      hint: "Bookings no sign-up can match: package and subscription visits, offline settlements, and imported orders with no source",
    },
  ].filter((p) => (p.signups ?? 0) > 0 || (showBookings && (p.bookings ?? 0) > 0));

  const nothing = (signups?.total ?? 0) === 0 && (bookings?.total ?? 0) === 0;
  const lowerPeriod = period === "Today" ? "today" : `on ${period}`;

  return (
    <Card size="small" styles={{ body: { padding: "14px 18px" } }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <Text
          type="secondary"
          style={{ fontSize: 12, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase" }}
        >
          {period}
        </Text>
        {onShowThem && (signups?.total ?? 0) > 0 ? (
          <Button size="small" type="link" style={{ paddingInline: 0 }} onClick={onShowThem}>
            Show today&apos;s sign-ups
          </Button>
        ) : null}
      </div>

      <div style={{ display: "flex", gap: 36, flexWrap: "wrap", marginTop: 6 }}>
        <Headline icon={<UserAddOutlined />} value={signups?.total ?? 0} label="Registered" />
        {showBookings ? (
          <Headline icon={<CalendarOutlined />} value={bookings!.total} label="Bookings" />
        ) : null}
      </div>

      {nothing ? (
        <Text type="secondary" style={{ display: "block", marginTop: 10 }}>
          {showBookings
            ? `Nobody has signed up or booked ${lowerPeriod} yet.`
            : `Nobody has signed up ${lowerPeriod} yet.`}
        </Text>
      ) : (
        <>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
            {platforms.map((p) => {
              const tile = <PlatformTile platform={p} showBookings={showBookings} />;
              // Tooltip needs a DOM child to hang its hover handlers on.
              return p.hint ? (
                <Tooltip key={p.key} title={p.hint}>
                  <div>{tile}</div>
                </Tooltip>
              ) : (
                <div key={p.key}>{tile}</div>
              );
            })}
          </div>
          {signups?.bySource ? <SourceStrip bySource={signups.bySource} bookingsBySource={bookings?.bySource} /> : null}
          {meta ? <MetaStrip meta={meta} /> : null}
          {showBookings ? (
            <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
              {"Each tile: sign-ups / "}
              <span style={{ color: "var(--jf-primary-text)" }}>bookings</span>
              {` made ${lowerPeriod} from that platform. Admin bookings are the office's.`}
            </Text>
          ) : null}
        </>
      )}
    </Card>
  );
}

/** A dot colour per source, matching the Source tag in the list below. */
const SOURCE_DOT: Record<string, string> = {
  INSTAGRAM: "#eb2f96",
  FACEBOOK: "#2f54eb",
  WHATSAPP: "#52c41a",
  GOOGLE: "#faad14",
  DASHBOARD: "#1677ff",
  DIRECT: "#8c8c8c",
  OTHER: "#bfbfbf",
  NOT_RECORDED: "#d9d9d9",
};

/**
 * The same sign-ups by where the customer came from: Instagram, Facebook,
 * WhatsApp, Google, Direct (found us without a campaign), Dashboard (opened
 * by the office). Largest first; a source with nobody is left out.
 */
function SourceStrip({ bySource, bookingsBySource }: { bySource: Record<string, number>; bookingsBySource?: Record<string, number> }) {
  // Sign-ups over bookings, as the platform tiles read; a source with only
  // bookings on these days (a customer who joined earlier) is shown too.
  const keys = new Set([...Object.keys(bySource), ...Object.keys(bookingsBySource ?? {})]);
  const rows = [...keys]
    .map((key) => [key, bySource[key] ?? 0, bookingsBySource?.[key] ?? 0] as const)
    .filter(([, n, b]) => n > 0 || b > 0)
    .sort((a, b) => (a[0] === "NOT_RECORDED" ? 1 : b[0] === "NOT_RECORDED" ? -1 : b[1] - a[1]));
  if (rows.length === 0) return null;
  const hint: Record<string, string> = {
    DIRECT: "Found us without a campaign: a Play Store search, the website typed in, or a link with no source",
    DASHBOARD: "Opened by the office",
    OTHER: "A campaign link from somewhere we do not name",
    NOT_RECORDED: "Opened before the source was recorded",
  };
  return (
    <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--jf-border-subtle)" }}>
      <Text type="secondary" style={{ fontSize: 12, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase" }}>
        {bookingsBySource ? "Sign-ups / bookings by source" : "Registered by source"}
      </Text>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
        {rows.map(([key, n, booked]) => {
          const label = isLeadSource(key) ? LEAD_SOURCE_LABEL[key] : key === "NOT_RECORDED" ? "Not recorded" : key;
          const tile = (
            <div
              style={{
                minWidth: 100,
                padding: "8px 12px",
                borderRadius: 10,
                border: "1px solid var(--jf-border-subtle)",
                background: "var(--jf-surface-muted)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: 99, background: SOURCE_DOT[key] ?? "#bfbfbf", flex: "none" }} />
                <Text style={{ fontSize: 12.5, color: "var(--jf-text-secondary)" }}>{label}</Text>
              </div>
              <div style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 6 }}>
                <span style={{ fontSize: 20, fontWeight: 600, color: "var(--jf-text)" }}>{n}</span>
                {bookingsBySource ? (
                  <>
                    <span style={{ fontSize: 16, color: "var(--jf-text-muted)" }}>/</span>
                    <span style={{ fontSize: 20, fontWeight: 600, color: "var(--jf-primary-text)" }}>{booked}</span>
                  </>
                ) : null}
              </div>
            </div>
          );
          return hint[key] ? (
            <Tooltip key={key} title={hint[key]}>
              <div>{tile}</div>
            </Tooltip>
          ) : (
            <div key={key}>{tile}</div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * What Meta (Events Manager) should show for the same days, from our records.
 *
 * Only some bookings and sign-ups are Meta's business, so these are not the
 * tiles above: sign-ups count only from the apps, purchases only bookings
 * placed for good with an amount, BookingCompleted only app bookings and
 * package visits. Events Manager's own Purchase can read higher than ours
 * because an Android booking reaches it twice (the phone and our server).
 */
function MetaStrip({ meta }: { meta: MetaSent }) {
  const { purchase } = meta;
  const doubled = meta.eventsManagerPurchase - purchase.expected;
  return (
    <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--jf-border-subtle)" }}>
      <Tooltip title="Every event we sent to Meta on these days. Compare it with Meta Events Manager, not Ads Manager: Ads Manager's Results count only purchases Meta credits to an ad click.">
        <Text type="secondary" style={{ fontSize: 12, fontWeight: 600, letterSpacing: 0.6, textTransform: "uppercase" }}>
          Should show in Events Manager
        </Text>
      </Tooltip>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
        <MetaTile
          label="Complete registration"
          value={meta.completeRegistration}
          hint="New customers who signed up in the Android or iPhone app. Website and office sign-ups are not sent."
        />
        <MetaTile
          label="Purchase"
          value={purchase.expected}
          hint={`Bookings placed for good with an amount: office ${purchase.office}, website ${purchase.website}, Android app ${purchase.android}, iPhone app ${purchase.ios}. Cancelled-before-sending office/website ones and unpaid online ones are not counted.`}
        />
        <MetaTile
          label="BookingCompleted"
          value={meta.bookingCompleted}
          hint="Bookings placed in the app (not packages bought) and package visits. Office and website bookings do not send this."
        />
      </div>
      {doubled > 0 ? (
        <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
          {`Events Manager can list Purchase as ${meta.eventsManagerPurchase}: ${doubled} Android booking${doubled === 1 ? "" : "s"} reach it from the phone and from our server. Ads count each booking once.`}
        </Text>
      ) : null}
    </div>
  );
}

function MetaTile({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <Tooltip title={hint}>
      <div
        style={{
          minWidth: 112,
          padding: "8px 12px",
          borderRadius: 10,
          border: "1px solid var(--jf-border-subtle)",
          background: "var(--jf-surface-muted)",
        }}
      >
        <Text style={{ fontSize: 12.5, color: "var(--jf-text-secondary)" }}>{label}</Text>
        <div style={{ marginTop: 2, fontSize: 20, fontWeight: 600, color: "var(--jf-text)" }}>{value}</div>
      </div>
    </Tooltip>
  );
}

function Headline({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
      <span style={{ fontSize: 18, color: "var(--jf-text-secondary)" }}>{icon}</span>
      <span style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.1, color: "var(--jf-text)" }}>
        {value.toLocaleString("en-IN")}
      </span>
      <Text type="secondary">{label}</Text>
    </div>
  );
}

function PlatformTile({ platform, showBookings }: { platform: Platform; showBookings: boolean }) {
  return (
    <div
      style={{
        minWidth: 112,
        padding: "8px 12px",
        borderRadius: 10,
        border: "1px solid var(--jf-border-subtle)",
        background: "var(--jf-surface-muted)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: 99, background: platform.color, flex: "none" }} />
        <Text style={{ fontSize: 12.5, color: "var(--jf-text-secondary)" }}>{platform.label}</Text>
      </div>
      <div style={{ marginTop: 2, display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ fontSize: 20, fontWeight: 600, color: "var(--jf-text)" }}>
          {platform.signups === null ? "—" : platform.signups}
        </span>
        {showBookings ? (
          <>
            <span style={{ fontSize: 16, color: "var(--jf-text-muted)" }}>/</span>
            <span style={{ fontSize: 20, fontWeight: 600, color: "var(--jf-primary-text)" }}>
              {platform.bookings}
            </span>
          </>
        ) : null}
      </div>
    </div>
  );
}
