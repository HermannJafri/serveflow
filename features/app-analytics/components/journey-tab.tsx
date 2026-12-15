"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Col, Descriptions, Empty, Input, List, Row, Space, Table, Tag, Typography } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import type { CsvColumn } from "@/lib/utils/csv";
import { useDebouncedValue } from "../hooks/use-debounced-value";
import { formatClock, formatDateTimeIst, formatDuration, formatNumber } from "../lib/format";
import type { AnalyticsFilterState } from "../lib/filters";
import { screenLabel } from "../lib/labels";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { CustomerSearchRow, JourneyResponse } from "../types";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";
import { SessionTimelineDrawer } from "./session-timeline-drawer";

const { Text } = Typography;

type JourneySession = JourneyResponse["sessions"][number];
type Booking = JourneyResponse["bookings"][number];

function nameOf(row: { id: number; name: string | null }): string {
  return row.name?.trim() || "Name not given";
}

function Search({ onPick }: { onPick: (id: number) => void }) {
  const [text, setText] = useState("");
  const q = useDebouncedValue(text.trim(), 400);
  const enabled = q.length >= 2;
  const query = useQuery({
    queryKey: ["app-analytics", "customer-search", q],
    queryFn: () => appAnalyticsService.searchCustomers(q),
    enabled,
    placeholderData: keepPreviousData,
  });

  return (
    <Card size="small" style={{ marginBottom: 16 }}>
      <Input
        allowClear
        size="large"
        prefix={<SearchOutlined />}
        placeholder="Find a customer by name, phone number or customer id"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={60}
      />
      {enabled && (
        <List
          style={{ marginTop: 8 }}
          loading={query.isFetching}
          dataSource={query.data ?? []}
          locale={{ emptyText: query.isError ? "Search failed. Try again." : "Nobody matches that." }}
          renderItem={(row: CustomerSearchRow) => (
            <List.Item
              style={{ cursor: "pointer" }}
              onClick={() => onPick(row.id)}
              extra={<Text type="secondary" style={{ fontSize: 12 }}>{row.lastSeenAt ? `Last in the app ${formatDateTimeIst(row.lastSeenAt)}` : "Never seen in the app"}</Text>}
            >
              <List.Item.Meta title={nameOf(row)} description={`${row.phone ?? row.phoneMasked ?? "—"} · customer #${row.id}`} />
            </List.Item>
          )}
        />
      )}
      {!enabled && text.length > 0 && <Text type="secondary" style={{ fontSize: 12.5 }}>Type at least 2 characters.</Text>}
    </Card>
  );
}

function Journey({ customerId, filters, onClear }: { customerId: number; filters: AnalyticsFilterState; onClear: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["app-analytics", "journey", customerId, filters.from, filters.to],
    queryFn: () => appAnalyticsService.journey(customerId, filters),
    placeholderData: keepPreviousData,
  });

  const sessionCsv: CsvColumn<JourneySession>[] = [
    { header: "Started (IST)", value: (s) => formatDateTimeIst(s.startedAt) },
    { header: "Duration", value: (s) => formatDuration(s.durationMs) },
    { header: "Screens", value: (s) => s.screensCount },
    { header: "Entry screen", value: (s) => (s.entryScreen ? screenLabel(s.entryScreen) : "") },
    { header: "Exit screen", value: (s) => (s.exitScreen ? screenLabel(s.exitScreen) : "") },
    { header: "Booked", value: (s) => (s.converted ? "Yes" : "No") },
    { header: "Platform", value: (s) => s.platform },
    { header: "App version", value: (s) => s.appVersion },
  ];
  const bookingCsv: CsvColumn<Booking>[] = [
    { header: "Booking", value: (b) => b.bookingNo },
    { header: "Status", value: (b) => b.status },
    { header: "Amount", value: (b) => b.payableTotal },
    { header: "Placed (IST)", value: (b) => formatDateTimeIst(b.createdAt) },
    { header: "Source", value: (b) => b.creationSource },
    { header: "Platform", value: (b) => b.platform },
  ];

  return (
    <QueryState query={query}>
      {(data) => (
        <Space direction="vertical" size={16} style={{ width: "100%" }}>
          <Card size="small" extra={<Button type="link" onClick={onClear}>Choose another customer</Button>} title={nameOf(data.customer)}>
            <Descriptions size="small" column={{ xs: 1, sm: 2, lg: 4 }}>
              <Descriptions.Item label="Phone">{data.customer.phone ?? data.customer.phoneMasked ?? "—"}</Descriptions.Item>
              <Descriptions.Item label="Customer since">{formatDateTimeIst(data.customer.createdAt)}</Descriptions.Item>
              <Descriptions.Item label="Devices">{formatNumber(data.devices)}</Descriptions.Item>
              <Descriptions.Item label="Last in the app">{formatDateTimeIst(data.lastActivityAt)}</Descriptions.Item>
            </Descriptions>
          </Card>

          <Row gutter={[16, 16]}>
            <Col xs={24} xl={10}>
              <Card size="small" title="Screens they used most">
                <Table
                  size="small"
                  rowKey="screen"
                  pagination={false}
                  dataSource={data.topScreens}
                  locale={{ emptyText: "No screens in this range" }}
                  columns={[
                    { title: "Screen", dataIndex: "screen", render: (s: string) => screenLabel(s) },
                    { title: "Views", dataIndex: "views", align: "right" },
                    { title: "Time", dataIndex: "totalMs", align: "right", render: (ms: number) => formatClock(ms) },
                  ]}
                />
              </Card>
            </Col>
            <Col xs={24} xl={14}>
              <Card size="small" title="Where they dropped off" >
                {data.dropOffs.length === 0 ? (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No unfinished checkouts or payments" />
                ) : (
                  <Table
                    size="small"
                    rowKey={(d) => `${d.sessionId}-${d.step}`}
                    pagination={false}
                    dataSource={data.dropOffs}
                    onRow={(d) => ({ onClick: () => setOpen(d.sessionId), style: { cursor: "pointer" } })}
                    columns={[
                      { title: "Left at", dataIndex: "step", render: (s: string) => <Tag color={s === "payment" ? "warning" : "orange"}>{s === "payment" ? "Payment" : "Checkout"}</Tag> },
                      { title: "When (IST)", dataIndex: "at", render: (at: string) => formatDateTimeIst(at) },
                    ]}
                  />
                )}
              </Card>
            </Col>
          </Row>

          <Card size="small" title={`Sessions (${data.sessions.length})`} extra={<ExportCsvButton filename="app-analytics-journey-sessions" columns={sessionCsv} rows={data.sessions} />}>
            <Table<JourneySession>
              size="small"
              rowKey="sessionId"
              dataSource={data.sessions}
              scroll={{ x: "max-content" }}
              pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
              locale={{ emptyText: "No sessions in this range" }}
              onRow={(s) => ({ onClick: () => setOpen(s.sessionId), style: { cursor: "pointer" } })}
              columns={[
                { title: "Started (IST)", key: "start", render: (_, s) => formatDateTimeIst(s.startedAt) },
                { title: "Duration", key: "dur", align: "right", render: (_, s) => formatClock(s.durationMs) },
                { title: "Screens", dataIndex: "screensCount", align: "right" },
                { title: "Entry", key: "entry", render: (_, s) => (s.entryScreen ? screenLabel(s.entryScreen) : "—") },
                { title: "Exit", key: "exit", render: (_, s) => (s.exitScreen ? screenLabel(s.exitScreen) : "—") },
                { title: "Outcome", key: "out", render: (_, s) => (s.converted ? <Tag color="success">Booked</Tag> : s.reachedPayment ? <Tag color="warning">Reached payment</Tag> : s.reachedCheckout ? <Tag color="warning">Reached checkout</Tag> : <Tag>Browsing</Tag>) },
                { title: "Platform", dataIndex: "platform", render: (p: string) => <Tag>{p}</Tag> },
              ]}
            />
          </Card>

          <Card size="small" title={`Bookings in this range (${data.bookings.length})`} extra={<ExportCsvButton filename="app-analytics-journey-bookings" columns={bookingCsv} rows={data.bookings} />}>
            <Table<Booking>
              size="small"
              rowKey="id"
              dataSource={data.bookings}
              pagination={false}
              scroll={{ x: "max-content" }}
              locale={{ emptyText: "No bookings in this range" }}
              columns={[
                { title: "Booking", dataIndex: "bookingNo" },
                { title: "Status", dataIndex: "status", render: (s: string) => <Tag>{s}</Tag> },
                { title: "Amount", dataIndex: "payableTotal", align: "right", render: (n: number) => `₹${formatNumber(n)}` },
                { title: "Placed (IST)", dataIndex: "createdAt", render: (at: string) => formatDateTimeIst(at) },
                { title: "Source", dataIndex: "creationSource", render: (s: string | null) => s ?? "—" },
                { title: "Platform", dataIndex: "platform", render: (p: string | null) => p ?? "—" },
              ]}
            />
          </Card>
          <SessionTimelineDrawer sessionId={open} onClose={() => setOpen(null)} />
        </Space>
      )}
    </QueryState>
  );
}

export function JourneyTab({ filters, customerId, onPick }: { filters: AnalyticsFilterState; customerId: number | null; onPick: (id: number | null) => void }) {
  return (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="A customer's sessions are linked through the devices they signed in on, so some of their browsing before sign-in is included."
      />
      {customerId === null ? <Search onPick={onPick} /> : <Journey customerId={customerId} filters={filters} onClear={() => onPick(null)} />}
    </>
  );
}
