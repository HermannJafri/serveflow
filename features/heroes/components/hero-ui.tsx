"use client";

import { Avatar, Tag, Tooltip, Typography } from "antd";
import { StarFilled, UserOutlined } from "@ant-design/icons";
import type { Hero } from "../types";

const { Text } = Typography;

/**
 * The one state a hero is in, as the office reads it.
 *
 * The backend keeps two things apart — where the hero is in verification
 * (`status`) and whether the account is switched on (`isActive`) — which reads
 * as two answers to one question. These are the collapsed states the
 * `accountState` list filter resolves, in the same words.
 */
export const ACCOUNT_STATES = [
  { value: "ACTIVE", label: "Active", color: "var(--jf-success)", hint: "Verified and switched on" },
  { value: "PENDING", label: "Pending", color: "var(--jf-warning)", hint: "Signed up, not verified yet" },
  { value: "INACTIVE", label: "Inactive", color: "var(--jf-danger)", hint: "Switched off by the office" },
  { value: "SUSPENDED", label: "Suspended", color: "var(--jf-danger)", hint: "Suspended" },
  { value: "REJECTED", label: "Rejected", color: "var(--jf-text-secondary)", hint: "Application rejected" },
  { value: "DELETED", label: "Deleted", color: "var(--jf-text-secondary)", hint: "Account closed; can be restored" },
] as const;

export type AccountState = (typeof ACCOUNT_STATES)[number]["value"];

/** Mirrors the backend's ACCOUNT_STATE_WHERE, so a row's badge matches its filter. */
export function accountStateOf(hero: Hero): AccountState {
  if (hero.deletedAt) return "DELETED";
  if (hero.status === "SUSPENDED") return "SUSPENDED";
  if (hero.status === "REJECTED") return "REJECTED";
  if (!hero.isActive) return "INACTIVE";
  return hero.status === "VERIFIED" ? "ACTIVE" : "PENDING";
}

export function stateMeta(state: AccountState) {
  return ACCOUNT_STATES.find((item) => item.value === state)!;
}

/** A soft pill: a dot and the state's name, tinted in its colour. */
export function HeroStateBadge({ hero, size = "default" }: { hero: Hero; size?: "default" | "large" }) {
  const meta = stateMeta(accountStateOf(hero));
  return (
    <Tooltip title={meta.hint}>
      <span
        className="hx-pill"
        style={{
          color: meta.color,
          background: "color-mix(in srgb, currentColor 10%, transparent)",
          borderColor: "color-mix(in srgb, currentColor 25%, transparent)",
          fontSize: size === "large" ? 13 : 12,
        }}
      >
        <span className="hx-dot" style={{ background: meta.color }} />
        {meta.label}
      </span>
    </Tooltip>
  );
}

/** Things worth flagging beside the state: blacklisted, spot-check, duty. */
export function HeroFlags({ hero }: { hero: Hero }) {
  return (
    <>
      {hero.isBlacklisted ? <Tag color="red" style={{ margin: 0 }}>Blacklisted</Tag> : null}
      {hero.needsSpotCheck ? <Tag color="orange" style={{ margin: 0 }}>Spot-check</Tag> : null}
      {hero.canCheckInAnywhere ? <Tag color="blue" style={{ margin: 0 }}>Check-in anywhere</Tag> : null}
      {hero.teamEligible === false ? <Tag color="purple" style={{ margin: 0 }}>Works alone</Tag> : null}
    </>
  );
}

export function HeroAvatar({ hero, size = 40 }: { hero: Hero; size?: number }) {
  const online = hero.dutyStatus === "ONLINE";
  return (
    <span className="hx-avatar" style={{ width: size, height: size }}>
      <Avatar size={size} src={hero.profilePhotoUrl} icon={<UserOutlined />} style={{ background: "var(--jf-primary)" }}>
        {hero.name?.[0]}
      </Avatar>
      {online ? <span className="hx-online" title="On duty" /> : null}
    </span>
  );
}

export function HeroRating({ hero }: { hero: Hero }) {
  const rating = Number(hero.rating ?? 0);
  if (!hero.totalRatings) return <Text type="secondary" style={{ fontSize: 12 }}>No ratings</Text>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      <StarFilled style={{ color: "#F59E0B", fontSize: 12 }} />
      <Text strong style={{ fontSize: 13 }}>{rating.toFixed(1)}</Text>
      <Text type="secondary" style={{ fontSize: 11 }}>({hero.totalRatings})</Text>
    </span>
  );
}

/** A titled block in the profile. */
export function Section({ title, extra, children }: { title: React.ReactNode; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="hx-section">
      <div className="hx-section-head">
        <span className="hx-section-title">{title}</span>
        {extra}
      </div>
      {children}
    </section>
  );
}

/** Label over value, in a grid that wraps to one column on a phone. */
export function InfoGrid({ items }: { items: { label: string; value: React.ReactNode; wide?: boolean }[] }) {
  return (
    <div className="hx-grid">
      {items.map((item) => (
        <div key={item.label} className={item.wide ? "hx-field hx-field--wide" : "hx-field"}>
          <div className="hx-label">{item.label}</div>
          <div className="hx-value">
            {item.value === null || item.value === undefined || item.value === "" ? <span className="hx-empty">Not given</span> : item.value}
          </div>
        </div>
      ))}
    </div>
  );
}
