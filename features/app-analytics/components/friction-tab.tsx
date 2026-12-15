"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Card, Col, Row, Space, Table, Tag } from "antd";
import type { CsvColumn } from "@/lib/utils/csv";
import { formatNumber } from "../lib/format";
import type { AnalyticsFilterState } from "../lib/filters";
import { humanize, reasonLabel, screenLabel } from "../lib/labels";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { FrictionResponse } from "../types";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";

type Payment = FrictionResponse["paymentFailures"][number];
type Coupon = FrictionResponse["couponFailures"][number];
type Slot = FrictionResponse["slotUnavailable"][number];
type AppError = FrictionResponse["appErrors"][number];

const PAYMENT_CSV: CsvColumn<Payment>[] = [
  { header: "Outcome", value: (r) => (r.outcome === "CANCELLED" ? "Cancelled" : "Failed") },
  { header: "Reason", value: (r) => reasonLabel(r.reason) },
  { header: "Count", value: (r) => r.count },
];
const COUPON_CSV: CsvColumn<Coupon>[] = [
  { header: "Reason", value: (r) => reasonLabel(r.reason) },
  { header: "Count", value: (r) => r.count },
  { header: "Top codes", value: (r) => r.topCodes.map((c) => `${c.code} (${c.count})`).join("; ") },
];
const SLOT_CSV: CsvColumn<Slot>[] = [
  { header: "Reason", value: (r) => reasonLabel(r.reason) },
  { header: "Count", value: (r) => r.count },
  { header: "By days ahead", value: (r) => r.byDaysAhead.map((d) => `${dayLabel(d.daysAhead)}: ${d.count}`).join("; ") },
];
const ERROR_CSV: CsvColumn<AppError>[] = [
  { header: "Screen", value: (r) => screenLabel(r.screen) },
  { header: "Step", value: (r) => (r.step === "unknown" ? "" : humanize(r.step)) },
  { header: "Error", value: (r) => r.errorType },
  { header: "Count", value: (r) => r.count },
];

function dayLabel(daysAhead: string): string {
  return daysAhead === "0" ? "same day" : daysAhead === "1" ? "tomorrow" : `${daysAhead} days ahead`;
}

function Panel<T extends object>({
  title, note, rows, csv, filename, rowKey, columns,
}: {
  title: string;
  note: string;
  rows: T[];
  csv: CsvColumn<T>[];
  filename: string;
  rowKey: (row: T) => string;
  columns: NonNullable<React.ComponentProps<typeof Table<T>>["columns"]>;
}) {
  return (
    <Card size="small" title={title} extra={<ExportCsvButton filename={filename} columns={csv} rows={rows} />}>
      <div style={{ fontSize: 12.5, opacity: 0.7, marginBottom: 8 }}>{note}</div>
      <Table<T> size="small" rowKey={rowKey} dataSource={rows} pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }} locale={{ emptyText: "Nothing in this range" }} columns={columns} scroll={{ x: "max-content" }} />
    </Card>
  );
}

export function FrictionTab({ filters }: { filters: AnalyticsFilterState }) {
  const query = useQuery({
    queryKey: ["app-analytics", "friction", filters],
    queryFn: () => appAnalyticsService.friction(filters),
    placeholderData: keepPreviousData,
  });

  return (
    <QueryState query={query}>
      {(data) => (
        <Row gutter={[16, 16]}>
          <Col xs={24} xl={12}>
            <Panel<Payment>
              title="Payments that did not complete"
              note="Failed by the gateway, or the customer left or the link expired."
              rows={data.paymentFailures}
              csv={PAYMENT_CSV}
              filename="app-analytics-payment-failures"
              rowKey={(r) => `${r.outcome}-${r.reason}`}
              columns={[
                { title: "Outcome", dataIndex: "outcome", render: (o: string) => <Tag color={o === "CANCELLED" ? "default" : "error"}>{o === "CANCELLED" ? "Cancelled" : "Failed"}</Tag> },
                { title: "Reason", dataIndex: "reason", render: (r: string) => reasonLabel(r) },
                { title: "Times", dataIndex: "count", align: "right", render: (n: number) => formatNumber(n) },
              ]}
            />
          </Col>
          <Col xs={24} xl={12}>
            <Panel<Coupon>
              title="Coupons that were refused"
              note="Why customers could not use a code, and which codes."
              rows={data.couponFailures}
              csv={COUPON_CSV}
              filename="app-analytics-coupon-failures"
              rowKey={(r) => r.reason}
              columns={[
                { title: "Reason", dataIndex: "reason", render: (r: string) => reasonLabel(r) },
                { title: "Times", dataIndex: "count", align: "right", render: (n: number) => formatNumber(n) },
                {
                  title: "Top codes", dataIndex: "topCodes",
                  render: (codes: Coupon["topCodes"]) => <Space size={[4, 4]} wrap>{codes.map((c) => <Tag key={c.code}>{c.code} · {c.count}</Tag>)}</Space>,
                },
              ]}
            />
          </Col>
          <Col xs={24} xl={12}>
            <Panel<Slot>
              title="Slots not available"
              note="When the day had no slots, they would not load, or no address was chosen."
              rows={data.slotUnavailable}
              csv={SLOT_CSV}
              filename="app-analytics-slot-unavailable"
              rowKey={(r) => r.reason}
              columns={[
                { title: "Reason", dataIndex: "reason", render: (r: string) => reasonLabel(r) },
                { title: "Times", dataIndex: "count", align: "right", render: (n: number) => formatNumber(n) },
                {
                  title: "For which day", dataIndex: "byDaysAhead",
                  render: (days: Slot["byDaysAhead"]) => <Space size={[4, 4]} wrap>{days.map((d) => <Tag key={d.daysAhead}>{dayLabel(d.daysAhead)} · {d.count}</Tag>)}</Space>,
                },
              ]}
            />
          </Col>
          <Col xs={24} xl={12}>
            <Panel<AppError>
              title="App errors"
              note="Failures in the app, by screen, step and kind. Only the kind is recorded, never the message."
              rows={data.appErrors}
              csv={ERROR_CSV}
              filename="app-analytics-app-errors"
              rowKey={(r) => `${r.screen}-${r.step}-${r.errorType}`}
              columns={[
                { title: "Screen", dataIndex: "screen", render: (s: string) => screenLabel(s) },
                { title: "Step", dataIndex: "step", render: (s: string) => (s === "unknown" ? "—" : humanize(s)) },
                { title: "Error", dataIndex: "errorType" },
                { title: "Times", dataIndex: "count", align: "right", render: (n: number) => formatNumber(n) },
              ]}
            />
          </Col>
        </Row>
      )}
    </QueryState>
  );
}
