"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, Button, Drawer, Space, Table, Tag, Typography } from "antd";
import { useAccess } from "@/features/access/hooks/use-access";
import { CustomerDetailDrawer } from "@/features/customers/components/customer-detail-drawer";
import type { CsvColumn } from "@/lib/utils/csv";
import { drilldownFor, type KpiKey } from "../lib/drilldown";
import { formatClock, formatDateTimeIst, formatNumber } from "../lib/format";
import type { AnalyticsFilterState } from "../lib/filters";
import { screenLabel } from "../lib/labels";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { ActiveUserRow, SessionRow } from "../types";
import { CustomerCell, customerName } from "./customer-cell";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";
import { customerLabel, SessionTimelineDrawer } from "./session-timeline-drawer";

const { Text } = Typography;
const PAGE_SIZE = 25;

interface Props {
  metric: KpiKey | null;
  filters: AnalyticsFilterState;
  onClose: () => void;
  /** Opens this customer in the Customer journey tab; null when the person may not use that tab. */
  onOpenJourney: ((customerId: number) => void) | null;
}

function outcomeTag(s: Pick<SessionRow, "converted" | "reachedPayment" | "reachedCheckout">) {
  if (s.converted) return <Tag color="success">Booked</Tag>;
  if (s.reachedPayment) return <Tag color="warning">Reached payment</Tag>;
  if (s.reachedCheckout) return <Tag color="warning">Reached checkout</Tag>;
  return <Tag>Browsing</Tag>;
}

/**
 * The people behind an Overview number: click a card and see who they are, so
 * the office can look at what each one did and help them. Names are as the API
 * returns them; the full customer record (phone, addresses, bookings) opens in
 * the same drawer the Customers screen uses, for people who may open it.
 */
export function KpiDrilldownDrawer({ metric, filters, onClose, onOpenJourney }: Props) {
  const { canView } = useAccess();
  const canOpenCustomer = canView("/customers");
  const [page, setPage] = useState(1);
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  // A different card or different filters start again at the first page.
  const drill = metric ? drilldownFor(metric, filters) : null;
  const key = JSON.stringify([metric, drill?.filters]);
  const [seenKey, setSeenKey] = useState(key);
  if (seenKey !== key) {
    setSeenKey(key);
    setPage(1);
  }

  const users = useQuery({
    queryKey: ["app-analytics", "drill-users", drill?.filters, page],
    queryFn: () => appAnalyticsService.users(drill!.filters, { page, pageSize: PAGE_SIZE }),
    enabled: drill?.kind === "users",
    placeholderData: keepPreviousData,
  });
  const sessions = useQuery({
    queryKey: ["app-analytics", "drill-sessions", drill?.filters, drill?.kind === "sessions" ? [drill.outcome, drill.sort] : null, page],
    queryFn: () => appAnalyticsService.sessions(drill!.filters, { page, pageSize: PAGE_SIZE }, drill!.kind === "sessions" ? drill!.outcome : null, drill!.kind === "sessions" ? drill!.sort : "startedAt"),
    enabled: drill?.kind === "sessions",
    placeholderData: keepPreviousData,
  });

  const customerButtons = (id: number | undefined) =>
    id === undefined ? null : (
      <Space size={4} onClick={(event) => event.stopPropagation()}>
        {canOpenCustomer && <Button size="small" onClick={() => setCustomerId(id)}>Details</Button>}
        {onOpenJourney && <Button size="small" onClick={() => onOpenJourney(id)}>Journey</Button>}
      </Space>
    );

  const sessionCsv: CsvColumn<SessionRow>[] = [
    { header: "Customer", value: (s) => customerLabel(s) },
    { header: "Phone", value: (s) => s.customer?.phone },
    { header: "Customer id", value: (s) => s.customer?.id },
    { header: "Started (IST)", value: (s) => formatDateTimeIst(s.startedAt) },
    { header: "Duration", value: (s) => formatClock(s.durationMs) },
    { header: "Screens", value: (s) => s.screensCount },
    { header: "Entry screen", value: (s) => (s.entryScreen ? screenLabel(s.entryScreen) : "") },
    { header: "Exit screen", value: (s) => (s.exitScreen ? screenLabel(s.exitScreen) : "") },
    { header: "Booked", value: (s) => (s.converted ? "Yes" : "No") },
    { header: "Platform", value: (s) => s.platform },
    { header: "App version", value: (s) => s.appVersion },
  ];
  const userCsv: CsvColumn<ActiveUserRow>[] = [
    { header: "Customer", value: (u) => customerName(u.customer) },
    { header: "Phone", value: (u) => u.customer?.phone },
    { header: "Customer id", value: (u) => u.customer?.id },
    { header: "Sessions", value: (u) => u.sessions },
    { header: "Last seen (IST)", value: (u) => formatDateTimeIst(u.lastSeenAt) },
    { header: "Time in app", value: (u) => formatClock(u.totalMs) },
    { header: "Booked sessions", value: (u) => u.bookedSessions },
    { header: "Reached checkout", value: (u) => u.checkoutSessions },
    { header: "Platform", value: (u) => u.platform },
    { header: "App version", value: (u) => u.appVersion },
  ];

  return (
    <>
      <Drawer open={metric !== null} onClose={onClose} size={1000} title={drill?.title ?? ""} destroyOnHidden>
        {drill && (
          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <Text type="secondary" style={{ fontSize: 12.5 }}>{drill.note}</Text>

            {drill.kind === "users" ? (
              <QueryState query={users} isEmpty={(d) => d.total === 0} emptyText="Nobody in this range.">
                {(data) => (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <Text strong>{formatNumber(data.total)} people</Text>
                      <ExportCsvButton filename={`app-analytics-${metric}`} columns={userCsv} rows={data.items} />
                    </div>
                    <Table<ActiveUserRow>
                      size="small"
                      rowKey={(u) => (u.customer ? `c${u.customer.id}` : `a${u.anonymousId}`)}
                      dataSource={data.items}
                      scroll={{ x: "max-content" }}
                      pagination={{ current: data.page, pageSize: data.pageSize, total: data.total, showSizeChanger: false, onChange: setPage }}
                      columns={[
                        { title: "Customer", key: "customer", fixed: "left", render: (_, u) => <CustomerCell customer={u.customer} anonymousText="Anonymous (not signed in)" /> },
                        { title: "Sessions", dataIndex: "sessions", align: "right" },
                        { title: "Last seen (IST)", key: "last", render: (_, u) => formatDateTimeIst(u.lastSeenAt) },
                        { title: "Time in app", key: "time", align: "right", render: (_, u) => formatClock(u.totalMs) },
                        { title: "Booked", dataIndex: "bookedSessions", align: "right" },
                        { title: "Reached checkout", dataIndex: "checkoutSessions", align: "right" },
                        { title: "Platform", key: "platform", render: (_, u) => <Tag>{u.platform}</Tag> },
                        { title: "Version", dataIndex: "appVersion", render: (v: string | null) => v ?? "—" },
                        { title: "", key: "actions", fixed: "right", render: (_, u) => customerButtons(u.customer?.id) },
                      ]}
                    />
                  </>
                )}
              </QueryState>
            ) : (
              <QueryState query={sessions} isEmpty={(d) => d.total === 0} emptyText="No sessions match.">
                {(data) => (
                  <>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <Text strong>{formatNumber(data.total)} sessions · {formatNumber(data.uniqueUsers)} unique users</Text>
                      <ExportCsvButton filename={`app-analytics-${metric}`} columns={sessionCsv} rows={data.items} />
                    </div>
                    <Table<SessionRow>
                      size="small"
                      rowKey="sessionId"
                      dataSource={data.items}
                      scroll={{ x: "max-content" }}
                      pagination={{ current: data.page, pageSize: data.pageSize, total: data.total, showSizeChanger: false, onChange: setPage }}
                      onRow={(row) => ({ onClick: () => setSessionId(row.sessionId), style: { cursor: "pointer" } })}
                      columns={[
                        { title: "Customer", key: "customer", fixed: "left", render: (_, s) => <CustomerCell customer={s.customer} /> },
                        { title: "Started (IST)", key: "start", render: (_, s) => formatDateTimeIst(s.startedAt) },
                        { title: "Duration", key: "dur", align: "right", render: (_, s) => formatClock(s.durationMs) },
                        { title: "Screens", dataIndex: "screensCount", align: "right" },
                        { title: "Entry", key: "entry", render: (_, s) => (s.entryScreen ? screenLabel(s.entryScreen) : "—") },
                        { title: "Exit", key: "exit", render: (_, s) => (s.exitScreen ? screenLabel(s.exitScreen) : "—") },
                        { title: "Outcome", key: "out", render: (_, s) => outcomeTag(s) },
                        { title: "Platform", dataIndex: "platform", render: (p: string) => <Tag>{p}</Tag> },
                        { title: "", key: "actions", fixed: "right", render: (_, s) => customerButtons(s.customer?.id) },
                      ]}
                    />
                    <Alert type="info" showIcon message="Click a row to see every screen and event in that visit. Details opens the customer's record." />
                  </>
                )}
              </QueryState>
            )}
          </Space>
        )}
      </Drawer>
      <SessionTimelineDrawer sessionId={sessionId} onClose={() => setSessionId(null)} />
      {canOpenCustomer && <CustomerDetailDrawer customerId={customerId} onClose={() => setCustomerId(null)} />}
    </>
  );
}
