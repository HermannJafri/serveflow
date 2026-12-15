"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Col, Row, Select } from "antd";
import { getUsersReport } from "../services/reports-service";
import { SERIES_COLORS, TrendLineChart } from "./report-charts";
import { KpiTiles, formatCount } from "./report-kpis";
import { ReportShell, defaultRange, type DateRangeValue } from "./report-shell";

const { Option } = Select;

export function UsersReportView() {
  const [range, setRange] = useState<DateRangeValue>(() => [defaultRange()[0].subtract(2, "year"), defaultRange()[1]]);
  const [userType, setUserType] = useState<string | undefined>();
  const [status, setStatus] = useState<string | undefined>();

  const dateFrom = range[0].format("YYYY-MM-DD");
  const dateTo = range[1].format("YYYY-MM-DD");

  const { data, isFetching } = useQuery({
    queryKey: ["reports-users", dateFrom, dateTo, userType, status],
    queryFn: () => getUsersReport({ dateFrom, dateTo, userType, status }),
  });

  const clear = () => {
    setUserType(undefined);
    setStatus(undefined);
    setRange([defaultRange()[0].subtract(2, "year"), defaultRange()[1]]);
  };

  return (
    <ReportShell
      title="Users Report"
      kind="users"
      exportParams={{ userType, status }}
      range={range}
      onRangeChange={setRange}
      onClear={clear}
      loading={isFetching}
      granularityNote={data ? `grouped by ${data.granularity}` : undefined}
      filters={
        <>
          <Select allowClear placeholder="Customers & Heroes" style={{ width: 190 }} value={userType} onChange={setUserType}>
            <Option value="CUSTOMER">Customers</Option>
            <Option value="HERO">Heroes</Option>
          </Select>
          <Select allowClear placeholder="All statuses" style={{ width: 160 }} value={status} onChange={setStatus}>
            <Option value="ACTIVE">Active</Option>
            <Option value="INACTIVE">Inactive</Option>
            <Option value="BLOCKED">Blocked</Option>
          </Select>
        </>
      }
    >
      <Card size="small" style={{ marginBottom: 16 }}>
        {data && (
          <KpiTiles
            items={[
              { label: "Total", value: formatCount(data.summary.total), color: "navy" },
              { label: "Active", value: formatCount(data.summary.active), color: "green" },
              { label: "Inactive", value: formatCount(data.summary.inactive), color: "orange" },
              { label: "Blocked", value: formatCount(data.summary.blocked), color: "red" },
            ]}
          />
        )}
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24}>
          <Card title="Signups Over Time" size="small">
            <TrendLineChart data={data?.series ?? []} lines={[{ dataKey: "count", name: "Signups", color: SERIES_COLORS.count }]} height={340} />
          </Card>
        </Col>
      </Row>
    </ReportShell>
  );
}
