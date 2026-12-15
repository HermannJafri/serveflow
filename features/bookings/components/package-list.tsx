"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Input, Select, Space, Table, Tag, Typography, type TableProps } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import apiClient from "@/services/api/client";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MobileResults } from "./mobile-results";
import { listBookingPackages } from "../services/bookings-service";
import type { BookingPackageListItem, CustomerServicePackageStatus } from "../types";

const { Text } = Typography;
const { Option } = Select;

interface City {
  id: number;
  name: string;
}

const STATUS_COLOR: Record<CustomerServicePackageStatus, string> = {
  ACTIVE: "green",
  PENDING_PAYMENT: "orange",
  COMPLETED: "blue",
  EXPIRED: "default",
  CANCELLED: "red",
};

export function PackageStatusTag({ status }: { status: string }) {
  const color = STATUS_COLOR[status as CustomerServicePackageStatus] ?? "orange";
  return <Tag color={color}>{status}</Tag>;
}

function renderStatus(r: BookingPackageListItem) {
  return (
    <Space direction="vertical" size={0}>
      <PackageStatusTag status={r.status} />
      {r.status === "CANCELLED" && r.cancelledAt && (
        <Text type="secondary" style={{ fontSize: 11 }}>
          {dayjs(r.cancelledAt).format("DD MMM YYYY, hh:mm A")}
          {r.cancelledByType ? ` · by ${r.cancelledByType.toLowerCase()}` : ""}
        </Text>
      )}
    </Space>
  );
}

function renderValid(r: BookingPackageListItem) {
  return (
    <Text style={{ fontSize: 12 }}>
      {dayjs(r.startDate).format("DD MMM YYYY")} – {dayjs(r.endDate).format("DD MMM YYYY")}
    </Text>
  );
}

interface Props {
  onSelect: (packageId: number) => void;
}

export function PackageList({ onSelect }: Props) {
  const mobile = useMediaQuery("(max-width: 767px)");
  const [search, setSearch] = useState("");
  const [cityId, setCityId] = useState<number | undefined>();
  const [status, setStatus] = useState<string | undefined>();
  const [page, setPage] = useState(1);

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-active"],
    queryFn: () =>
      apiClient
        .get<{ data: City[] }>("/geography/cities", { params: { active: "true" } })
        .then((r) => r.data.data),
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["booking-packages", { search, cityId, status, page }],
    queryFn: () =>
      listBookingPackages({
        search: search || undefined,
        cityId,
        status,
        page,
        limit: 20,
      }),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const columns: TableProps<BookingPackageListItem>["columns"] = [
    {
      title: "Package",
      key: "packageName",
      render: (_, r) => (
        <div>
          <Text strong>{r.packageName}</Text>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {r.purchaseBooking.bookingNo}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: "Customer",
      key: "customer",
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 500 }}>{r.customer.name}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {r.customer.phone}
          </Text>
        </div>
      ),
    },
    {
      title: "City",
      key: "city",
      render: (_, r) => r.purchaseBooking.city?.name ?? "—",
    },
    {
      title: "Visits",
      key: "visits",
      render: (_, r) => `${r.usedVisits} / ${r.totalVisits} used`,
    },
    {
      title: "Valid",
      key: "valid",
      render: (_, r) => renderValid(r),
    },
    {
      title: "Status",
      key: "status",
      render: (_, r) => renderStatus(r),
    },
  ];

  return (
    <div>
      <div className="booking-filters">
        <Input
          placeholder="Search packages"
          aria-label="Search packages"
          prefix={<SearchOutlined />}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          style={{ width: 280 }}
          allowClear
        />
        <Select
          placeholder="All cities"
          value={cityId}
          onChange={(v) => {
            setCityId(v);
            setPage(1);
          }}
          style={{ width: 180 }}
          allowClear
          showSearch={{ optionFilterProp: "children" }}
        >
          {cities.map((c) => (
            <Option key={c.id} value={c.id}>
              {c.name}
            </Option>
          ))}
        </Select>
        <Select
          placeholder="All statuses"
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          style={{ width: 180 }}
          allowClear
        >
          <Option value="ACTIVE">Active</Option>
          <Option value="PENDING_PAYMENT">Pending Payment</Option>
          <Option value="COMPLETED">Completed</Option>
          <Option value="EXPIRED">Expired</Option>
          <Option value="CANCELLED">Cancelled</Option>
        </Select>
      </div>

      {mobile ? (
        <MobileResults
          label="packages"
          loading={isLoading}
          error={isError}
          total={data?.total}
          page={page}
          onPage={setPage}
        >
          {data?.packages.map((r) => (
            <article className="booking-record" key={r.id} onClick={() => onSelect(r.id)}>
              <header><strong>{r.purchaseBooking.bookingNo}</strong>{renderStatus(r)}</header>
              <h3>{r.packageName}</h3>
              <p>{r.customer.name} · {r.customer.phone}</p>
              <dl>
                <dt>City</dt><dd>{r.purchaseBooking.city?.name ?? "—"}</dd>
                <dt>Visits</dt><dd>{r.usedVisits} / {r.totalVisits} used</dd>
                <dt>Valid</dt><dd>{renderValid(r)}</dd>
              </dl>
              <Button block>View package</Button>
            </article>
          ))}
        </MobileResults>
      ) : (
        <Table
          rowKey="id"
          dataSource={data?.packages ?? []}
          columns={columns}
          loading={isLoading}
          size="small"
          scroll={{ x: "max-content", y: "calc(100vh - 370px)" }}
          pagination={{
            total: data?.total,
            current: page,
            pageSize: 20,
            onChange: setPage,
            showTotal: (t) => `${t} packages`,
            showSizeChanger: false,
          }}
          onRow={(r) => ({
            onClick: () => onSelect(r.id),
            style: { cursor: "pointer" },
          })}
        />
      )}
    </div>
  );
}
