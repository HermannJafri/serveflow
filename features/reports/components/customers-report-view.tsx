"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Col, Empty, Row, Table, Typography } from "antd";
import { getCustomersReport } from "../services/reports-service";
import { SERIES_COLORS, TrendLineChart } from "./report-charts";
import { KpiTiles, formatCount } from "./report-kpis";
import { ReportShell, defaultRange, type DateRangeValue } from "./report-shell";

const { Text } = Typography;

const money = (value: number) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

/** A two-column count table, used for the three breakdowns. */
function BreakdownTable({
  rows, label, empty,
}: { rows: { label: string; count: number }[]; label: string; empty: string }) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <Table
      rowKey="label"
      size="small"
      pagination={false}
      dataSource={rows}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={empty} /> }}
      columns={[
        { title: label, dataIndex: "label" },
        { title: "Count", dataIndex: "count", align: "right", width: 90, render: formatCount },
        {
          // The share is why anyone reads a breakdown; making them work it out
          // from two columns is the reading the table was supposed to save.
          title: "Share",
          key: "share",
          align: "right",
          width: 90,
          render: (_: unknown, row: { count: number }) =>
            total > 0 ? `${Math.round((row.count / total) * 100)}%` : "—",
        },
      ]}
    />
  );
}

/**
 * Who the customers are, where they came from, and which of them came back.
 *
 * The Users report counts signups. This one asks what happened next, which is
 * the question the office was actually putting.
 */
export function CustomersReportView() {
  const [range, setRange] = useState<DateRangeValue>(defaultRange);

  const dateFrom = range[0].format("YYYY-MM-DD");
  const dateTo = range[1].format("YYYY-MM-DD");

  const { data, isFetching } = useQuery({
    queryKey: ["reports-customers", dateFrom, dateTo],
    queryFn: () => getCustomersReport({ dateFrom, dateTo }),
  });

  return (
    <ReportShell
      title="Customers Report"
      range={range}
      onRangeChange={setRange}
      onClear={() => setRange(defaultRange())}
      loading={isFetching}
      granularityNote={data ? `grouped by ${data.granularity}` : undefined}
    >
      <Card size="small" style={{ marginBottom: 16 }}>
        {data && (
          <KpiTiles
            items={[
              { label: "New customers", value: formatCount(data.summary.newCustomers), color: "navy" },
              { label: "Booked in range", value: formatCount(data.summary.bookingCustomers), color: "green" },
              { label: "Returning", value: formatCount(data.summary.repeatCustomers), color: "orange" },
              { label: "Signed up, never booked", value: formatCount(data.summary.neverBooked), color: "red" },
            ]}
          />
        )}
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24}>
          <Card title="New Customers Over Time" size="small">
            <TrendLineChart
              data={data?.signups ?? []}
              lines={[{ dataKey: "count", name: "Signups", color: SERIES_COLORS.count }]}
              height={320}
            />
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="Where They Are" size="small">
            <BreakdownTable
              rows={data?.signupsByCity ?? []}
              label="City"
              empty="No signups with an address in this range"
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              From the city on their address. A signup who never added one is not counted here.
            </Text>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="How They Arrived" size="small">
            <BreakdownTable
              rows={data?.signupsBySource ?? []}
              label="Source"
              empty="No signups in this range"
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              A customer record holds no channel of its own, so this is whether a referral brought them.
            </Text>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="Bookings by Platform" size="small">
            <Table
              rowKey="label"
              size="small"
              pagination={false}
              dataSource={data?.bookingsByPlatform ?? []}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No bookings in this range" /> }}
              columns={[
                { title: "Platform", dataIndex: "label" },
                { title: "Bookings", dataIndex: "count", align: "right", width: 100, render: formatCount },
                { title: "Value", dataIndex: "amount", align: "right", width: 120, render: money },
              ]}
            />
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card title="New vs Returning" size="small">
            <Table
              rowKey="bucket"
              size="small"
              pagination={false}
              dataSource={data?.newVsRepeat ?? []}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nobody booked in this range" /> }}
              columns={[
                { title: data?.granularity === "month" ? "Month" : "Day", dataIndex: "bucket" },
                { title: "First time", dataIndex: "newCount", align: "right", width: 110, render: formatCount },
                { title: "Returning", dataIndex: "repeatCount", align: "right", width: 110, render: formatCount },
              ]}
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              Returning means they had booked before this range began, not merely earlier within it.
            </Text>
          </Card>
        </Col>

        <Col xs={24}>
          <Card title="Busiest Customers" size="small">
            <Table
              rowKey="id"
              size="small"
              pagination={false}
              dataSource={data?.topCustomers ?? []}
              locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No bookings in this range" /> }}
              columns={[
                { title: "Customer", dataIndex: "name" },
                { title: "Bookings", dataIndex: "bookings", align: "right", width: 110, render: formatCount },
                { title: "Value", dataIndex: "amount", align: "right", width: 130, render: money },
              ]}
            />
          </Card>
        </Col>
      </Row>
    </ReportShell>
  );
}
