"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Card, Col, Progress, Row, Select, Table, Typography } from "antd";
import apiClient from "@/services/api/client";
import { getSalesByCategory, getSalesReport, type SalesByCategoryRow } from "../services/reports-service";
import { SERIES_COLORS, TrendLineChart } from "./report-charts";
import { KpiTiles, formatCount, formatRupees } from "./report-kpis";
import { ReportShell, defaultRange, type DateRangeValue } from "./report-shell";

const { Text } = Typography;
const money = formatRupees;

const { Option } = Select;

interface City { id: number; name: string }

/** InvoiceStatus enum values — only live invoices carry one. */
const INVOICE_STATUSES = ["CREATED", "PARTIALLY_PAID", "PAID", "CANCELLED"];

export function SalesReportView() {
  const [range, setRange] = useState<DateRangeValue>(defaultRange);
  const [cityId, setCityId] = useState<number | undefined>();
  const [status, setStatus] = useState<string | undefined>();

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-active"],
    queryFn: () => apiClient.get<{ data: City[] }>("/geography/cities", { params: { active: "true" } }).then((r) => r.data.data),
  });

  const dateFrom = range[0].format("YYYY-MM-DD");
  const dateTo = range[1].format("YYYY-MM-DD");

  const { data, isFetching } = useQuery({
    queryKey: ["reports-sales", dateFrom, dateTo, cityId, status],
    queryFn: () => getSalesReport({ dateFrom, dateTo, cityId, status }),
  });

  const { data: byCategory = [], isFetching: loadingCategories } = useQuery({
    queryKey: ["reports-sales-by-category", dateFrom, dateTo, cityId, status],
    queryFn: () => getSalesByCategory({ dateFrom, dateTo, cityId, status }),
  });

  // The share bars read against the biggest service rather than the total, so
  // the leader fills the bar and the rest are judged against it. Against the
  // total, a spread of twenty services would be twenty near-empty bars.
  const topBilled = byCategory.length > 0 ? Math.max(...byCategory.map((r) => r.billed)) : 0;

  const clear = () => {
    setCityId(undefined);
    setStatus(undefined);
    setRange(defaultRange());
  };

  return (
    <ReportShell
      title="Sales Report"
      kind="sales"
      exportParams={{ cityId, status }}
      range={range}
      onRangeChange={setRange}
      onClear={clear}
      loading={isFetching}
      granularityNote={data ? `grouped by ${data.granularity}` : undefined}
      filters={
        <>
          <Select allowClear showSearch optionFilterProp="children" placeholder="All cities" style={{ width: 170 }} value={cityId} onChange={setCityId}>
            {cities.map((c) => <Option key={c.id} value={c.id}>{c.name}</Option>)}
          </Select>
          <Select allowClear placeholder="All statuses" style={{ width: 180 }} value={status} onChange={setStatus}>
            {INVOICE_STATUSES.map((s) => <Option key={s} value={s}>{s}</Option>)}
          </Select>
        </>
      }
    >
      {status && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Historical invoices are excluded while a status filter is applied — imported invoices carry no status of their own."
        />
      )}

      <Card size="small" style={{ marginBottom: 16 }}>
        {data && (
          <KpiTiles
            items={[
              { label: "Invoices", value: formatCount(data.summary.totalInvoices), color: "navy" },
              { label: "Total Billed", value: formatRupees(data.summary.totalBilled), color: "info" },
              { label: "Total Paid", value: formatRupees(data.summary.totalPaid), color: "green" },
              { label: "Total Due", value: formatRupees(data.summary.totalDue), color: "red" },
              { label: "Average Invoice", value: formatRupees(data.summary.averageInvoice), color: "orange" },
            ]}
          />
        )}
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={12}>
          <Card title="Invoice Count" size="small">
            <TrendLineChart data={data?.series ?? []} lines={[{ dataKey: "count", name: "Invoices", color: SERIES_COLORS.count }]} />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Billed vs Paid" size="small">
            <TrendLineChart
              data={data?.series ?? []}
              lines={[
                { dataKey: "amount", name: "Invoice Total", color: SERIES_COLORS.amount, currency: true },
                { dataKey: "paid", name: "Paid Value", color: SERIES_COLORS.paid, currency: true },
              ]}
            />
          </Card>
        </Col>
      </Row>

      <Card title="Sales by category" size="small" style={{ marginTop: 16 }}>
        <Table<SalesByCategoryRow>
          rowKey="category"
          size="small"
          loading={loadingCategories}
          dataSource={byCategory}
          pagination={false}
          scroll={{ y: 420 }}
          summary={(rows) => {
            const billed = rows.reduce((sum, r) => sum + r.billed, 0);
            const paid = rows.reduce((sum, r) => sum + r.paid, 0);
            return (
              <Table.Summary fixed>
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0}><Text strong>Total</Text></Table.Summary.Cell>
                  <Table.Summary.Cell index={1} align="right"><Text strong>{money(billed)}</Text></Table.Summary.Cell>
                  <Table.Summary.Cell index={2} align="right"><Text strong>{money(paid)}</Text></Table.Summary.Cell>
                  <Table.Summary.Cell index={3} align="right">
                    <Text strong type={billed - paid > 0 ? "danger" : undefined}>{money(billed - paid)}</Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={4} />
                  <Table.Summary.Cell index={5} />
                </Table.Summary.Row>
              </Table.Summary>
            );
          }}
          columns={[
            {
              title: "Category",
              dataIndex: "category",
              render: (name: string, row: SalesByCategoryRow) => (
                <div>
                  <div>{name}</div>
                  {/* Only on the one row that really has nothing behind it.
                      A category whose work came from imported jobs still has
                      its lines; it simply has no catalogue entry, and saying
                      otherwise under every row was plainly wrong. */}
                  {row.unitemised ? (
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      Packages and jobs with no service lines on them
                    </Text>
                  ) : null}
                </div>
              ),
            },
            {
              title: "Billed",
              dataIndex: "billed",
              width: 130,
              align: "right" as const,
              sorter: (a, b) => a.billed - b.billed,
              defaultSortOrder: "descend" as const,
              render: (value: number) => money(value),
            },
            {
              title: "Collected",
              dataIndex: "paid",
              width: 130,
              align: "right" as const,
              render: (value: number) => money(value),
            },
            {
              title: "Due",
              width: 120,
              align: "right" as const,
              render: (_: unknown, row: SalesByCategoryRow) => {
                const due = row.billed - row.paid;
                return due > 0 ? <Text type="danger">{money(due)}</Text> : <Text type="secondary">—</Text>;
              },
            },
            {
              title: "Bookings",
              dataIndex: "bookings",
              width: 100,
              align: "right" as const,
            },
            {
              title: "Share",
              width: 160,
              render: (_: unknown, row: SalesByCategoryRow) => (
                <Progress
                  percent={topBilled > 0 ? Math.round((row.billed / topBilled) * 100) : 0}
                  showInfo={false}
                  size="small"
                />
              ),
            },
          ]}
        />
        <Text type="secondary" style={{ fontSize: 12 }}>
          Each booking&apos;s bill is spread across its service lines in proportion to what each
          cost, so these add up to the figures above rather than to the pre-tax subtotal. Imported
          work with no catalogue entry is grouped under the name written on its lines.
        </Text>
      </Card>
    </ReportShell>
  );
}
