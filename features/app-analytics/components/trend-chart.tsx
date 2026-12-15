"use client";

import { Empty, theme } from "antd";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartChrome } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";
import { formatDayLabel } from "../lib/format";

export interface TrendSeries {
  key: string;
  name: string;
  color: string;
  /** How a value reads in the tooltip and on the axis. */
  format?: (value: number) => string;
}

interface Props {
  data: ({ date: string } & Record<string, number | string>)[];
  series: TrendSeries[];
  height?: number;
}

/** A daily line chart in the dashboard's chart colours. */
export function TrendChart({ data, series, height = 280 }: Props) {
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.mode);
  const chrome = chartChrome(mode);

  if (data.length === 0) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No data for this range" />;
  const first = series[0];

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid vertical={false} stroke={chrome.grid} />
        <XAxis dataKey="date" tickFormatter={formatDayLabel} tick={{ fill: chrome.axis, fontSize: 12 }} axisLine={{ stroke: token.colorBorder }} tickLine={false} minTickGap={24} />
        <YAxis
          tick={{ fill: chrome.axis, fontSize: 12 }}
          axisLine={false}
          tickLine={false}
          width={56}
          tickFormatter={(value: number) => (first?.format ? first.format(value) : String(value))}
        />
        <Tooltip
          contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: token.borderRadius }}
          labelStyle={{ color: token.colorText, fontWeight: 600 }}
          labelFormatter={(label) => formatDayLabel(String(label))}
          formatter={(value, name) => {
            const line = series.find((s) => s.name === name);
            const n = Number(value ?? 0);
            return [line?.format ? line.format(n) : n.toLocaleString("en-IN"), String(name)];
          }}
        />
        {series.length > 1 && <Legend wrapperStyle={{ color: token.colorTextSecondary, fontSize: 12.5 }} />}
        {series.map((line) => (
          <Line key={line.key} type="monotone" dataKey={line.key} name={line.name} stroke={line.color} strokeWidth={2} dot={data.length <= 31 ? { r: 2.5 } : false} activeDot={{ r: 5 }} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
