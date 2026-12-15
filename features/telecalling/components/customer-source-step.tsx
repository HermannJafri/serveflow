"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Segmented, Select, Skeleton, Table, Tag, Typography } from "antd";
import { TeamOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { listCities, previewCustomers } from "../services/telecalling-service";
import type { BookingFilter, CustomerFilters, CustomerPreview, RegisteredFrom } from "../types";
import { REGISTERED_LABEL, bookingsText } from "./outcome-meta";

const { Text } = Typography;

const BOOKING_OPTIONS: { value: BookingFilter; label: string }[] = [
  { value: "ANY", label: "Anyone" },
  { value: "NONE", label: "Never booked" },
  { value: "ONE", label: "Booked once" },
  { value: "REPEAT", label: "Booked 2+ times" },
];

const INACTIVE_OPTIONS = [
  { value: 0, label: "Any time" },
  { value: 30, label: "No booking in 30 days" },
  { value: 60, label: "No booking in 60 days" },
  { value: 90, label: "No booking in 90 days" },
  { value: 180, label: "No booking in 6 months" },
  { value: 365, label: "No booking in a year" },
];

export const DEFAULT_CUSTOMER_FILTERS: CustomerFilters = { cityIds: [], registeredFrom: [], bookings: "ANY", inactiveDays: null };

/**
 * The customers a campaign calls, picked by where they are, how they signed up
 * and how often they have booked — with the count and the first few shown as
 * the filters change, so the office sees who it is about to ring.
 */
export function CustomerSourceStep({ stateId, filters, onChange, onPreview }: {
  stateId: number | null;
  filters: CustomerFilters;
  onChange: (filters: CustomerFilters) => void;
  onPreview: (preview: CustomerPreview | null) => void;
}) {
  const cities = useQuery({ queryKey: ["telecalling", "cities", stateId], queryFn: () => listCities(stateId) });

  // Ask once the filters have stopped changing for a moment.
  const [settled, setSettled] = useState(filters);
  useEffect(() => {
    const t = setTimeout(() => setSettled(filters), 350);
    return () => clearTimeout(t);
  }, [filters]);

  const preview = useQuery({
    queryKey: ["telecalling", "customer-preview", stateId, settled],
    queryFn: () => previewCustomers({ ...settled, stateId }),
  });
  useEffect(() => { onPreview(preview.data ?? null); }, [preview.data, onPreview]);

  const set = (patch: Partial<CustomerFilters>) => onChange({ ...filters, ...patch });

  return (
    <div className="tc-step">
      <div className="tc-grid-2">
        <div>
          <div className="tc-label">Cities</div>
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder={stateId ? "Every city in the state" : "Every city"}
            loading={cities.isLoading}
            value={filters.cityIds}
            onChange={(cityIds) => set({ cityIds })}
            options={(cities.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            style={{ width: "100%" }}
          />
        </div>
        <div>
          <div className="tc-label">Registered from</div>
          <Select
            mode="multiple"
            allowClear
            placeholder="Anywhere"
            value={filters.registeredFrom}
            onChange={(registeredFrom: RegisteredFrom[]) => set({ registeredFrom })}
            options={(Object.keys(REGISTERED_LABEL) as RegisteredFrom[]).map((k) => ({ value: k, label: REGISTERED_LABEL[k] }))}
            style={{ width: "100%" }}
          />
        </div>
      </div>

      <div className="tc-label">Bookings so far</div>
      <Segmented
        block
        value={filters.bookings}
        onChange={(v) => set({ bookings: v as BookingFilter })}
        options={BOOKING_OPTIONS}
      />

      <div className="tc-label">Last booking</div>
      <Select
        value={filters.inactiveDays ?? 0}
        onChange={(v: number) => set({ inactiveDays: v || null })}
        options={INACTIVE_OPTIONS}
        style={{ width: 260 }}
      />

      <div className="tc-customer-count">
        <TeamOutlined />
        {preview.isLoading || preview.isFetching ? (
          <Text type="secondary">Counting customers…</Text>
        ) : (
          <Text>
            <b>{(preview.data?.total ?? 0).toLocaleString("en-IN")}</b> customers to call
          </Text>
        )}
      </div>
      {preview.data?.capped && (
        <Alert
          type="warning"
          showIcon
          message={`Only the newest ${preview.data.max.toLocaleString("en-IN")} go into one campaign. Narrow the cities or filters to call the rest in another.`}
        />
      )}
      {preview.isLoading ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : (
        <Table
          size="small"
          rowKey="customerId"
          dataSource={preview.data?.rows ?? []}
          pagination={false}
          scroll={{ y: 240 }}
          locale={{ emptyText: "No customer matches these filters" }}
          columns={[
            { title: "Name", dataIndex: "name", render: (v: string, r) => <div><div>{v}</div><Text type="secondary" style={{ fontSize: 12 }}>{r.phone}</Text></div> },
            { title: "City", dataIndex: "city", width: 100, render: (v: string | null) => v ?? "—" },
            { title: "Bookings", dataIndex: "bookings", width: 110, render: (n: number) => <Tag bordered={false} color={n === 0 ? "default" : n === 1 ? "blue" : "green"}>{bookingsText(n)}</Tag> },
            { title: "Last booking", dataIndex: "lastBookingAt", width: 120, render: (v: string | null) => (v ? dayjs(v).format("D MMM YYYY") : "—") },
            {
              title: "Registered",
              dataIndex: "registeredFrom",
              width: 150,
              render: (v: RegisteredFrom, r) => (
                <span>{REGISTERED_LABEL[v]}<Text type="secondary" style={{ fontSize: 12 }}> · {dayjs(r.registeredAt).format("D MMM YYYY")}</Text></span>
              ),
            },
          ]}
        />
      )}
      {(preview.data?.total ?? 0) > 25 && (
        <Text type="secondary" style={{ fontSize: 12 }}>The first 25 are shown. Customers marked DND in any campaign are left out.</Text>
      )}
    </div>
  );
}
