"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, Card, Col, Row, Segmented, Statistic, Table, Tag, Tooltip, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import type { CsvColumn } from "@/lib/utils/csv";
import { useChartColors } from "../hooks/use-chart-colors";
import { formatDuration, formatNumber, formatPercent } from "../lib/format";
import type { AnalyticsFilterState } from "../lib/filters";
import { categoryKeyLabel, funnelStepLabel } from "../lib/labels";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { FunnelBreakdown, FunnelResponse, FunnelStep } from "../types";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";

const { Text } = Typography;

type Mode = "none" | FunnelBreakdown;

/** Exact unique users where the API has them, otherwise user-days (labelled as such). */
function UsersCell({ step }: { step: FunnelStep }) {
  if (step.uniqueUsers !== null) return <span>{formatNumber(step.uniqueUsers)}</span>;
  return (
    <Tooltip title="Each day's distinct users, added up: a person who came on two days counts twice. Exact unique users are only available for the app opened, reached checkout and booking confirmed steps.">
      <span>{formatNumber(step.userDays)} <Tag style={{ marginInlineEnd: 0 }}>user-days</Tag></span>
    </Tooltip>
  );
}

const STEP_CSV: CsvColumn<FunnelStep>[] = [
  { header: "Step", value: (s) => funnelStepLabel(s.step) },
  { header: "Sessions", value: (s) => s.sessions },
  { header: "Unique users (exact)", value: (s) => s.uniqueUsers },
  { header: "User-days", value: (s) => s.userDays },
  { header: "Dropped off", value: (s) => s.dropOff },
  { header: "Drop-off", value: (s) => formatPercent(s.dropOffRate) },
  { header: "Of all sessions", value: (s) => formatPercent(s.conversionFromStart) },
  { header: "Avg time on step", value: (s) => formatDuration(s.avgStepMs) },
  { header: "Median time to next step", value: (s) => formatDuration(s.medianMsToNext) },
];

function StepsTable({ steps }: { steps: FunnelStep[] }) {
  const colors = useChartColors();
  const top = Math.max(...steps.map((s) => s.sessions), 1);
  const columns: ColumnsType<FunnelStep> = [
    { title: "Step", key: "step", fixed: "left", render: (_, s) => funnelStepLabel(s.step) },
    {
      title: "Sessions", key: "sessions", width: 260,
      render: (_, s) => (
        <div>
          <div style={{ height: 8, borderRadius: 4, background: "rgba(127,127,127,0.15)", overflow: "hidden", marginBottom: 2 }}>
            <div style={{ width: `${(s.sessions / top) * 100}%`, height: "100%", background: colors.primary }} />
          </div>
          {formatNumber(s.sessions)}
        </div>
      ),
    },
    { title: "Users", key: "users", align: "right", render: (_, s) => <UsersCell step={s} /> },
    { title: "Dropped off", key: "drop", align: "right", render: (_, s) => formatNumber(s.dropOff) },
    { title: "Drop-off %", key: "dropRate", align: "right", render: (_, s) => formatPercent(s.dropOffRate) },
    { title: "Of all sessions", key: "conv", align: "right", render: (_, s) => formatPercent(s.conversionFromStart) },
    { title: "Avg time on step", key: "avg", align: "right", render: (_, s) => formatDuration(s.avgStepMs) },
    { title: "Median to next step", key: "median", align: "right", render: (_, s) => formatDuration(s.medianMsToNext) },
  ];
  return <Table<FunnelStep> size="small" rowKey="step" pagination={false} dataSource={steps} columns={columns} scroll={{ x: "max-content" }} />;
}

function breakdownLabel(mode: FunnelBreakdown, key: string): string {
  if (mode === "category") return categoryKeyLabel(key);
  if (mode === "platform") return key === "WEB" ? "Website" : key === "IOS" ? "iOS" : key === "ANDROID" ? "Android" : key;
  return key || "Unknown";
}

function BreakdownTable({ data, mode }: { data: Record<string, FunnelStep[]>; mode: FunnelBreakdown }) {
  const keys = Object.keys(data).sort();
  const stepNames = data[keys[0]]?.map((s) => s.step) ?? [];
  const rows = stepNames.map((step, index) => ({ step, cells: Object.fromEntries(keys.map((key) => [key, data[key][index]])) as Record<string, FunnelStep> }));
  const columns: ColumnsType<(typeof rows)[number]> = [
    { title: "Step", key: "step", fixed: "left", render: (_, r) => funnelStepLabel(r.step) },
    ...keys.map((key) => ({
      title: breakdownLabel(mode, key),
      key,
      align: "right" as const,
      render: (_: unknown, r: (typeof rows)[number]) => {
        const cell = r.cells[key];
        return cell ? <span>{formatNumber(cell.sessions)} <Text type="secondary">({formatPercent(cell.conversionFromStart)})</Text></span> : "—";
      },
    })),
  ];
  const csvColumns: CsvColumn<(typeof rows)[number]>[] = [
    { header: "Step", value: (r) => funnelStepLabel(r.step) },
    ...keys.flatMap((key) => [
      { header: `${breakdownLabel(mode, key)} sessions`, value: (r: (typeof rows)[number]) => r.cells[key]?.sessions },
      { header: `${breakdownLabel(mode, key)} of all sessions`, value: (r: (typeof rows)[number]) => (r.cells[key] ? formatPercent(r.cells[key].conversionFromStart) : "") },
    ]),
  ];
  return (
    <Card size="small" title="By segment: sessions (share of that segment's sessions)" extra={<ExportCsvButton filename={`app-analytics-funnel-by-${mode}`} columns={csvColumns} rows={rows} />}>
      <Table size="small" rowKey="step" pagination={false} dataSource={rows} columns={columns} scroll={{ x: "max-content" }} />
    </Card>
  );
}

function Totals({ totals }: { totals: FunnelResponse["sessionTotals"] }) {
  const items: { key: keyof FunnelResponse["sessionTotals"]; title: string }[] = [
    { key: "all", title: "All sessions" },
    { key: "reachedCheckout", title: "Reached checkout" },
    { key: "reachedPayment", title: "Reached payment" },
    { key: "converted", title: "Ended in a booking" },
  ];
  return (
    <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
      {items.map((item) => (
        <Col key={item.key} xs={12} lg={6}>
          <Card size="small">
            <Statistic title={item.title} value={formatNumber(totals[item.key].sessions)} />
            <Text type="secondary" style={{ fontSize: 12 }}>{formatNumber(totals[item.key].uniqueUsers)} unique users</Text>
          </Card>
        </Col>
      ))}
    </Row>
  );
}

export function FunnelTab({ filters }: { filters: AnalyticsFilterState }) {
  const [mode, setMode] = useState<Mode>("none");
  const breakdown = mode === "none" ? null : mode;
  const query = useQuery({
    queryKey: ["app-analytics", "funnel", filters, breakdown],
    queryFn: () => appAnalyticsService.funnel(filters, breakdown),
    placeholderData: keepPreviousData,
  });

  return (
    <QueryState query={query} isEmpty={(data) => data.sessionTotals.all.sessions === 0} emptyText="No sessions in this range.">
      {(data) => (
        <>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="Payment and booking steps include server records and can be up to 1 hour behind."
            description="Users: exact unique users are shown where the app can say so (app opened, reached checkout, booking confirmed). The other steps show user-days, each day's distinct users added up."
          />
          <Totals totals={data.sessionTotals} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 12, flexWrap: "wrap" }}>
            <Segmented<Mode>
              value={mode}
              onChange={setMode}
              options={[
                { value: "none", label: "All together" },
                { value: "platform", label: "By platform" },
                { value: "appVersion", label: "By app version" },
                { value: "category", label: "By category" },
              ]}
            />
            <ExportCsvButton filename="app-analytics-funnel" columns={STEP_CSV} rows={data.steps} />
          </div>
          <Card size="small" title="Booking funnel"><StepsTable steps={data.steps} /></Card>
          {breakdown && data.breakdown && Object.keys(data.breakdown).length > 0 && (
            <div style={{ marginTop: 16 }}><BreakdownTable data={data.breakdown} mode={breakdown} /></div>
          )}
          {breakdown === "category" && (
            <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12.5 }}>
              A session has no single category, so exact unique users are not available by category.
            </Text>
          )}
        </>
      )}
    </QueryState>
  );
}
