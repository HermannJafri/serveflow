"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, Card, Col, DatePicker, Input, Radio, Row, Space, Statistic, Table, Tag, Typography } from "antd";
import dayjs from "dayjs";
import type { CsvColumn } from "@/lib/utils/csv";
import { addDays, istDayKey } from "../lib/filters";
import { formatDayLabel, formatNumber, formatPercent } from "../lib/format";
import { compareWithMeta, parseCount, ZONE_LABEL } from "../lib/meta-check";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { MetaCheckDay, MetaCheckResponse, MetaCheckZone } from "../types";
import { ExportCsvButton } from "./export-csv-button";
import { QueryState } from "./query-state";

const { RangePicker } = DatePicker;
const { Text, Paragraph } = Typography;
const FORMAT = "YYYY-MM-DD";

const CSV: CsvColumn<MetaCheckDay>[] = [
  { header: "Day", value: (r) => r.date },
  { header: "App bookings", value: (r) => r.appBookings },
  { header: "Purchase: office", value: (r) => r.purchase.office },
  { header: "Purchase: website", value: (r) => r.purchase.website },
  { header: "Purchase: Android app", value: (r) => r.purchase.android },
  { header: "Purchase: iPhone app", value: (r) => r.purchase.ios },
  { header: "Purchase: should show in Meta", value: (r) => r.purchase.expected },
  { header: "App bookings the server also sent", value: (r) => r.serverBackup },
  { header: "BookingCompleted", value: (r) => r.bookingCompleted },
  { header: "Complete registration", value: (r) => r.registrations },
];

const TONE_COLOR = { match: "success", close: "warning", off: "error", none: "default" } as const;
const TONE_TEXT = { match: "Matches", close: "Close", off: "Look closer", none: "" } as const;

/** One row of the comparison: our number, a box for Meta's, and what that makes. */
function CompareRow({ label, hint, expected, value, onChange }: {
  label: string; hint: string; expected: number; value: string; onChange: (text: string) => void;
}) {
  const shown = parseCount(value);
  const match = compareWithMeta(expected, shown);
  return (
    <Row gutter={[12, 8]} align="middle" style={{ padding: "10px 0", borderTop: "1px solid var(--ant-color-split, rgba(128,128,128,.2))" }}>
      <Col xs={24} md={9}>
        <div style={{ fontWeight: 600 }}>{label}</div>
        <Text type="secondary" style={{ fontSize: 12.5 }}>{hint}</Text>
      </Col>
      <Col xs={8} md={4}><Statistic title="Our records" value={expected} formatter={(v) => formatNumber(Number(v))} styles={{ content: { fontSize: 20 } }} /></Col>
      <Col xs={16} md={5}>
        <Input
          inputMode="numeric"
          placeholder="Meta shows…"
          aria-label={`${label} shown in Events Manager`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          allowClear
        />
      </Col>
      <Col xs={24} md={6}>
        {match.tone === "none" ? (
          <Text type="secondary">{shown === null ? "Type Meta's number to compare" : "Nothing expected"}</Text>
        ) : (
          <Space size={8} wrap>
            <Tag color={TONE_COLOR[match.tone]}>{TONE_TEXT[match.tone]}</Tag>
            <span>{formatPercent(match.rate)}</span>
            <Text type="secondary">
              {match.gap === 0 ? "equal" : (match.gap ?? 0) > 0 ? `${formatNumber(match.gap)} missing in Meta` : `${formatNumber(-(match.gap ?? 0))} more in Meta`}
            </Text>
          </Space>
        )}
      </Col>
    </Row>
  );
}

function Report({ data }: { data: MetaCheckResponse }) {
  const [purchase, setPurchase] = useState("");
  const [completed, setCompleted] = useState("");
  const [registered, setRegistered] = useState("");
  const { totals } = data;

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      {!data.capiConfigured && (
        <Alert type="warning" showIcon message="The server is not set up to send to Meta here, so office and website purchases show 0." />
      )}

      <Card size="small" title="Compare with Events Manager">
        <Paragraph type="secondary" style={{ marginBottom: 4 }}>
          Open Events Manager for the same days and type what it shows for each event. Use <b>{ZONE_LABEL[data.zone]}</b>: set the same dates there.
        </Paragraph>
        <CompareRow
          label="Purchase"
          hint={`Office ${formatNumber(totals.purchase.office)} + website ${formatNumber(totals.purchase.website)} + Android app ${formatNumber(totals.purchase.android)} + iPhone app ${formatNumber(totals.purchase.ios)}`}
          expected={totals.purchase.expected}
          value={purchase}
          onChange={setPurchase}
        />
        <CompareRow
          label="BookingCompleted"
          hint="App bookings placed for good, and package visits"
          expected={totals.bookingCompleted}
          value={completed}
          onChange={setCompleted}
        />
        <CompareRow
          label="Complete registration"
          hint="New customers who signed up in the Android or iPhone app"
          expected={totals.registrations}
          value={registered}
          onChange={setRegistered}
        />
      </Card>

      <Alert
        type="info"
        showIcon
        message="Why Meta can show a little less"
        description={
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Office and website purchases are sent by our server, so they should match exactly.</li>
            <li>App events are sent by the phone. If the phone is offline, or the app is closed before it sends, that event is lost. Until the server copy was switched off, Android bookings were also sent by our server, which made Events Manager list them twice (the “server copy” count in our records).</li>
            <li>Older app versions send less. Events Manager counts days in Pacific time, so use Meta days here when comparing.</li>
          </ul>
        }
      />

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={16}>
          <Card size="small" title="By day" extra={<ExportCsvButton filename="meta-check" columns={CSV} rows={data.days} />}>
            <Table<MetaCheckDay>
              size="small"
              rowKey="date"
              dataSource={data.days}
              pagination={{ pageSize: 15, hideOnSinglePage: true, showSizeChanger: false }}
              scroll={{ x: "max-content" }}
              columns={[
                { title: "Day", dataIndex: "date", render: (day: string) => formatDayLabel(day) },
                { title: "App bookings", dataIndex: "appBookings", align: "right", render: formatNumber },
                { title: "Office", align: "right", render: (_: unknown, r) => formatNumber(r.purchase.office) },
                { title: "Website", align: "right", render: (_: unknown, r) => formatNumber(r.purchase.website) },
                { title: "Android", align: "right", render: (_: unknown, r) => formatNumber(r.purchase.android) },
                { title: "iPhone", align: "right", render: (_: unknown, r) => formatNumber(r.purchase.ios) },
                { title: "Purchase in Meta", align: "right", render: (_: unknown, r) => <b>{formatNumber(r.purchase.expected)}</b> },
                { title: "BookingCompleted", dataIndex: "bookingCompleted", align: "right", render: formatNumber },
                { title: "Sign-ups", dataIndex: "registrations", align: "right", render: formatNumber },
              ]}
              summary={() => (
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}><b>Total</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={1} align="right"><b>{formatNumber(totals.appBookings)}</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={2} align="right"><b>{formatNumber(totals.purchase.office)}</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={3} align="right"><b>{formatNumber(totals.purchase.website)}</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={4} align="right"><b>{formatNumber(totals.purchase.android)}</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={5} align="right"><b>{formatNumber(totals.purchase.ios)}</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={6} align="right"><b>{formatNumber(totals.purchase.expected)}</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={7} align="right"><b>{formatNumber(totals.bookingCompleted)}</b></Table.Summary.Cell>
                  <Table.Summary.Cell index={8} align="right"><b>{formatNumber(totals.registrations)}</b></Table.Summary.Cell>
                </Table.Summary.Row>
              )}
            />
          </Card>
        </Col>
        <Col xs={24} xl={8}>
          <Card size="small" title="Where new app customers came from">
            <Text type="secondary" style={{ fontSize: 12.5, display: "block", marginBottom: 8 }}>
              Install source Google Play reports for sign-ups in this range. “unknown” is a customer on an older app version, or an install with no source.
            </Text>
            <Table<{ source: string; count: number }>
              size="small"
              rowKey="source"
              dataSource={data.installSources}
              pagination={false}
              locale={{ emptyText: "No sign-ups in this range" }}
              columns={[
                { title: "Source", dataIndex: "source" },
                { title: "Sign-ups", dataIndex: "count", align: "right", render: formatNumber },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </Space>
  );
}

export function MetaCheckTab() {
  const [zone, setZone] = useState<MetaCheckZone>("PT");
  const [range, setRange] = useState<[string, string]>(() => {
    const today = istDayKey(new Date());
    return [addDays(today, -6), today];
  });
  const query = useQuery({
    queryKey: ["app-analytics", "meta-check", range, zone],
    queryFn: () => appAnalyticsService.metaCheck(range[0], range[1], zone),
    placeholderData: keepPreviousData,
  });

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card size="small">
        <Space wrap size={16}>
          <RangePicker
            allowClear={false}
            value={[dayjs(range[0], FORMAT), dayjs(range[1], FORMAT)]}
            disabledDate={(day) => day.isAfter(dayjs().add(1, "day"), "day")}
            onChange={(values) => { if (values?.[0] && values[1]) setRange([values[0].format(FORMAT), values[1].format(FORMAT)]); }}
          />
          <Radio.Group value={zone} onChange={(event) => setZone(event.target.value as MetaCheckZone)} optionType="button" options={[
            { value: "PT", label: ZONE_LABEL.PT },
            { value: "IST", label: ZONE_LABEL.IST },
          ]} />
          <Text type="secondary">At most 62 days.</Text>
        </Space>
      </Card>
      <QueryState query={query}>{(data) => <Report data={data} />}</QueryState>
    </Space>
  );
}
