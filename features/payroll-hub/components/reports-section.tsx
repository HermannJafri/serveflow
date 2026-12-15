"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, DatePicker, Empty, Segmented, Select, Skeleton, Space, Table, Typography } from "antd";
import { DownloadOutlined, FileExcelOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { downloadBankFile, downloadRegister, getCostBreakdown, listPayRuns, type PayGroup } from "../services/payroll-hub-service";
import { usePayrollCity } from "./payroll-city";
import { RunStatusTag, SOURCE_META, SectionTitle, money, monthLabel } from "./shared";

const { Text } = Typography;

type Dim = "byHub" | "byCity" | "byRole";

/** Where the money goes: one run broken down, and the year month by month. */
export function ReportsSection() {
  const [year, setYear] = useState<Dayjs>(() => dayjs());
  const [runId, setRunId] = useState<number | null>(null);
  const [dim, setDim] = useState<Dim>("byHub");
  const cityId = usePayrollCity();
  const { data: runs = [], isLoading } = useQuery({ queryKey: ["pay-runs", year.year(), cityId], queryFn: () => listPayRuns(year.year(), cityId) });
  const selectedId = runId ?? runs[0]?.id ?? null;
  const { data: breakdown, isLoading: loadingBreakdown } = useQuery({
    queryKey: ["pay-run-breakdown", selectedId, cityId],
    queryFn: () => getCostBreakdown(selectedId!, cityId),
    enabled: selectedId != null,
  });

  const yearRows = useMemo(() => {
    const byMonth = new Map<number, { month: number; staff: number; heroes: number; staffStatus?: string; heroStatus?: string }>();
    for (const r of runs) {
      const row = byMonth.get(r.month) ?? { month: r.month, staff: 0, heroes: 0 };
      if (r.group === "EMPLOYEE") { row.staff = r.netTotal; row.staffStatus = r.status; } else { row.heroes = r.netTotal; row.heroStatus = r.status; }
      byMonth.set(r.month, row);
    }
    return [...byMonth.values()].sort((a, b) => b.month - a.month);
  }, [runs]);

  const chart = (breakdown?.[dim] ?? []).slice(0, 12).map((r) => ({ name: r.key, Net: r.net }));
  const run = breakdown?.run;

  return (
    <div>
      <SectionTitle title="Reports" subtitle="Cost by hub, city and role, what makes up pay, and the year at a glance" />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        <DatePicker picker="year" value={year} allowClear={false} onChange={(v) => { if (v) { setYear(v); setRunId(null); } }} />
        <Select
          style={{ minWidth: 260 }}
          placeholder="Choose a pay run"
          value={selectedId ?? undefined}
          onChange={setRunId}
          options={runs.map((r) => ({ value: r.id, label: `${monthLabel(r.year, r.month, "MMM YYYY")} · ${r.group === "EMPLOYEE" ? "Staff" : "Heroes"} · ${money(r.netTotal)}` }))}
        />
        {selectedId ? (
          <Space>
            <Button icon={<FileExcelOutlined />} onClick={() => void downloadRegister(selectedId, cityId)}>Register (Excel)</Button>
            {run && (run.status === "LOCKED" || run.status === "PAID") ? (
              <Button icon={<DownloadOutlined />} onClick={() => void downloadBankFile(selectedId, cityId)}>Bank / UPI file</Button>
            ) : null}
          </Space>
        ) : null}
      </div>

      {isLoading ? <Skeleton active /> : runs.length === 0 ? (
        <Empty description={`No pay runs in ${year.year()} yet`} />
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16, marginBottom: 16 }}>
            <Card
              size="small"
              title={run ? <span>{monthLabel(run.year, run.month)} · {run.group === "EMPLOYEE" ? "Staff" : "Heroes"} <RunStatusTag status={run.status} /></span> : "Breakdown"}
              extra={<Segmented size="small" value={dim} onChange={(v) => setDim(v as Dim)} options={[{ label: "Hub", value: "byHub" }, { label: "City", value: "byCity" }, { label: "Role", value: "byRole" }]} />}
            >
              {loadingBreakdown ? <Skeleton active /> : chart.length ? (
                <div style={{ width: "100%", height: 260 }}>
                  <ResponsiveContainer>
                    <BarChart data={chart} layout="vertical" margin={{ left: 16, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="rgba(148,163,184,0.25)" />
                      <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`} />
                      <YAxis type="category" dataKey="name" width={120} tickLine={false} axisLine={false} />
                      <ChartTooltip formatter={(v) => money(Number(v))} />
                      <Bar dataKey="Net" fill="#7c3aed" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />}
              <Table
                size="small"
                rowKey="key"
                pagination={false}
                dataSource={breakdown?.[dim] ?? []}
                columns={[
                  { title: dim === "byHub" ? "Hub" : dim === "byCity" ? "City" : "Role", dataIndex: "key" },
                  { title: "People", dataIndex: "people", align: "right" },
                  { title: "Gross", dataIndex: "gross", align: "right", render: (v: number) => money(v) },
                  { title: "Net", dataIndex: "net", align: "right", render: (v: number) => <Text strong>{money(v)}</Text> },
                ]}
              />
            </Card>

            <Card size="small" title="What pay is made of">
              {loadingBreakdown ? <Skeleton active /> : (
                <Table
                  size="small"
                  rowKey="source"
                  pagination={false}
                  dataSource={breakdown?.bySource ?? []}
                  columns={[
                    { title: "Source", dataIndex: "source", render: (s: keyof typeof SOURCE_META) => SOURCE_META[s]?.label ?? s },
                    { title: "Added", dataIndex: "earnings", align: "right", render: (v: number) => (v ? money(v) : "—") },
                    { title: "Taken off", dataIndex: "deductions", align: "right", render: (v: number) => (v ? <Text type="danger">−{money(v)}</Text> : "—") },
                  ]}
                />
              )}
              <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
                Salary and commission, loss of pay from attendance, profile components, structures, hero wallet incentives and penalties,
                adjustments and statutory deductions.
              </Text>
            </Card>
          </div>

          <Card size="small" title={`${year.year()} month by month`}>
            <Table
              size="small"
              rowKey="month"
              pagination={false}
              dataSource={yearRows}
              columns={[
                { title: "Month", dataIndex: "month", render: (m: number) => dayjs().year(year.year()).month(m - 1).format("MMMM") },
                { title: "Staff (net)", render: (_, r) => (r.staffStatus ? <span>{money(r.staff)} <RunStatusTag status={r.staffStatus as never} /></span> : "—") },
                { title: "Heroes (net)", render: (_, r) => (r.heroStatus ? <span>{money(r.heroes)} <RunStatusTag status={r.heroStatus as never} /></span> : "—") },
                { title: "Total", align: "right", render: (_, r) => <Text strong>{money(r.staff + r.heroes)}</Text> },
              ]}
              summary={(rows) => (
                <Table.Summary.Row style={{ fontWeight: 650 }}>
                  <Table.Summary.Cell index={0}>Year to date</Table.Summary.Cell>
                  <Table.Summary.Cell index={1}>{money(rows.reduce((s, r) => s + r.staff, 0))}</Table.Summary.Cell>
                  <Table.Summary.Cell index={2}>{money(rows.reduce((s, r) => s + r.heroes, 0))}</Table.Summary.Cell>
                  <Table.Summary.Cell index={3} align="right">{money(rows.reduce((s, r) => s + r.staff + r.heroes, 0))}</Table.Summary.Cell>
                </Table.Summary.Row>
              )}
            />
          </Card>
        </>
      )}
    </div>
  );
}

export type { PayGroup };
