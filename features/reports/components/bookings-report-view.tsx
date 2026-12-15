"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Col, Divider, Row, Select } from "antd";
import apiClient from "@/services/api/client";
import { listActiveCategories } from "@/features/catalog/services/catalog-service";
import { SALES_REPORT_STATUS_OPTIONS } from "@/features/bookings/services/bookings-service";
import { getBookingsReport } from "../services/reports-service";
import { SERIES_COLORS, TrendLineChart } from "./report-charts";
import { KpiTiles, formatCount, formatRupees } from "./report-kpis";
import { ReportShell, defaultRange, type DateRangeValue } from "./report-shell";

const { Option } = Select;

interface City { id: number; name: string }

/**
 * Payment methods the booking flow recognises. Every legacy-imported booking
 * has paymentMethod NULL (the import never set it), so this filter only
 * narrows bookings created in this system.
 */
const PAYMENT_METHODS = ["CASH", "ONLINE", "UPI", "CARD", "NET_BANKING", "WALLET"];

export function BookingsReportView() {
  const [range, setRange] = useState<DateRangeValue>(defaultRange);
  const [cityId, setCityId] = useState<number | undefined>();
  const [serviceCategoryId, setServiceCategoryId] = useState<number | undefined>();
  const [status, setStatus] = useState<string | undefined>();
  const [paymentMethod, setPaymentMethod] = useState<string | undefined>();

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-active"],
    queryFn: () => apiClient.get<{ data: City[] }>("/geography/cities", { params: { active: "true" } }).then((r) => r.data.data),
  });
  const { data: categories = [] } = useQuery({ queryKey: ["catalog-categories", "active"], queryFn: listActiveCategories });

  const dateFrom = range[0].format("YYYY-MM-DD");
  const dateTo = range[1].format("YYYY-MM-DD");

  const { data, isFetching } = useQuery({
    queryKey: ["reports-bookings", dateFrom, dateTo, cityId, serviceCategoryId, status, paymentMethod],
    queryFn: () => getBookingsReport({ dateFrom, dateTo, cityId, serviceCategoryId, status, paymentMethod }),
  });

  const clear = () => {
    setCityId(undefined);
    setServiceCategoryId(undefined);
    setStatus(undefined);
    setPaymentMethod(undefined);
    setRange(defaultRange());
  };

  return (
    <ReportShell
      title="Bookings Report"
      kind="bookings"
      exportParams={{ cityId, serviceCategoryId, status, paymentMethod }}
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
          <Select allowClear showSearch optionFilterProp="children" placeholder="All categories" style={{ width: 190 }} value={serviceCategoryId} onChange={setServiceCategoryId}>
            {categories.map((c) => <Option key={c.id} value={c.id}>{c.name}</Option>)}
          </Select>
          <Select allowClear placeholder="All statuses" style={{ width: 200 }} value={status} onChange={setStatus}>
            {SALES_REPORT_STATUS_OPTIONS.map((s) => <Option key={s.code} value={s.code}>{s.label}</Option>)}
          </Select>
          <Select allowClear placeholder="All payments" style={{ width: 160 }} value={paymentMethod} onChange={setPaymentMethod}>
            {PAYMENT_METHODS.map((m) => <Option key={m} value={m}>{m}</Option>)}
          </Select>
        </>
      }
    >
      <Card size="small" style={{ marginBottom: 16 }}>
        {data && (
          <KpiTiles
            items={[
              { label: "Total Bookings", value: formatCount(data.summary.totalBookings), color: "navy" },
              { label: "Booked Value", value: formatRupees(data.summary.bookedValue), color: "green" },
              { label: "Average Booking", value: formatRupees(data.summary.averageBooking), color: "info" },
            ]}
          />
        )}
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} xl={12}>
          <Card title="New Bookings" size="small">
            <TrendLineChart data={data?.series ?? []} lines={[{ dataKey: "count", name: "Bookings", color: SERIES_COLORS.count }]} />
          </Card>
        </Col>
        <Col xs={24} xl={12}>
          <Card title="Booking Value" size="small">
            <TrendLineChart data={data?.series ?? []} lines={[{ dataKey: "amount", name: "Value", color: SERIES_COLORS.amount, currency: true }]} />
          </Card>
        </Col>
      </Row>
      <Divider />
    </ReportShell>
  );
}
