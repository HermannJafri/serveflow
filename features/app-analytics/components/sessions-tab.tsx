"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, Select, Table, Tag, Typography } from "antd";
import type { CsvColumn } from "@/lib/utils/csv";
import { formatClock, formatDateTimeIst, formatDuration, formatNumber } from "../lib/format";
import type { AnalyticsFilterState } from "../lib/filters";
import { screenLabel } from "../lib/labels";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { SessionOutcome, SessionRow } from "../types";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";
import { CustomerCell } from "./customer-cell";
import { customerLabel, SessionTimelineDrawer } from "./session-timeline-drawer";

const { Text } = Typography;
const PAGE_SIZE = 25;

type OutcomeChoice = "all" | SessionOutcome;

const OUTCOME_OPTIONS: { value: OutcomeChoice; label: string }[] = [
  { value: "all", label: "All sessions" },
  { value: "booked", label: "Booked" },
  { value: "reached_payment_not_booked", label: "Reached payment, not booked" },
  { value: "reached_checkout_not_booked", label: "Reached checkout, not booked" },
  { value: "browsed_only", label: "Only browsed" },
  { value: "checkout_abandoned", label: "Reached checkout or payment, not booked" },
];

const CSV_COLUMNS: CsvColumn<SessionRow>[] = [
  { header: "Customer", value: (s) => customerLabel(s) },
  { header: "Phone", value: (s) => s.customer?.phone },
  { header: "Started (IST)", value: (s) => formatDateTimeIst(s.startedAt) },
  { header: "Duration", value: (s) => formatDuration(s.durationMs) },
  { header: "Screens", value: (s) => s.screensCount },
  { header: "Entry screen", value: (s) => (s.entryScreen ? screenLabel(s.entryScreen) : "") },
  { header: "Exit screen", value: (s) => (s.exitScreen ? screenLabel(s.exitScreen) : "") },
  { header: "Booked", value: (s) => (s.converted ? "Yes" : "No") },
  { header: "Platform", value: (s) => s.platform },
  { header: "App version", value: (s) => s.appVersion },
];

/**
 * Sessions, one page at a time from the server. Customer names appear exactly
 * as the API returns them: any redaction for this person is done there, and
 * nothing here tries to undo it.
 */
export function SessionsTab({ filters }: { filters: AnalyticsFilterState }) {
  const [page, setPage] = useState(1);
  const [outcome, setOutcome] = useState<OutcomeChoice>("all");
  const [open, setOpen] = useState<string | null>(null);

  // A new filter starts again from the first page.
  const key = JSON.stringify([filters, outcome]);
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setPage(1);
  }

  const query = useQuery({
    queryKey: ["app-analytics", "sessions", filters, outcome, page],
    queryFn: () => appAnalyticsService.sessions(filters, { page, pageSize: PAGE_SIZE }, outcome === "all" ? null : outcome),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <QueryState query={query} isEmpty={(data) => data.total === 0} emptyText="No sessions match these filters.">
        {(data) => (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 12, flexWrap: "wrap" }}>
              <div>
                <Select<OutcomeChoice> value={outcome} onChange={setOutcome} options={OUTCOME_OPTIONS} style={{ width: 280 }} />
                <Text type="secondary" style={{ marginLeft: 12, fontSize: 12.5 }}>
                  {formatNumber(data.total)} sessions · {formatNumber(data.uniqueUsers)} unique users
                </Text>
              </div>
              <ExportCsvButton filename="app-analytics-sessions" columns={CSV_COLUMNS} rows={data.items} />
            </div>
            <Table<SessionRow>
              size="small"
              rowKey="sessionId"
              dataSource={data.items}
              scroll={{ x: "max-content" }}
              pagination={{ current: data.page, pageSize: data.pageSize, total: data.total, showSizeChanger: false, onChange: setPage }}
              onRow={(row) => ({ onClick: () => setOpen(row.sessionId), style: { cursor: "pointer" } })}
              columns={[
                { title: "Customer", key: "customer", fixed: "left", render: (_, s) => <CustomerCell customer={s.customer} /> },
                { title: "Started (IST)", key: "start", render: (_, s) => formatDateTimeIst(s.startedAt) },
                { title: "Duration", key: "dur", align: "right", render: (_, s) => formatClock(s.durationMs) },
                { title: "Screens", dataIndex: "screensCount", align: "right" },
                { title: "Entry", key: "entry", render: (_, s) => (s.entryScreen ? screenLabel(s.entryScreen) : "—") },
                { title: "Exit", key: "exit", render: (_, s) => (s.exitScreen ? screenLabel(s.exitScreen) : "—") },
                {
                  title: "Outcome", key: "converted",
                  render: (_, s) => (s.converted ? <Tag color="success">Booked</Tag> : s.reachedPayment ? <Tag color="warning">Reached payment</Tag> : s.reachedCheckout ? <Tag color="warning">Reached checkout</Tag> : <Tag>Browsing</Tag>),
                },
                { title: "Platform", dataIndex: "platform", render: (p: string) => <Tag>{p}</Tag> },
                { title: "Version", dataIndex: "appVersion", render: (v: string | null) => v ?? "—" },
              ]}
            />
            <Alert type="info" showIcon style={{ marginTop: 12 }} message="Click a session to see every screen and event in it. The outcomes do not overlap: a session that reached payment is not counted under checkout. The export holds the page you are looking at." />
          </>
        )}
      </QueryState>
      <SessionTimelineDrawer sessionId={open} onClose={() => setOpen(null)} />
    </>
  );
}
