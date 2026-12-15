"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Alert, Button, Card, Col, DatePicker, Empty, Row, Segmented, Select, Skeleton, Space, Statistic, Table, Typography } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { downloadCsv, toCsv, type CsvColumn } from "@/lib/utils/csv";
import { getTeamReport, listStates } from "../services/telecalling-service";
import type { TeamAgentDay, TeamAgentReport, TelecallingMeta } from "../types";
import { WON_OUTCOMES, allOutcomes } from "./outcome-meta";

const { RangePicker } = DatePicker;
const { Text } = Typography;
const FORMAT = "YYYY-MM-DD";

type Preset = "today" | "7d" | "month" | "90d" | "custom";

/** Today in India, whatever the browser's clock zone. */
const indiaToday = () => dayjs(new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10));

function presetRange(preset: Exclude<Preset, "custom">): [string, string] {
  const today = indiaToday();
  const from = preset === "today" ? today
    : preset === "7d" ? today.subtract(6, "day")
    : preset === "month" ? today.startOf("month")
    : today.subtract(89, "day");
  return [from.format(FORMAT), today.format(FORMAT)];
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const num = (n: number) => n.toLocaleString("en-IN");
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—");
const won = (r: TeamAgentReport) => WON_OUTCOMES.reduce((s, k) => s + (r.totals.outcomes[k] ?? 0), 0);
const out = (r: TeamAgentReport, key: string) => r.totals.outcomes[key] ?? 0;

/** One person's days, newest first, for the expanded row. */
function AgentDays({ days }: { days: TeamAgentDay[] }) {
  const rows = [...days].reverse().filter((d) => d.calls > 0 || d.bookings > 0);
  if (rows.length === 0) return <Text type="secondary">No calls or bookings on any of these days.</Text>;
  return (
    <Table<TeamAgentDay>
      size="small"
      rowKey="date"
      pagination={false}
      dataSource={rows}
      columns={[
        { title: "Day", render: (_, d) => dayjs(d.date).format("ddd D MMM") },
        { title: "Calls", align: "right", dataIndex: "calls" },
        { title: "Connected", align: "right", render: (_, d) => `${d.connected} (${pct(d.connected, d.calls)})` },
        { title: "Bookings", align: "right", dataIndex: "bookings" },
        { title: "Booked value", align: "right", render: (_, d) => rupees(d.value) },
        { title: "Paid sales", align: "right", render: (_, d) => rupees(d.paidValue) },
      ]}
    />
  );
}

/**
 * Team report: what each telecaller did over the chosen days — calls in all
 * and per day, how many got through, what they ended in, and the bookings
 * each made in the dashboard with what they come to. Managers only.
 */
export function TeamReportPanel({ meta }: { meta: TelecallingMeta }) {
  const [preset, setPreset] = useState<Preset>("7d");
  const [range, setRange] = useState<[string, string]>(() => presetRange("7d"));
  const [stateId, setStateId] = useState<number | undefined>();
  // The states this manager may see, as on New campaign.
  const states = useQuery({ queryKey: ["telecalling", "states"], queryFn: listStates, staleTime: 300_000 });
  const report = useQuery({
    queryKey: ["telecalling", "report", range, stateId ?? "all"],
    queryFn: () => getTeamReport(range[0], range[1], stateId),
    placeholderData: keepPreviousData,
  });

  const agents = useMemo(() => report.data?.agents ?? [], [report.data]);
  const dayCount = report.data ? dayjs(report.data.to).diff(dayjs(report.data.from), "day") + 1 : 1;
  const totals = useMemo(() => agents.reduce(
    (s, a) => ({
      calls: s.calls + a.totals.calls,
      connected: s.connected + a.totals.connected,
      won: s.won + won(a),
      bookings: s.bookings + a.totals.bookings,
      value: s.value + a.totals.value,
      paid: s.paid + a.totals.paid,
      paidValue: s.paidValue + a.totals.paidValue,
    }),
    { calls: 0, connected: 0, won: 0, bookings: 0, value: 0, paid: 0, paidValue: 0 },
  ), [agents]);
  // Outcomes across both audiences, for the CSV's columns.
  const outcomeDefs = useMemo(() => {
    const seen = new Map<string, string>();
    for (const o of allOutcomes(meta)) if (!seen.has(o.key)) seen.set(o.key, o.label);
    return [...seen.entries()];
  }, [meta]);

  const exportCsv = (which: "employee" | "day") => {
    if (!report.data) return;
    const perAgent: CsvColumn<TeamAgentReport>[] = [
      { header: "Employee", value: (r) => r.agent.name },
      { header: "Calls", value: (r) => r.totals.calls },
      { header: "Calls per day", value: (r) => Math.round((r.totals.calls / dayCount) * 10) / 10 },
      { header: "People called", value: (r) => r.totals.people },
      { header: "Connected", value: (r) => r.totals.connected },
      ...outcomeDefs.map(([key, label]) => ({ header: label, value: (r: TeamAgentReport) => out(r, key) })),
      { header: "Bookings", value: (r) => r.totals.bookings },
      { header: "Cancelled", value: (r) => r.totals.cancelled },
      { header: "Booked value (not cancelled)", value: (r) => Math.round(r.totals.value) },
      { header: "Completed & paid", value: (r) => r.totals.paid },
      { header: "Paid sales", value: (r) => Math.round(r.totals.paidValue) },
    ];
    const daily: CsvColumn<{ name: string; day: TeamAgentDay }>[] = [
      { header: "Day", value: (r) => r.day.date },
      { header: "Employee", value: (r) => r.name },
      { header: "Calls", value: (r) => r.day.calls },
      { header: "Connected", value: (r) => r.day.connected },
      { header: "Bookings", value: (r) => r.day.bookings },
      { header: "Booked value (not cancelled)", value: (r) => Math.round(r.day.value) },
      { header: "Paid sales", value: (r) => Math.round(r.day.paidValue) },
    ];
    const dailyRows = agents.flatMap((a) => a.days.map((day) => ({ name: a.agent.name, day })));
    const stateName = stateId ? states.data?.find((s) => s.id === stateId)?.name : undefined;
    const name = `telecalling-${stateName ? `${stateName.toLowerCase().replace(/\s+/g, "-")}-` : ""}${report.data.from}-to-${report.data.to}`;
    // One file per press: a second download started by the same click is
    // held back by the browser behind a "download multiple files" prompt.
    if (which === "employee") downloadCsv(`${name}-by-employee.csv`, toCsv(perAgent, agents, { bom: true }));
    else downloadCsv(`${name}-by-day.csv`, toCsv(daily, dailyRows, { bom: true }));
  };

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Space wrap size={12}>
        <Segmented<Preset>
          value={preset}
          onChange={(value) => {
            setPreset(value);
            if (value !== "custom") setRange(presetRange(value));
          }}
          options={[
            { value: "today", label: "Today" },
            { value: "7d", label: "Last 7 days" },
            { value: "month", label: "This month" },
            { value: "90d", label: "Last 90 days" },
            { value: "custom", label: "Pick dates" },
          ]}
        />
        {preset === "custom" && (
          <RangePicker
            allowClear={false}
            value={[dayjs(range[0], FORMAT), dayjs(range[1], FORMAT)]}
            disabledDate={(d) => d.isAfter(indiaToday(), "day")}
            onChange={(v) => { if (v?.[0] && v[1]) setRange([v[0].format(FORMAT), v[1].format(FORMAT)]); }}
          />
        )}
        <Select
          allowClear
          placeholder="All states"
          style={{ width: 170 }}
          value={stateId}
          onChange={(value?: number) => setStateId(value)}
          loading={states.isLoading}
          options={(states.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
        />
        <Button icon={<DownloadOutlined />} onClick={() => exportCsv("employee")} disabled={agents.length === 0}>CSV by employee</Button>
        <Button icon={<DownloadOutlined />} onClick={() => exportCsv("day")} disabled={agents.length === 0}>CSV by day</Button>
      </Space>

      {report.isError && !report.data ? (
        <Alert type="error" showIcon message={getApiErrorMessage(report.error, "Could not load the team report")} />
      ) : report.isPending ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : agents.length === 0 ? (
        <Empty description="Nobody made calls or is on a campaign in these days" />
      ) : (
        <>
          <Row gutter={[12, 12]}>
            <Col xs={12} md={5}><Card size="small"><Statistic title="Calls" value={totals.calls} formatter={(v) => num(Number(v))} /></Card></Col>
            <Col xs={12} md={5}><Card size="small"><Statistic title="Connected" value={totals.connected} suffix={<Text type="secondary" style={{ fontSize: 13 }}>{pct(totals.connected, totals.calls)}</Text>} /></Card></Col>
            <Col xs={12} md={4}><Card size="small"><Statistic title="Deals closed" value={totals.won} /></Card></Col>
            <Col xs={12} md={4}><Card size="small"><Statistic title="Bookings" value={totals.bookings} suffix={<Text type="secondary" style={{ fontSize: 13 }}>{rupees(totals.value)}</Text>} /></Card></Col>
            <Col xs={24} md={6}><Card size="small"><Statistic title="Paid sales" value={rupees(totals.paidValue)} suffix={<Text type="secondary" style={{ fontSize: 13 }}>{totals.paid} completed & paid</Text>} /></Card></Col>
          </Row>

          <Table<TeamAgentReport>
            size="small"
            rowKey={(r) => r.agent.id}
            pagination={false}
            scroll={{ x: 1000 }}
            dataSource={agents}
            expandable={{ expandedRowRender: (r) => <AgentDays days={r.days} /> }}
            columns={[
              { title: "Employee", fixed: "left", render: (_, r) => <Text strong>{r.agent.name}</Text> },
              { title: "Calls", align: "right", sorter: (a, b) => a.totals.calls - b.totals.calls, render: (_, r) => <Text strong>{num(r.totals.calls)}</Text> },
              { title: "Per day", align: "right", render: (_, r) => (r.totals.calls / dayCount).toFixed(1) },
              { title: "People", align: "right", render: (_, r) => num(r.totals.people) },
              { title: "Connected", align: "right", render: (_, r) => `${num(r.totals.connected)} (${pct(r.totals.connected, r.totals.calls)})` },
              { title: "Deal closed", align: "right", sorter: (a, b) => won(a) - won(b), render: (_, r) => <Text type="success">{num(won(r))}</Text> },
              { title: "Follow up", align: "right", render: (_, r) => num(out(r, "FOLLOW_UP")) },
              { title: "Not interested", align: "right", render: (_, r) => num(out(r, "NOT_INTERESTED")) },
              { title: "Not connected", align: "right", render: (_, r) => num(out(r, "NOT_CONNECTED")) },
              { title: "Bookings", align: "right", sorter: (a, b) => a.totals.bookings - b.totals.bookings, render: (_, r) => `${num(r.totals.bookings)}${r.totals.cancelled ? ` (${r.totals.cancelled} cancelled)` : ""}` },
              { title: "Booked value", align: "right", sorter: (a, b) => a.totals.value - b.totals.value, render: (_, r) => rupees(r.totals.value) },
              { title: "Completed & paid", align: "right", sorter: (a, b) => a.totals.paid - b.totals.paid, render: (_, r) => num(r.totals.paid) },
              { title: "Paid sales", align: "right", sorter: (a, b) => a.totals.paidValue - b.totals.paidValue, render: (_, r) => <Text strong>{rupees(r.totals.paidValue)}</Text> },
            ]}
          />
          <Text type="secondary" style={{ fontSize: 12 }}>
            Bookings are those made in these days and credited to the person: the telecaller picked on the booking in the
            New booking form, else whoever made it. Booked value leaves out cancelled ones; Paid sales are the ones since
            completed and paid for. A customer who books on the app after a call is not counted here. Expand a row for
            that person&apos;s days.
          </Text>
        </>
      )}
    </Space>
  );
}
