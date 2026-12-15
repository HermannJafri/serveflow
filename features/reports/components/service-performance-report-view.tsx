"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Button, Card, Col, Empty, Input, Row, Segmented, Select, Table, Tabs, Tag, Tooltip, Typography,
} from "antd";
import { DownloadOutlined, InfoCircleOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { listActiveCities, listActiveStates } from "@/features/master/services/master-service";
import {
  getServicePerformanceReport,
  type BookingKind,
  type OutcomeCounts,
  type PerformanceLineRow,
  type PerformanceServiceRow,
  type PerformanceStateRow,
  type ServicePerformanceReport,
} from "../services/reports-service";
import { TrendLineChart } from "./report-charts";
import { KpiTiles, formatCount } from "./report-kpis";
import { ReportShell, allTimeRange, type DateRangeValue } from "./report-shell";

const { Text } = Typography;

const money = (value: number) => `₹${Math.round(value).toLocaleString("en-IN")}`;
const day = (iso: string | null) => (iso ? dayjs(iso).format("DD MMM YYYY") : "—");
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);

const KIND_OPTIONS: { value: BookingKind; label: string; hint: string }[] = [
  { value: "ONE_TIME", label: "One-time bookings", hint: "Single jobs booked by customers, from the previous system to today." },
  { value: "VISIT", label: "Subscription visits", hint: "Each visit made under a package, such as daily car wash." },
  { value: "SUBSCRIPTION", label: "Subscriptions sold", hint: "Package purchases. Their status is the purchase order's, not the visits'." },
  { value: "ALL", label: "All", hint: "Everything above together." },
];

/** "62%" coloured by whether it is good news. */
function Rate({ value, good }: { value: number | null; good: "high" | "low" }) {
  if (value == null) return <Text type="secondary">—</Text>;
  const tone = good === "high"
    ? value >= 75 ? "success" : value >= 50 ? "warning" : "danger"
    : value <= 15 ? "success" : value <= 30 ? "warning" : "danger";
  return <Text type={tone}>{value}%</Text>;
}

/** The outcome columns every table shares, so the tables read the same way. */
function outcomeColumns<T extends OutcomeCounts>() {
  return [
    {
      title: "Booked",
      dataIndex: "bookings",
      align: "right" as const,
      width: 90,
      sorter: (a: T, b: T) => a.bookings - b.bookings,
      render: (v: number) => <Text strong>{formatCount(v)}</Text>,
    },
    { title: "Completed", dataIndex: "completed", align: "right" as const, width: 100, sorter: (a: T, b: T) => a.completed - b.completed, render: formatCount },
    { title: "Cancelled", dataIndex: "cancelled", align: "right" as const, width: 95, sorter: (a: T, b: T) => a.cancelled - b.cancelled, render: formatCount },
    {
      title: <Tooltip title="Still to be done: assigned, on the way, on hold and so on">Open</Tooltip>,
      dataIndex: "open",
      align: "right" as const,
      width: 70,
      render: formatCount,
    },
    {
      title: <Tooltip title="Left open on the previous system, which never closed them">Old, unclosed</Tooltip>,
      dataIndex: "unclosed",
      align: "right" as const,
      width: 110,
      render: (v: number) => (v ? formatCount(v) : <Text type="secondary">—</Text>),
    },
    {
      title: "Done %",
      key: "doneRate",
      align: "right" as const,
      width: 80,
      sorter: (a: T, b: T) => (pct(a.completed, a.bookings) ?? 0) - (pct(b.completed, b.bookings) ?? 0),
      render: (_: unknown, row: T) => <Rate value={pct(row.completed, row.bookings)} good="high" />,
    },
    {
      title: "Cancel %",
      key: "cancelRate",
      align: "right" as const,
      width: 85,
      sorter: (a: T, b: T) => (pct(a.cancelled, a.bookings) ?? 0) - (pct(b.cancelled, b.bookings) ?? 0),
      render: (_: unknown, row: T) => <Rate value={pct(row.cancelled, row.bookings)} good="low" />,
    },
    {
      title: <Tooltip title="What the completed jobs were billed. A legacy order counts at its invoice, not the price it was booked at.">Revenue</Tooltip>,
      dataIndex: "completedValue",
      align: "right" as const,
      width: 120,
      sorter: (a: T, b: T) => a.completedValue - b.completedValue,
      render: money,
    },
    {
      title: <Tooltip title="Money actually received for these bookings">Collected</Tooltip>,
      dataIndex: "collected",
      align: "right" as const,
      width: 120,
      sorter: (a: T, b: T) => a.collected - b.collected,
      render: money,
    },
  ];
}

/** Turns rows into a CSV download, for taking the numbers into a sheet. */
function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const outcomeCsv = (r: OutcomeCounts) => [
  r.bookings, r.completed, r.cancelled, r.open, r.unclosed,
  pct(r.completed, r.bookings) ?? "", pct(r.cancelled, r.bookings) ?? "", Math.round(r.completedValue), Math.round(r.collected),
];
const OUTCOME_HEADER = ["Booked", "Completed", "Cancelled", "Open", "Old unclosed", "Done %", "Cancel %", "Revenue", "Collected"];

/**
 * Every service, from the first imported order to today: how often it was
 * booked, how much of it was done, how much cancelled, where, and who came
 * back for it. Old and new names of the same work sit under one service line
 * (worked out on the server), so the years can be compared.
 */
export function ServicePerformanceReportView() {
  const [range, setRange] = useState<DateRangeValue>(allTimeRange);
  const [kind, setKind] = useState<BookingKind>("ONE_TIME");
  const [stateId, setStateId] = useState<number | undefined>();
  const [cityId, setCityId] = useState<number | undefined>();

  const dateFrom = range[0].format("YYYY-MM-DD");
  const dateTo = range[1].format("YYYY-MM-DD");

  const { data: states = [] } = useQuery({ queryKey: ["states", "active"], queryFn: listActiveStates });
  const { data: cities = [] } = useQuery({
    queryKey: ["cities", "active", stateId ?? "all"],
    queryFn: () => listActiveCities(stateId),
  });
  const { data, isFetching } = useQuery({
    queryKey: ["reports-service-performance", dateFrom, dateTo, kind, stateId, cityId],
    queryFn: () => getServicePerformanceReport({ dateFrom, dateTo, kind, stateId, cityId }),
  });

  const kindHint = KIND_OPTIONS.find((k) => k.value === kind)?.hint;

  return (
    <ReportShell
      title="Service Performance"
      range={range}
      onRangeChange={setRange}
      onClear={() => { setRange(allTimeRange()); setKind("ONE_TIME"); setStateId(undefined); setCityId(undefined); }}
      loading={isFetching}
      granularityNote={data ? `grouped by ${data.granularity}` : undefined}
      filters={
        <>
          <Segmented<BookingKind>
            value={kind}
            onChange={setKind}
            options={KIND_OPTIONS.map((k) => ({ value: k.value, label: k.label }))}
          />
          <Select
            allowClear
            placeholder="All states"
            style={{ width: 160 }}
            value={stateId}
            onChange={(v) => { setStateId(v); setCityId(undefined); }}
            options={states.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All cities"
            style={{ width: 170 }}
            value={cityId}
            onChange={setCityId}
            options={cities.map((c) => ({ value: c.id, label: c.name }))}
          />
        </>
      }
    >
      {kindHint && (
        <Text type="secondary" style={{ display: "block", marginBottom: 12, fontSize: 12 }}>
          <InfoCircleOutlined /> {kindHint}
        </Text>
      )}
      {!data ? (
        <Card><Empty description={isFetching ? "Loading…" : "No data"} /></Card>
      ) : (
        <Tabs
          items={[
            { key: "overview", label: "Overview", children: <OverviewTab data={data} /> },
            { key: "services", label: `Services (${data.lines.length})`, children: <ServicesTab data={data} /> },
            { key: "states", label: `States (${data.states.length})`, children: <StatesTab data={data} /> },
            { key: "cancellations", label: "Cancellations", children: <CancellationsTab data={data} /> },
            { key: "repeat", label: "Repeat customers", children: <RepeatTab data={data} /> },
          ]}
        />
      )}
    </ReportShell>
  );
}

// ── Overview ──────────────────────────────────────────────────────────────

function OverviewTab({ data }: { data: ServicePerformanceReport }) {
  const s = data.summary;
  const rate = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);
  const top = data.lines.slice(0, 8);
  const maxBooked = Math.max(1, ...top.map((l) => l.bookings));

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24}>
        <Card size="small">
          <KpiTiles
            items={[
              { label: "Booked", value: formatCount(s.bookings), color: "navy" },
              { label: `Completed (${rate(s.completionRate)})`, value: formatCount(s.completed), color: "green" },
              { label: `Cancelled (${rate(s.cancellationRate)})`, value: formatCount(s.cancelled), color: "red" },
              { label: "Revenue (completed)", value: money(s.completedValue), color: "purple" },
            ]}
          />
          <div style={{ height: 12 }} />
          <KpiTiles
            items={[
              { label: "Customers", value: formatCount(s.customers), color: "navy" },
              { label: "Booked 2+ times", value: formatCount(s.repeatCustomers), color: "orange" },
              { label: "Average job", value: s.averageValue == null ? "—" : money(s.averageValue), color: "info" },
              { label: "Collected", value: money(s.collected), color: "green" },
            ]}
          />
          {(s.unclosed > 0 || s.abandoned > 0) && (
            <Text type="secondary" style={{ display: "block", marginTop: 10, fontSize: 12 }}>
              {s.unclosed > 0 && <>{formatCount(s.unclosed)} old orders were left open on the old system and never closed. </>}
              {s.abandoned > 0 && <>{formatCount(s.abandoned)} checkouts never paid for are left out.</>}
            </Text>
          )}
        </Card>
      </Col>

      <Col xs={24} lg={14}>
        <Card size="small" title="Booked, completed and cancelled over time">
          <TrendLineChart
            height={300}
            data={data.trend.map((t) => ({ bucket: t.bucket, count: t.bookings, amount: t.completed, paid: t.cancelled }))}
            lines={[
              { dataKey: "count", name: "Booked", color: "#7c3aed" },
              { dataKey: "amount", name: "Completed", color: "#16a34a" },
              { dataKey: "paid", name: "Cancelled", color: "#dc2626" },
            ]}
          />
        </Card>
      </Col>

      <Col xs={24} lg={10}>
        <Card size="small" title="Top service lines">
          {top.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {top.map((l) => (
                <div key={l.line}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                    <Text strong>{l.line}</Text>
                    <Text type="secondary">
                      {formatCount(l.bookings)} · <Rate value={pct(l.completed, l.bookings)} good="high" /> done
                    </Text>
                  </div>
                  <OutcomeBar counts={l} max={maxBooked} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </Col>
    </Row>
  );
}

/** Completed / cancelled / open as one stacked bar, scaled to the largest. */
function OutcomeBar({ counts, max }: { counts: OutcomeCounts; max: number }) {
  const width = (n: number) => `${(n / max) * 100}%`;
  const rest = counts.open + counts.unclosed;
  return (
    <Tooltip title={`${counts.completed} completed · ${counts.cancelled} cancelled · ${rest} open or unclosed`}>
      <div style={{ display: "flex", height: 8, borderRadius: 999, overflow: "hidden", background: "var(--jf-surface-muted)", marginTop: 4 }}>
        <div style={{ width: width(counts.completed), background: "#16a34a" }} />
        <div style={{ width: width(counts.cancelled), background: "#dc2626" }} />
        <div style={{ width: width(rest), background: "#d97706" }} />
      </div>
    </Tooltip>
  );
}

// ── Services ──────────────────────────────────────────────────────────────

function ServicesTab({ data }: { data: ServicePerformanceReport }) {
  const [search, setSearch] = useState("");
  const lines = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return data.lines;
    return data.lines
      .map((l) => (l.line.toLowerCase().includes(needle)
        ? l
        : { ...l, services: l.services.filter((s) => s.name.toLowerCase().includes(needle)) }))
      .filter((l) => l.line.toLowerCase().includes(needle) || l.services.length > 0);
  }, [data.lines, search]);

  const exportCsv = () => downloadCsv(
    `service-performance-${dayjs().format("YYYY-MM-DD")}.csv`,
    ["Service line", "Service", "Old service", ...OUTCOME_HEADER, "Customers", "Repeat customers", "First booked", "Last booked"],
    data.lines.flatMap((l) => [
      [l.line, "(all)", "", ...outcomeCsv(l), l.customers, l.repeatCustomers, "", ""],
      ...l.services.map((s) => [
        l.line, s.name, s.old ? "yes" : "", ...outcomeCsv(s), s.customers, s.repeatCustomers, day(s.firstBookedAt), day(s.lastBookedAt),
      ]),
    ]),
  );

  return (
    <Card
      size="small"
      title="Every service line, and the services under it"
      extra={
        <div style={{ display: "flex", gap: 8 }}>
          <Input allowClear size="small" prefix={<SearchOutlined />} placeholder="Search service" value={search}
            onChange={(e) => setSearch(e.target.value)} style={{ width: 200 }} />
          <Button size="small" icon={<DownloadOutlined />} onClick={exportCsv}>CSV</Button>
        </div>
      }
    >
      <Table<PerformanceLineRow>
        rowKey="line"
        size="small"
        dataSource={lines}
        pagination={false}
        scroll={{ x: 1200 }}
        expandable={{
          expandedRowRender: (line) => <ServiceRows rows={line.services} />,
          rowExpandable: (line) => line.services.length > 0,
        }}
        columns={[
          {
            title: "Service line",
            dataIndex: "line",
            fixed: "left",
            width: 220,
            render: (name: string, row) => (
              <span>
                <Text strong>{name}</Text>
                <Text type="secondary" style={{ fontSize: 12 }}> · {row.services.length} service{row.services.length === 1 ? "" : "s"}</Text>
              </span>
            ),
          },
          ...outcomeColumns<PerformanceLineRow>(),
          { title: "Customers", dataIndex: "customers", align: "right", width: 100, render: formatCount },
          {
            title: <Tooltip title="Customers who booked this line two or more times">Came back</Tooltip>,
            dataIndex: "repeatCustomers",
            align: "right",
            width: 100,
            sorter: (a, b) => a.repeatCustomers - b.repeatCustomers,
            render: formatCount,
          },
        ]}
      />
      <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
        <Tag style={{ marginInlineEnd: 4 }}>old</Tag> is a service from the previous system or one switched off since, kept under the line its work belongs to.
        A booking with two services on one line counts once for the line.
      </Text>
    </Card>
  );
}

function ServiceRows({ rows }: { rows: PerformanceServiceRow[] }) {
  return (
    <Table<PerformanceServiceRow>
      rowKey="key"
      size="small"
      dataSource={rows}
      pagination={false}
      columns={[
        {
          title: "Service",
          dataIndex: "name",
          width: 240,
          render: (name: string, row) => (
            <span>{name} {row.old && <Tag style={{ marginInlineStart: 4 }}>old</Tag>}</span>
          ),
        },
        ...outcomeColumns<PerformanceServiceRow>(),
        { title: "Customers", dataIndex: "customers", align: "right", width: 95, render: formatCount },
        { title: "Came back", dataIndex: "repeatCustomers", align: "right", width: 95, render: formatCount },
        { title: "First", dataIndex: "firstBookedAt", width: 110, render: day },
        { title: "Last", dataIndex: "lastBookedAt", width: 110, render: day },
      ]}
    />
  );
}

// ── States ────────────────────────────────────────────────────────────────

function StatesTab({ data }: { data: ServicePerformanceReport }) {
  const exportCsv = () => downloadCsv(
    `service-performance-by-state-${dayjs().format("YYYY-MM-DD")}.csv`,
    ["State", "Service line", ...OUTCOME_HEADER],
    data.states.flatMap((s) => [
      [s.state, "(all)", ...outcomeCsv(s)],
      ...s.lines.map((l) => [s.state, l.line, ...outcomeCsv(l)]),
    ]),
  );

  // Line × state: which service sells where.
  const lineNames = data.lines.map((l) => l.line);
  const matrix = lineNames.map((line) => {
    const row: Record<string, OutcomeCounts | string> = { line };
    for (const state of data.states) {
      const found = state.lines.find((l) => l.line === line);
      if (found) row[String(state.stateId)] = found;
    }
    return row;
  });

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24}>
        <Card size="small" title="By state" extra={<Button size="small" icon={<DownloadOutlined />} onClick={exportCsv}>CSV</Button>}>
          <Table<PerformanceStateRow>
            rowKey="stateId"
            size="small"
            dataSource={data.states}
            pagination={false}
            scroll={{ x: 1100 }}
            expandable={{
              expandedRowRender: (state) => (
                <Table
                  rowKey="line"
                  size="small"
                  pagination={false}
                  dataSource={state.lines}
                  columns={[
                    { title: "Service line", dataIndex: "line", width: 240 },
                    ...outcomeColumns<OutcomeCounts & { line: string }>(),
                  ]}
                />
              ),
            }}
            columns={[
              { title: "State", dataIndex: "state", fixed: "left", width: 160, render: (v: string) => <Text strong>{v}</Text> },
              ...outcomeColumns<PerformanceStateRow>(),
              { title: "Customers", dataIndex: "customers", align: "right", width: 100, render: formatCount },
            ]}
          />
        </Card>
      </Col>

      <Col xs={24}>
        <Card size="small" title="Which service sells where (booked · done % · cancel %)">
          <Table
            rowKey="line"
            size="small"
            dataSource={matrix}
            pagination={false}
            scroll={{ x: 300 + data.states.length * 170 }}
            columns={[
              { title: "Service line", dataIndex: "line", fixed: "left", width: 220, render: (v: string) => <Text strong>{v}</Text> },
              ...data.states.map((state) => ({
                title: state.state,
                key: String(state.stateId),
                width: 170,
                align: "right" as const,
                render: (_: unknown, row: Record<string, OutcomeCounts | string>) => {
                  const c = row[String(state.stateId)] as OutcomeCounts | undefined;
                  if (!c) return <Text type="secondary">—</Text>;
                  return (
                    <span>
                      <Text strong>{formatCount(c.bookings)}</Text>
                      <Text type="secondary" style={{ fontSize: 12 }}> · </Text>
                      <Rate value={pct(c.completed, c.bookings)} good="high" />
                      <Text type="secondary" style={{ fontSize: 12 }}> · </Text>
                      <Rate value={pct(c.cancelled, c.bookings)} good="low" />
                    </span>
                  );
                },
              })),
            ]}
          />
        </Card>
      </Col>
    </Row>
  );
}

// ── Cancellations ────────────────────────────────────────────────────────

function CancellationsTab({ data }: { data: ServicePerformanceReport }) {
  const byRate = [...data.lines]
    .filter((l) => l.bookings > 0)
    .sort((a, b) => (pct(b.cancelled, b.bookings) ?? 0) - (pct(a.cancelled, a.bookings) ?? 0));
  const totalReasons = data.cancellationReasons.reduce((sum, r) => sum + r.count, 0);

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} lg={14}>
        <Card size="small" title="Cancelled most, by service line">
          <Table<PerformanceLineRow>
            rowKey="line"
            size="small"
            pagination={false}
            dataSource={byRate}
            columns={[
              { title: "Service line", dataIndex: "line", render: (v: string) => <Text strong>{v}</Text> },
              { title: "Booked", dataIndex: "bookings", align: "right", width: 90, render: formatCount },
              { title: "Cancelled", dataIndex: "cancelled", align: "right", width: 100, render: formatCount },
              {
                title: "Cancel %",
                key: "rate",
                align: "right",
                width: 90,
                render: (_: unknown, row) => <Rate value={pct(row.cancelled, row.bookings)} good="low" />,
              },
              {
                title: "Lost value",
                key: "lost",
                align: "right",
                width: 120,
                render: (_: unknown, row) => {
                  // What the cancellations would have been worth at this line's average job.
                  const avg = row.completed > 0 ? row.completedValue / row.completed : 0;
                  return avg > 0 ? <Tooltip title="Cancelled × this line's average completed job">{money(avg * row.cancelled)}</Tooltip> : "—";
                },
              },
            ]}
          />
        </Card>
      </Col>
      <Col xs={24} lg={10}>
        <Card size="small" title="Why bookings were cancelled">
          {data.cancellationReasons.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing cancelled in this range" />
          ) : (
            <Table
              rowKey="reason"
              size="small"
              pagination={false}
              dataSource={data.cancellationReasons}
              columns={[
                { title: "Reason", dataIndex: "reason" },
                { title: "Count", dataIndex: "count", align: "right", width: 90, render: formatCount },
                {
                  title: "Share",
                  key: "share",
                  align: "right",
                  width: 80,
                  render: (_: unknown, row: { count: number }) => `${pct(row.count, totalReasons) ?? 0}%`,
                },
              ]}
            />
          )}
          <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
            The previous system kept no cancellation reasons, so its cancellations show as such. Reasons are recorded for every cancellation since.
          </Text>
        </Card>
      </Col>
    </Row>
  );
}

// ── Repeat customers ──────────────────────────────────────────────────────

function RepeatTab({ data }: { data: ServicePerformanceReport }) {
  const [search, setSearch] = useState("");
  type Row = ServicePerformanceReport["repeatCustomers"][number];
  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return data.repeatCustomers;
    return data.repeatCustomers.filter((r) =>
      r.name.toLowerCase().includes(needle) || r.lines.some((l) => l.line.toLowerCase().includes(needle)));
  }, [data.repeatCustomers, search]);

  const lineRepeats = [...data.lines]
    .filter((l) => l.repeatBookings > 0)
    .sort((a, b) => b.repeatBookings - a.repeatBookings);

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24}>
        <Card size="small" title="What customers come back for">
          <Table<PerformanceLineRow>
            rowKey="line"
            size="small"
            pagination={false}
            dataSource={lineRepeats}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nobody booked the same line twice in this range" /> }}
            columns={[
              { title: "Service line", dataIndex: "line", render: (v: string) => <Text strong>{v}</Text> },
              {
                title: <Tooltip title="Bookings beyond each customer's first on this line">Repeat bookings</Tooltip>,
                dataIndex: "repeatBookings",
                align: "right",
                width: 140,
                render: (v: number) => <Text strong>{formatCount(v)}</Text>,
              },
              { title: "Came back", dataIndex: "repeatCustomers", align: "right", width: 110, render: formatCount },
              { title: "Customers", dataIndex: "customers", align: "right", width: 110, render: formatCount },
              {
                title: "Came-back share",
                key: "share",
                align: "right",
                width: 130,
                render: (_: unknown, row) => `${pct(row.repeatCustomers, row.customers) ?? 0}%`,
              },
            ]}
          />
        </Card>
      </Col>
      <Col xs={24}>
        <Card
          size="small"
          title="Customers who booked again"
          extra={<Input allowClear size="small" prefix={<SearchOutlined />} placeholder="Search customer or service" value={search}
            onChange={(e) => setSearch(e.target.value)} style={{ width: 240 }} />}
        >
          <Table<Row>
            rowKey="id"
            size="small"
            dataSource={rows}
            pagination={{ pageSize: 20, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: 1000 }}
            columns={[
              { title: "Customer", dataIndex: "name", width: 200, render: (v: string) => <Text strong>{v}</Text> },
              { title: "Bookings", dataIndex: "bookings", align: "right", width: 95, defaultSortOrder: "descend", sorter: (a, b) => a.bookings - b.bookings, render: formatCount },
              { title: "Completed", dataIndex: "completed", align: "right", width: 100, render: formatCount },
              { title: "Cancelled", dataIndex: "cancelled", align: "right", width: 95, render: formatCount },
              {
                title: "Booked for",
                key: "lines",
                render: (_: unknown, row) => (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                    {row.lines.map((l) => (
                      <Tag key={l.line} color={l.count >= 2 ? "purple" : undefined} style={{ marginInlineEnd: 0 }}>
                        {l.line}{l.count >= 2 ? ` ×${l.count}` : ""}
                      </Tag>
                    ))}
                  </div>
                ),
              },
              { title: "Revenue", dataIndex: "value", align: "right", width: 110, sorter: (a, b) => a.value - b.value, render: money },
              { title: "Collected", dataIndex: "collected", align: "right", width: 110, sorter: (a, b) => a.collected - b.collected, render: money },
              { title: "First", dataIndex: "firstBookedAt", width: 110, render: day },
              { title: "Last", dataIndex: "lastBookedAt", width: 110, sorter: (a, b) => a.lastBookedAt.localeCompare(b.lastBookedAt), render: day },
            ]}
          />
          <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
            Up to 500 customers with two or more bookings in the range, most bookings first.
          </Text>
        </Card>
      </Col>
    </Row>
  );
}

