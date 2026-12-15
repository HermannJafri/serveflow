"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, App, Button, Card, DatePicker, Drawer, Space, Table, Tag, Typography } from "antd";
import { CopyOutlined, DownloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { downloadCsv, toCsv, type CsvColumn } from "@/lib/utils/csv";
import { addDays, istDayKey } from "../lib/filters";
import { formatDayLabel, formatNumber } from "../lib/format";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { OutOfLocationPlace, SourceCounts, SourceDay, SourceKey, SourceReport } from "../types";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";

const { RangePicker } = DatePicker;
const { Title, Text } = Typography;
const FORMAT = "YYYY-MM-DD";

/** In the order the report shows them: the paid and shared channels first. */
const SOURCES: { key: SourceKey; label: string; color: string }[] = [
  { key: "FACEBOOK", label: "Facebook", color: "blue" },
  { key: "INSTAGRAM", label: "Instagram", color: "magenta" },
  { key: "GOOGLE", label: "Google Ads", color: "green" },
  { key: "WHATSAPP", label: "WhatsApp", color: "cyan" },
  { key: "DIRECT", label: "Direct", color: "default" },
  { key: "DASHBOARD", label: "Dashboard (office)", color: "purple" },
  { key: "OTHER", label: "Other", color: "orange" },
  { key: "NOT_RECORDED", label: "Not recorded", color: "default" },
];

const rupees = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
const used = (counts: SourceCounts) => counts.registrations > 0 || counts.bookings > 0;

interface CsvRow { date: string; label: string; counts: SourceCounts }

const CSV: CsvColumn<CsvRow>[] = [
  { header: "Day", value: (r) => r.date },
  { header: "Source", value: (r) => r.label },
  { header: "Registrations", value: (r) => r.counts.registrations },
  { header: "Registered on website", value: (r) => r.counts.byPlatform.web },
  { header: "Registered on Android", value: (r) => r.counts.byPlatform.android },
  { header: "Registered on iPhone", value: (r) => r.counts.byPlatform.ios },
  { header: "Registered by office", value: (r) => r.counts.byPlatform.office },
  { header: "Out of location", value: (r) => r.counts.outOfLocation ?? 0 },
  { header: "Bookings", value: (r) => r.counts.bookings },
  { header: "Cancelled", value: (r) => r.counts.cancelled },
  { header: "Booking value (not cancelled)", value: (r) => Math.round(r.counts.value) },
];

const PLACE_CSV: CsvColumn<OutOfLocationPlace>[] = [
  { header: "Pincode", value: (p) => p.pincode ?? "" },
  { header: "Pincode typed by the customer (no location)", value: (p) => (p.typed ? "Yes" : "") },
  { header: "Area", value: (p) => p.locality ?? "" },
  { header: "State", value: (p) => p.state ?? "" },
  { header: "Customers", value: (p) => p.customers },
  { header: "Latitude", value: (p) => p.latitude ?? "" },
  { header: "Longitude", value: (p) => p.longitude ?? "" },
];

/**
 * Where a source's out-of-location registrations were, by pincode, to keep
 * an ad away from those places: copy the pincodes for Meta's location
 * exclusions, or download them with their areas and coordinates.
 */
function OutOfLocationDrawer({ from, to, source, label, onClose }: {
  from: string;
  to: string;
  source: SourceKey | null;
  label: string;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const query = useQuery({
    queryKey: ["app-analytics", "out-of-location", from, to, source ?? "all"],
    queryFn: () => appAnalyticsService.outOfLocation(from, to, source ?? undefined),
  });
  const places = query.data?.places ?? [];
  const pincodes = [...new Set(places.map((p) => p.pincode).filter((p): p is string => !!p))];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pincodes.join(", "));
      void message.success(`${pincodes.length} pincodes copied`);
    } catch {
      void message.error("Could not copy — use the CSV instead");
    }
  };
  return (
    <Drawer open onClose={onClose} width={720} title={`Out of location · ${label} · ${formatDayLabel(from)} – ${formatDayLabel(to)}`}>
      <Space direction="vertical" size={12} style={{ width: "100%" }}>
        <Text type="secondary">
          Where each customer&apos;s phone was the last time the app said &quot;not available here&quot;. Paste the pincodes
          into the ad&apos;s location exclusions, or use the coordinates to exclude a radius around a place.
        </Text>
        <Space wrap>
          <Button icon={<CopyOutlined />} onClick={copy} disabled={pincodes.length === 0}>Copy pincodes ({pincodes.length})</Button>
          <Button
            icon={<DownloadOutlined />}
            disabled={places.length === 0}
            onClick={() => downloadCsv(`out-of-location-${(source ?? "all").toLowerCase()}-${from}-to-${to}.csv`, toCsv(PLACE_CSV, places, { bom: true }))}
          >
            CSV
          </Button>
        </Space>
        <QueryState query={query}>
          {(data) => (
            <Table<OutOfLocationPlace>
              size="small"
              rowKey={(p) => `${p.pincode ?? "none"}-${p.typed}`}
              dataSource={data.places}
              pagination={data.places.length > 50 ? { pageSize: 50, showSizeChanger: false } : false}
              columns={[
                {
                  title: "Pincode",
                  render: (_, p) => p.pincode
                    ? <span>{p.pincode}{p.typed ? <Tag bordered={false} style={{ marginInlineStart: 6 }}>typed</Tag> : null}</span>
                    : <Text type="secondary">Not known</Text>,
                },
                { title: "Area", render: (_, p) => p.locality ?? "—" },
                { title: "State", render: (_, p) => p.state ?? "—" },
                { title: "Customers", align: "right", dataIndex: "customers" },
                {
                  title: "Location",
                  render: (_, p) => p.latitude != null && p.longitude != null
                    ? <a href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`} target="_blank" rel="noopener noreferrer">Map</a>
                    : "—",
                },
              ]}
            />
          )}
        </QueryState>
      </Space>
    </Drawer>
  );
}

function Report({ data }: { data: SourceReport }) {
  const [places, setPlaces] = useState<{ source: SourceKey | null; label: string } | null>(null);
  // Only the sources that had anything in these days get a row or a column.
  const shown = SOURCES.filter((source) => used(data.totals[source.key]));
  const total = useMemo(() => SOURCES.reduce(
    (sum, s) => ({
      registrations: sum.registrations + data.totals[s.key].registrations,
      outOfLocation: sum.outOfLocation + (data.totals[s.key].outOfLocation ?? 0),
      bookings: sum.bookings + data.totals[s.key].bookings,
      value: sum.value + data.totals[s.key].value,
    }),
    { registrations: 0, outOfLocation: 0, bookings: 0, value: 0 },
  ), [data]);
  const csvRows: CsvRow[] = data.days.flatMap((day) =>
    shown.map((s) => ({ date: day.date, label: s.label, counts: day.sources[s.key] })));
  const days = [...data.days].reverse();

  if (shown.length === 0) {
    return <Alert type="info" showIcon message="No registrations or bookings in these days." />;
  }

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card size="small" title={`By source · ${formatDayLabel(data.from)} – ${formatDayLabel(data.to)}`}>
        <Table
          size="small"
          rowKey="key"
          pagination={false}
          scroll={{ x: 1000 }}
          dataSource={shown.map((s) => ({ ...s, counts: data.totals[s.key] }))}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0}><Text strong>All sources</Text></Table.Summary.Cell>
              <Table.Summary.Cell index={1} align="right"><Text strong>{formatNumber(total.registrations)}</Text></Table.Summary.Cell>
              <Table.Summary.Cell index={2} colSpan={4} />
              <Table.Summary.Cell index={6} align="right">
                <Button type="link" size="small" style={{ padding: 0 }} disabled={total.outOfLocation === 0} onClick={() => setPlaces({ source: null, label: "All sources" })}>
                  <Text strong>{formatNumber(total.outOfLocation)}</Text>
                </Button>
                <Text type="secondary"> ({pct(total.outOfLocation, total.registrations)})</Text>
              </Table.Summary.Cell>
              <Table.Summary.Cell index={7} align="right"><Text strong>{formatNumber(total.bookings)}</Text></Table.Summary.Cell>
              <Table.Summary.Cell index={8} />
              <Table.Summary.Cell index={9} align="right"><Text strong>{rupees(total.value)}</Text></Table.Summary.Cell>
            </Table.Summary.Row>
          )}
          columns={[
            { title: "Source", render: (_, r) => <Tag color={r.color} bordered={false}>{r.label}</Tag> },
            { title: "Registrations", align: "right", render: (_, r) => <Text strong>{formatNumber(r.counts.registrations)}</Text> },
            { title: "Website", align: "right", render: (_, r) => formatNumber(r.counts.byPlatform.web) },
            { title: "Android", align: "right", render: (_, r) => formatNumber(r.counts.byPlatform.android) },
            { title: "iPhone", align: "right", render: (_, r) => formatNumber(r.counts.byPlatform.ios) },
            { title: "Office", align: "right", render: (_, r) => formatNumber(r.counts.byPlatform.office) },
            {
              title: "Out of location",
              align: "right",
              render: (_, r) => {
                const n = r.counts.outOfLocation ?? 0;
                return n > 0 ? (
                  <span>
                    <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setPlaces({ source: r.key, label: r.label })}>
                      <Text type="warning" underline>{formatNumber(n)}</Text>
                    </Button>
                    <Text type="secondary"> ({pct(n, r.counts.registrations)})</Text>
                  </span>
                ) : <Text type="secondary">0</Text>;
              },
            },
            { title: "Bookings", align: "right", render: (_, r) => <Text strong>{formatNumber(r.counts.bookings)}</Text> },
            { title: "Cancelled", align: "right", render: (_, r) => formatNumber(r.counts.cancelled) },
            { title: "Booking value", align: "right", render: (_, r) => rupees(r.counts.value) },
          ]}
        />
      </Card>

      <Card
        size="small"
        title="By day — registrations / bookings"
        extra={<ExportCsvButton filename={`sources-${data.from}-to-${data.to}`} columns={CSV} rows={csvRows} />}
      >
        <Table<SourceDay>
          size="small"
          rowKey="date"
          pagination={days.length > 31 ? { pageSize: 31, showSizeChanger: false } : false}
          scroll={{ x: 200 + shown.length * 120 }}
          dataSource={days}
          columns={[
            { title: "Day", fixed: "left", width: 120, render: (_, day) => formatDayLabel(day.date) },
            ...shown.map((s) => ({
              title: s.label,
              align: "right" as const,
              render: (_: unknown, day: SourceDay) => {
                const c = day.sources[s.key];
                return used(c)
                  ? <span><Text strong>{formatNumber(c.registrations)}</Text><Text type="secondary"> / {formatNumber(c.bookings)}</Text></span>
                  : <Text type="secondary">—</Text>;
              },
            })),
          ]}
        />
      </Card>
      {places ? (
        <OutOfLocationDrawer from={data.from} to={data.to} source={places.source} label={places.label} onClose={() => setPlaces(null)} />
      ) : null}
    </Space>
  );
}

/**
 * Source Analytics: how many people registered and how many bookings were
 * made through each source — Facebook, Instagram, Google, WhatsApp, Direct,
 * the office — day by day, from the source kept on each account and booking.
 */
export function SourceAnalyticsView() {
  const [range, setRange] = useState<[string, string]>(() => {
    const today = istDayKey(new Date());
    return [addDays(today, -6), today];
  });
  const query = useQuery({
    queryKey: ["app-analytics", "sources", range],
    queryFn: () => appAnalyticsService.sources(range[0], range[1]),
    placeholderData: keepPreviousData,
  });

  return (
    <div style={{ padding: "0 4px" }}>
      <div style={{ marginBottom: 12 }}>
        <Title level={4} style={{ margin: 0 }}>Source Analytics</Title>
        <Text type="secondary">
          Registrations and bookings by where the customer came from, on the India day they happened.
        </Text>
      </div>
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Card size="small">
          <Space wrap size={16}>
            <RangePicker
              allowClear={false}
              value={[dayjs(range[0], FORMAT), dayjs(range[1], FORMAT)]}
              disabledDate={(day) => day.isAfter(dayjs().add(1, "day"), "day")}
              onChange={(values) => { if (values?.[0] && values[1]) setRange([values[0].format(FORMAT), values[1].format(FORMAT)]); }}
            />
            <Text type="secondary">At most 92 days.</Text>
          </Space>
        </Card>
        <Alert
          type="info"
          showIcon
          message="How the source is decided"
          description={
            <ul style={{ margin: 0, paddingInlineStart: 18 }}>
              <li>A registration counts for the source of the account: the app install&apos;s Play Store referrer, the ad tags of the page a website visitor landed on, or the office&apos;s pick.</li>
              <li>A booking counts for its own source: the customer&apos;s when they came from an ad or WhatsApp, otherwise Direct (app or website) or Dashboard (office). The office can correct it on the booking.</li>
              <li>Out of location: registered, have seen the app&apos;s &quot;not available here&quot; screen, and have never booked.</li>
              <li>Website registrations were all Direct until the website began reading ad tags. &quot;Not recorded&quot; is from before sources were kept (17 Oct).</li>
            </ul>
          }
        />
        <QueryState query={query}>{(data) => <Report data={data} />}</QueryState>
      </Space>
    </div>
  );
}
