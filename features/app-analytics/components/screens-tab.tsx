"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, Card, Col, Drawer, Row, Space, Statistic, Table, Typography, theme } from "antd";
import type { TableProps } from "antd";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartChrome } from "@/constants/brand";
import { useThemeStore } from "@/stores/theme-store";
import type { CsvColumn } from "@/lib/utils/csv";
import { useChartColors } from "../hooks/use-chart-colors";
import { bucketLabel, formatClock, formatDayLabel, formatNumber, formatPercent } from "../lib/format";
import type { AnalyticsFilterState } from "../lib/filters";
import { screenLabel } from "../lib/labels";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { ScreenDetail, ScreenRow, ScreenSortKey } from "../types";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";

const { Text } = Typography;

const CSV_COLUMNS: CsvColumn<ScreenRow>[] = [
  { header: "Screen", value: (r) => screenLabel(r.screenName) },
  { header: "Screen id", value: (r) => r.screenName },
  { header: "Views", value: (r) => r.views },
  { header: "User-days", value: (r) => r.userDays },
  { header: "Avg time", value: (r) => formatClock(r.avgMs) },
  { header: "Median time", value: (r) => formatClock(r.medianMs) },
  { header: "P90 time", value: (r) => formatClock(r.p90Ms) },
  { header: "Exit rate", value: (r) => formatPercent(r.exitRate) },
  { header: "Back rate", value: (r) => formatPercent(r.backRate) },
  { header: "Moved-on rate", value: (r) => formatPercent(r.forwardRate) },
  { header: "Bounce rate", value: (r) => formatPercent(r.bounceRate) },
  { header: "Usually next", value: (r) => (r.topNext ? screenLabel(r.topNext) : "") },
  { header: "Usually came from", value: (r) => (r.topPrevious ? screenLabel(r.topPrevious) : "") },
];

function Histogram({ detail }: { detail: ScreenDetail }) {
  const { token } = theme.useToken();
  const mode = useThemeStore((s) => s.mode);
  const chrome = chartChrome(mode);
  const colors = useChartColors();
  const data = detail.histogram.map((bucket) => ({ label: bucketLabel(bucket.fromMs, bucket.toMs), count: bucket.count }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
        <CartesianGrid vertical={false} stroke={chrome.grid} />
        <XAxis dataKey="label" tick={{ fill: chrome.axis, fontSize: 10 }} interval={0} angle={-40} textAnchor="end" height={56} axisLine={{ stroke: token.colorBorder }} tickLine={false} />
        <YAxis tick={{ fill: chrome.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={40} allowDecimals={false} />
        <Tooltip
          contentStyle={{ background: token.colorBgElevated, border: `1px solid ${token.colorBorder}`, borderRadius: token.borderRadius }}
          formatter={(value) => [formatNumber(Number(value)), "Visits"]}
        />
        <Bar dataKey="count" fill={colors.primary} radius={[3, 3, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function LinkTable({ rows, title }: { rows: ScreenDetail["incoming"]; title: string }) {
  return (
    <Table
      size="small"
      rowKey="screen"
      pagination={false}
      dataSource={rows}
      locale={{ emptyText: "None" }}
      columns={[
        { title, dataIndex: "screen", render: (screen: string) => screenLabel(screen) },
        { title: "Moves", dataIndex: "count", align: "right", render: (n: number) => formatNumber(n) },
        { title: "Went back", dataIndex: "backCount", align: "right", render: (n: number) => formatNumber(n) },
      ]}
    />
  );
}

function ScreenDrawer({ screen, filters, onClose }: { screen: string | null; filters: AnalyticsFilterState; onClose: () => void }) {
  const colors = useChartColors();
  const query = useQuery({
    queryKey: ["app-analytics", "screen-detail", screen, filters],
    queryFn: () => appAnalyticsService.screenDetail(screen!, filters),
    enabled: screen !== null,
  });
  return (
    <Drawer open={screen !== null} onClose={onClose} size={680} title={screen ? screenLabel(screen) : ""} destroyOnHidden>
      <QueryState query={query}>
        {(detail) => (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            <Row gutter={[12, 12]}>
              <Col span={8}><Statistic title="Views" value={formatNumber(detail.summary.views)} /></Col>
              <Col span={8}><Statistic title="User-days" value={formatNumber(detail.summary.userDays)} /></Col>
              <Col span={8}><Statistic title="Average time" value={formatClock(detail.summary.avgMs)} /></Col>
              <Col span={8}><Statistic title="Median time" value={formatClock(detail.summary.medianMs)} /></Col>
              <Col span={8}><Statistic title="P90 time" value={formatClock(detail.summary.p90Ms)} /></Col>
            </Row>
            <Card size="small" title="How long people stay (per visit)"><Histogram detail={detail} /></Card>
            <Row gutter={[12, 12]}>
              <Col xs={24} md={12}><Card size="small" title="Came from"><LinkTable rows={detail.incoming} title="Screen" /></Card></Col>
              <Col xs={24} md={12}><Card size="small" title="Went to"><LinkTable rows={detail.outgoing} title="Screen" /></Card></Col>
            </Row>
            <Card size="small" title="Views per day">
              <ResponsiveContainer width="100%" height={140}>
                <BarChart data={detail.dailyViews} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                  <XAxis dataKey="date" tickFormatter={formatDayLabel} tick={{ fontSize: 11 }} tickLine={false} minTickGap={16} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
                  <Tooltip labelFormatter={(label) => formatDayLabel(String(label))} formatter={(value) => [formatNumber(Number(value)), "Views"]} />
                  <Bar dataKey="views" fill={colors.secondary} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Space>
        )}
      </QueryState>
    </Drawer>
  );
}

export function ScreensTab({ filters }: { filters: AnalyticsFilterState }) {
  const [sort, setSort] = useState<{ key: ScreenSortKey; order: "asc" | "desc" }>({ key: "views", order: "desc" });
  const [open, setOpen] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["app-analytics", "screens", filters, sort],
    queryFn: () => appAnalyticsService.screens(filters, sort.key, sort.order),
    placeholderData: keepPreviousData,
  });

  const sorted = (key: ScreenSortKey) => (sort.key === key ? (sort.order === "asc" ? ("ascend" as const) : ("descend" as const)) : null);
  const numeric = (title: string, key: ScreenSortKey, render: (r: ScreenRow) => string): NonNullable<TableProps<ScreenRow>["columns"]>[number] => ({
    title, key, align: "right", sorter: true, sortOrder: sorted(key), sortDirections: ["descend", "ascend"], render: (_, row) => render(row),
  });

  const onChange: TableProps<ScreenRow>["onChange"] = (_p, _f, sorter) => {
    const one = Array.isArray(sorter) ? sorter[0] : sorter;
    if (one?.columnKey && one.order) setSort({ key: one.columnKey as ScreenSortKey, order: one.order === "ascend" ? "asc" : "desc" });
    else setSort({ key: "views", order: "desc" });
  };

  return (
    <>
    <QueryState query={query} isEmpty={(rows) => rows.length === 0} emptyText="No screen views in this range.">
      {(rows) => (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 12, flexWrap: "wrap" }}>
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              <b>User-days</b>: each day&apos;s distinct users, added up, so a person who came on two days counts twice. Times are per visit, only while the app was open and the screen showing.
            </Text>
            <ExportCsvButton filename="app-analytics-screens" columns={CSV_COLUMNS} rows={rows} />
          </div>
          <Table<ScreenRow>
            size="small"
            rowKey="screenName"
            dataSource={rows}
            pagination={{ pageSize: 25, hideOnSinglePage: true, showSizeChanger: false }}
            scroll={{ x: "max-content" }}
            onChange={onChange}
            onRow={(row) => ({ onClick: () => setOpen(row.screenName), style: { cursor: "pointer" } })}
            columns={[
              {
                title: "Screen", key: "screenName", sorter: true, sortOrder: sorted("screenName"), fixed: "left",
                render: (_, row) => (<div><div>{screenLabel(row.screenName)}</div><Text type="secondary" style={{ fontSize: 11 }}>{row.screenName}</Text></div>),
              },
              numeric("Views", "views", (r) => formatNumber(r.views)),
              numeric("User-days", "userDays", (r) => formatNumber(r.userDays)),
              numeric("Avg time", "avgMs", (r) => formatClock(r.avgMs)),
              numeric("Median", "medianMs", (r) => formatClock(r.medianMs)),
              numeric("P90", "p90Ms", (r) => formatClock(r.p90Ms)),
              numeric("Exit rate", "exitRate", (r) => formatPercent(r.exitRate)),
              numeric("Back rate", "backRate", (r) => formatPercent(r.backRate)),
              numeric("Moved on", "forwardRate", (r) => formatPercent(r.forwardRate)),
              { title: "Bounce", key: "bounce", align: "right", render: (_, r) => formatPercent(r.bounceRate) },
              { title: "Usually next", key: "next", render: (_, r) => (r.topNext ? screenLabel(r.topNext) : "—") },
              { title: "Usually from", key: "prev", render: (_, r) => (r.topPrevious ? screenLabel(r.topPrevious) : "—") },
            ]}
          />
          <Alert type="info" showIcon style={{ marginTop: 12 }} message="Click a row to see how long people stay and where they come from and go." />
        </>
      )}
    </QueryState>
    {/* Beside the table, not inside it, so it stays open while the table refetches. */}
    <ScreenDrawer screen={open} filters={filters} onClose={() => setOpen(null)} />
    </>
  );
}
