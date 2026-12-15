"use client";

import { useId } from "react";
import Link from "next/link";
import { Skeleton, Tooltip } from "antd";
import { ArrowDownOutlined, ArrowUpOutlined, RightOutlined } from "@ant-design/icons";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { palette } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";

export type KpiTone = "primary" | "info" | "warning" | "success" | "danger";

export interface KpiCardProps {
  title: string;
  value: string;
  icon: React.ReactNode;
  tone?: KpiTone;
  /** Percent change vs the previous period. `null` = no baseline ("new"). */
  delta?: number | null;
  /** Whether a rising number is good news (revenue) or bad (cancellations). */
  goodWhen?: "up" | "down";
  /** Short context line under the value, e.g. "₹1.2L collected". */
  hint?: React.ReactNode;
  /** Values for the background sparkline, oldest first. */
  sparkline?: number[];
  loading?: boolean;
  /** Makes the whole card a link to the screen that owns the number. */
  href?: string;
}

function DeltaPill({ delta, goodWhen }: { delta: number | null; goodWhen: "up" | "down" }) {
  if (delta === null) {
    return (
      <Tooltip title="Nothing to compare against in the previous period">
        <span className="jf-delta jf-delta-flat">New</span>
      </Tooltip>
    );
  }
  const rounded = Math.abs(delta) < 10 ? delta.toFixed(1) : Math.round(delta).toString();
  if (Math.abs(delta) < 0.05) {
    return <span className="jf-delta jf-delta-flat">0%</span>;
  }
  const up = delta > 0;
  const good = up === (goodWhen === "up");
  return (
    <span className={`jf-delta ${good ? "jf-delta-good" : "jf-delta-bad"}`}>
      {up ? <ArrowUpOutlined /> : <ArrowDownOutlined />}
      {rounded.replace("-", "")}%
    </span>
  );
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const gradientId = useId().replace(/:/g, "");
  const data = values.map((v, i) => ({ i, v }));
  return (
    <div className="jf-kpi-spark" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="v"
            stroke={color}
            strokeWidth={1.75}
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function KpiCard({
  title,
  value,
  icon,
  tone = "primary",
  delta,
  goodWhen = "up",
  hint,
  sparkline,
  loading,
  href,
}: KpiCardProps) {
  const mode = useThemeStore((s) => s.mode);
  const p = palette(mode);
  const color = {
    primary: p.primary,
    info: p.info,
    warning: p.warning,
    success: p.success,
    danger: p.danger,
  }[tone];

  const showSpark = !loading && sparkline && sparkline.length > 1 && sparkline.some((v) => v > 0);

  const card = (
    <div className="jf-kpi" style={{ "--kpi-color": color } as React.CSSProperties}>
      <div className="jf-kpi-head">
        <span className="jf-kpi-icon">{icon}</span>
        <span className="jf-kpi-title">{title}</span>
        {href ? <RightOutlined className="jf-kpi-chevron" /> : null}
      </div>

      {loading ? (
        <Skeleton.Input active size="small" style={{ marginTop: 14, width: 120, height: 28 }} />
      ) : (
        <div className="jf-kpi-value">{value}</div>
      )}

      <div className="jf-kpi-foot">
        {!loading && delta !== undefined ? <DeltaPill delta={delta} goodWhen={goodWhen} /> : null}
        {!loading && hint ? <span className="jf-kpi-hint">{hint}</span> : null}
      </div>

      {showSpark ? <Sparkline values={sparkline!} color={color} /> : <div className="jf-kpi-spark-empty" />}
    </div>
  );

  return href ? (
    <Link href={href} className="jf-kpi-link" aria-label={`${title}: ${value}. Open ${title}`}>
      {card}
    </Link>
  ) : (
    card
  );
}
