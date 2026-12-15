"use client";

import { Empty, theme } from "antd";
import {
  CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { AMBER, BLUE, PURPLE, chartChrome, statusColor } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";
import type { ThemeMode } from "@/types";
import type { OutcomeBreakdown, TimeBucket } from "../types";

type OutcomeKey = keyof Omit<OutcomeBreakdown, "TOTAL">;

/**
 * Task outcomes, coloured by meaning rather than by the old Chart.js palette
 * (which had "failed" in blue and "in progress" in grey). Resolved per theme
 * so segments stay distinct on the dark canvas.
 */
function outcomeColor(key: OutcomeKey, mode: ThemeMode): string {
  switch (key) {
    case "IN_PROGRESS":
      return statusColor("active", mode);
    case "COMPLETED":
      return statusColor("success", mode);
    case "FAILED":
      return statusColor("danger", mode);
    case "CANCELLED":
      return statusColor("muted", mode);
  }
}

const OUTCOME_LABELS: Record<OutcomeKey, string> = {
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

/**
 * Series roles. Call sites pass `SERIES_COLORS.count` etc. as before; the
 * chart resolves the role to a brand colour for the active theme. A raw hex
 * string is still accepted and used as-is.
 */
export const SERIES_COLORS = {
  count: "series:count",
  amount: "series:amount",
  paid: "series:paid",
} as const;

// Jiffit mode plots the brand colours themselves — a line or a bar is a shape,
// not a sentence, so Squeaky Blue and Sunny Day appear at their real values
// here rather than the darker steps text has to use.
const SERIES_BY_MODE: Record<string, Record<ThemeMode, string>> = {
  [SERIES_COLORS.count]: { light: PURPLE[800], dark: PURPLE[300], jiffit: PURPLE[800] },
  [SERIES_COLORS.amount]: { light: BLUE[600], dark: BLUE[400], jiffit: BLUE[400] },
  [SERIES_COLORS.paid]: { light: AMBER[500], dark: AMBER[300], jiffit: AMBER[400] },
};

function resolveSeriesColor(color: string, mode: ThemeMode): string {
  return SERIES_BY_MODE[color]?.[mode] ?? color;
}

export function OutcomeDonut({ outcome, height = 220 }: { outcome: OutcomeBreakdown; height?: number }) {
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.mode);
  const data = (Object.keys(OUTCOME_LABELS) as OutcomeKey[])
    .map((key) => ({ key, name: OUTCOME_LABELS[key], value: outcome[key] }))
    .filter((d) => d.value > 0);

  if (data.length === 0) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No task data" />;

  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={2} stroke="none">
          {data.map((entry) => (
            <Cell key={entry.key} fill={outcomeColor(entry.key, mode)} />
          ))}
        </Pie>
        <Tooltip
          contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: token.borderRadius }}
          labelStyle={{ color: token.colorText }}
          itemStyle={{ color: token.colorTextSecondary }}
          // Share of total alongside the count.
          formatter={(value, name) => {
            const count = Number(value ?? 0);
            return [`${count.toLocaleString("en-IN")} (${((count / total) * 100).toFixed(1)}%)`, String(name)];
          }}
        />
        <Legend
          layout="vertical"
          align="right"
          verticalAlign="middle"
          iconType="circle"
          wrapperStyle={{ color: token.colorTextSecondary, fontSize: 12.5 }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export interface TrendLine {
  dataKey: "count" | "amount" | "paid";
  name: string;
  /** A `SERIES_COLORS` role, or any CSS colour string. */
  color: string;
  /** Rupee series get a ₹ prefix in the tooltip. */
  currency?: boolean;
}

export function TrendLineChart({
  data, lines, height = 300,
}: { data: TimeBucket[]; lines: TrendLine[]; height?: number }) {
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.mode);
  const chrome = chartChrome(mode);

  if (data.length === 0) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No data for this range" />;

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
        <CartesianGrid vertical={false} stroke={chrome.grid} />
        <XAxis
          dataKey="bucket"
          tick={{ fill: chrome.axis, fontSize: 12 }}
          axisLine={{ stroke: token.colorBorder }}
          tickLine={false}
          minTickGap={20}
        />
        <YAxis tick={{ fill: chrome.axis, fontSize: 12 }} axisLine={false} tickLine={false} width={70} />
        <Tooltip
          contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: token.borderRadius }}
          labelStyle={{ color: token.colorText, fontWeight: 600 }}
          cursor={{ stroke: token.colorBorder }}
          formatter={(value, name) => {
            const line = lines.find((l) => l.name === name);
            const amount = Number(value ?? 0).toLocaleString("en-IN");
            return [line?.currency ? `₹${amount}` : amount, String(name)];
          }}
        />
        {lines.length > 1 && <Legend wrapperStyle={{ color: token.colorTextSecondary, fontSize: 12.5 }} />}
        {lines.map((line) => (
          <Line
            key={line.dataKey}
            type="monotone"
            dataKey={line.dataKey}
            name={line.name}
            stroke={resolveSeriesColor(line.color, mode)}
            strokeWidth={2}
            dot={data.length <= 40 ? { r: 2.5 } : false}
            activeDot={{ r: 5 }}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
