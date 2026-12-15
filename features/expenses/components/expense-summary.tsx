"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Col, DatePicker, Empty, Progress, Row, Select, Space, Statistic, Typography, type TableProps } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { rupees } from "../format";
import { getExpenseBreakdown, type ExpenseBreakdown, type MyExpenseSummary, type Spend } from "../services/expenses-service";

const { Text } = Typography;

const PRESETS: { label: string; value: [Dayjs, Dayjs] }[] = [
  { label: "This month", value: [dayjs().startOf("month"), dayjs()] },
  { label: "Last month", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
  { label: "Last 3 months", value: [dayjs().subtract(2, "month").startOf("month"), dayjs()] },
  { label: "This year", value: [dayjs().startOf("year"), dayjs()] },
];

/** The approved figure, with what is still waiting under it. */
function Amount({ s }: { s: Spend }) {
  return (
    <Space orientation="vertical" size={0} style={{ alignItems: "flex-end" }}>
      <Text strong>{rupees(s.approved)}</Text>
      {s.pending > 0 ? <Text type="warning" style={{ fontSize: 12 }}>+{rupees(s.pending)} pending</Text> : null}
    </Space>
  );
}

/** A row's part of the whole approved spend, as a bar and a percentage. */
function Share({ part, whole }: { part: number; whole: number }) {
  const pct = whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
  return <Progress percent={pct} size="small" format={(p) => `${p}%`} style={{ minWidth: 110, margin: 0 }} />;
}

/**
 * Expenses → Summary: where the money went. Approved spend (and what is
 * still waiting for approval) by city, by category, by city and category
 * together, and by person, for the dates chosen. Rejected and withdrawn
 * claims are not spend. Clicking a city narrows the whole page to it.
 */
export function ExpenseSummary({ summary }: { summary?: MyExpenseSummary }) {
  const [range, setRange] = useState<[Dayjs, Dayjs]>(PRESETS[0]!.value);
  const [cityId, setCityId] = useState<number | undefined>();
  const params = { cityId, from: range[0].format("YYYY-MM-DD"), to: range[1].format("YYYY-MM-DD") };
  const { data, isLoading } = useQuery({
    queryKey: ["expenses", "breakdown", params],
    queryFn: () => getExpenseBreakdown(params),
  });

  const whole = data?.total.approved ?? 0;
  const empty = !isLoading && (data?.total.count ?? 0) === 0;

  const cityColumns: TableProps<ExpenseBreakdown["byCity"][number]>["columns"] = [
    { title: "City", dataIndex: "city", key: "city", render: (v: string) => <Text strong>{v}</Text> },
    { title: "Spent", key: "spent", align: "right", render: (_, r) => <Amount s={r} /> },
    { title: "Claims", dataIndex: "count", key: "count", align: "right", width: 80 },
    { title: "Share", key: "share", width: 150, render: (_, r) => <Share part={r.approved} whole={whole} /> },
  ];
  const categoryColumns: TableProps<ExpenseBreakdown["byCategory"][number]>["columns"] = [
    { title: "Category", dataIndex: "label", key: "label", render: (v: string) => <Text strong>{v}</Text> },
    { title: "Spent", key: "spent", align: "right", render: (_, r) => <Amount s={r} /> },
    { title: "Claims", dataIndex: "count", key: "count", align: "right", width: 80 },
    { title: "Share", key: "share", width: 150, render: (_, r) => <Share part={r.approved} whole={whole} /> },
  ];
  const personColumns: TableProps<ExpenseBreakdown["byPerson"][number]>["columns"] = [
    { title: "Person", dataIndex: "name", key: "name", render: (v: string) => <Text strong>{v}</Text> },
    { title: "City", key: "cities", render: (_, r) => <Text type="secondary">{r.cities.join(", ")}</Text> },
    { title: "Spent", key: "spent", align: "right", render: (_, r) => <Amount s={r} /> },
    { title: "Claims", dataIndex: "count", key: "count", align: "right", width: 80 },
    { title: "Share", key: "share", width: 150, render: (_, r) => <Share part={r.approved} whole={whole} /> },
  ];

  // City × category: a row per city, a column per category that has spend,
  // in the order the form lists them, with a total each way.
  const matrix = useMemo(() => {
    if (!data) return null;
    const order = summary?.categories.map((c) => c.key) ?? [];
    const used = data.byCategory
      .map((c) => c.category)
      .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
    const label = new Map(data.byCategory.map((c) => [c.category, c.label]));
    const cell = new Map(data.byCityCategory.map((c) => [`${c.cityId}|${c.category}`, c]));
    type MatrixRow = { key: string; city: string; cityId: number | null; cells: Record<string, Spend | undefined>; total: Spend };
    const rows: MatrixRow[] = data.byCity.map((c) => ({
      key: String(c.cityId),
      city: c.city,
      cityId: c.cityId,
      cells: Object.fromEntries(used.map((cat) => [cat, cell.get(`${c.cityId}|${cat}`)])),
      total: c,
    }));
    if (rows.length > 1) {
      rows.push({
        key: "total",
        city: "All cities",
        cityId: null,
        cells: Object.fromEntries(data.byCategory.map((c) => [c.category, c])),
        total: data.total,
      });
    }
    const columns: TableProps<MatrixRow>["columns"] = [
      {
        title: "City",
        key: "city",
        fixed: "left",
        render: (_, r) => <Text strong={r.cityId === null}>{r.city}</Text>,
      },
      ...used.map((cat) => ({
        title: label.get(cat) ?? cat,
        key: cat,
        align: "right" as const,
        render: (_: unknown, r: MatrixRow) => (r.cells[cat] ? <Amount s={r.cells[cat]!} /> : <Text type="secondary">—</Text>),
      })),
      { title: "Total", key: "total", align: "right", render: (_, r) => <Amount s={r.total} /> },
    ];
    return { rows, columns };
  }, [data, summary?.categories]);

  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Card styles={{ body: { padding: 16 } }}>
        <Space wrap size={10}>
          <DatePicker.RangePicker
            value={range}
            allowClear={false}
            presets={PRESETS}
            format="D MMM YYYY"
            onChange={(v) => v && v[0] && v[1] && setRange([v[0], v[1]])}
          />
          <Select
            placeholder="All cities"
            allowClear
            style={{ width: 170 }}
            value={cityId}
            onChange={setCityId}
            options={summary?.cities.map((c) => ({ value: c.id, label: c.name }))}
            showSearch={{ optionFilterProp: "label" }}
          />
          <Text type="secondary">Approved spend; pending is shown under it. Rejected and withdrawn claims are not counted.</Text>
        </Space>
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Spent (approved)" prefix="₹" precision={0} value={data?.total.approved ?? 0} loading={isLoading} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Waiting for approval" prefix="₹" precision={0} value={data?.total.pending ?? 0} loading={isLoading} styles={{ content: { color: (data?.total.pending ?? 0) > 0 ? "var(--jf-warning)" : undefined } }} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Claims" value={data?.total.count ?? 0} loading={isLoading} /></Card></Col>
        <Col xs={12} md={6}><Card size="small"><Statistic title="Cities with spend" value={data?.byCity.length ?? 0} loading={isLoading} /></Card></Col>
      </Row>

      {empty ? (
        <Card><Empty description="No approved or pending expenses in these dates." /></Card>
      ) : (
        <>
          <Row gutter={[16, 16]}>
            <Col xs={24} xl={12}>
              <Card title="By city" size="small" extra={cityId ? null : <Text type="secondary" style={{ fontSize: 12 }}>Click a city to see only it</Text>}>
                <DataTable
                  rowKey="cityId"
                  size="small"
                  columns={cityColumns}
                  dataSource={data?.byCity ?? []}
                  loading={isLoading}
                  pagination={false}
                  onRow={(r) => ({ onClick: () => setCityId(r.cityId), style: { cursor: "pointer" } })}
                />
              </Card>
            </Col>
            <Col xs={24} xl={12}>
              <Card title="By category" size="small">
                <DataTable
                  rowKey="category"
                  size="small"
                  columns={categoryColumns}
                  dataSource={data?.byCategory ?? []}
                  loading={isLoading}
                  pagination={false}
                />
              </Card>
            </Col>
          </Row>

          <Card title="City × category" size="small">
            <DataTable
              rowKey="key"
              size="small"
              columns={matrix?.columns ?? []}
              dataSource={matrix?.rows ?? []}
              loading={isLoading}
              pagination={false}
              scroll={{ x: "max-content" }}
            />
          </Card>

          <Card title="By person" size="small">
            <DataTable
              rowKey="userId"
              size="small"
              columns={personColumns}
              dataSource={data?.byPerson ?? []}
              loading={isLoading}
              pagination={data && data.byPerson.length > 20 ? { pageSize: 20, showSizeChanger: false } : false}
            />
          </Card>
        </>
      )}
    </Space>
  );
}
