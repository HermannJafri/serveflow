"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Button, Card, Col, DatePicker, Empty, Row, Segmented, Select, Space, Statistic,
  Switch, Tabs, Tag, Tooltip, Typography, type TableProps,
} from "antd";
import { PlusOutlined, SearchOutlined, TagOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import apiClient from "@/services/api/client";
import { DataTable } from "@/components/shared/data-table";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  listCoupons, listRedemptions, toggleCoupon,
  type CouponRow, type RedemptionRow,
} from "../services/coupons-service";
import { CouponFormDrawer } from "./coupon-form-drawer";
import { useAllowedTabs } from "@/features/access/hooks/use-access";

const { Text } = Typography;
const { RangePicker } = DatePicker;

const PAGE_SIZE = 20;

interface City { id: number; name: string }
interface StateRow { id: number; name: string }
interface ServiceOpt { id: number; name: string }

/** The filters both tabs share: where, what and when. */
interface SharedFilters {
  search: string;
  cityId?: number;
  stateId?: number;
  serviceId?: number;
  range: [Dayjs, Dayjs] | null;
}

const EMPTY_FILTERS: SharedFilters = { search: "", range: null };

function toParams(filters: SharedFilters) {
  return {
    search: filters.search || undefined,
    cityId: filters.cityId,
    stateId: filters.stateId,
    serviceId: filters.serviceId,
    from: filters.range?.[0]?.startOf("day").toISOString(),
    to: filters.range?.[1]?.endOf("day").toISOString(),
  };
}

export function CouponsView() {
  const [tab, setTab] = useState("coupons");
  const offerTabs = useAllowedTabs("/offers", [
    { key: "coupons", label: "Codes", children: <CouponsTab /> },
    { key: "history", label: "Usage history", children: <RedemptionsTab /> },
  ]);
  const shownTab = offerTabs.some((item) => item.key === tab) ? tab : offerTabs[0]?.key;

  return (
    <Card
      title={
        <Space>
          <TagOutlined />
          Offers &amp; Promo Codes
        </Space>
      }
      styles={{ body: { paddingTop: 8 } }}
    >
      {offerTabs.length > 0 ? (
        <Tabs activeKey={shownTab} onChange={setTab} items={offerTabs} />
      ) : (
        <Empty description="No offer tabs allowed" />
      )}
    </Card>
  );
}

// ── Shared lookups ───────────────────────────────────────────────────────────

function useLookups() {
  const cities = useQuery({
    queryKey: ["cities-active"],
    queryFn: () => apiClient.get<{ data: City[] }>("/geography/cities", { params: { active: "true" } }).then((r) => r.data.data),
    staleTime: 5 * 60_000,
  });
  const states = useQuery({
    queryKey: ["states-active"],
    queryFn: () => apiClient.get<{ data: StateRow[] }>("/geography/states", { params: { active: "true" } }).then((r) => r.data.data),
    staleTime: 5 * 60_000,
  });
  const services = useQuery({
    queryKey: ["catalog-services-flat-active"],
    queryFn: () =>
      apiClient
        .get<{ data: { services: ServiceOpt[] } }>("/catalog/services", { params: { limit: 500, active: "true" } })
        .then((r) => r.data.data.services),
    staleTime: 5 * 60_000,
  });
  return { cities: cities.data ?? [], states: states.data ?? [], services: services.data ?? [] };
}

function FilterBar({
  filters,
  onChange,
  placeholder,
}: {
  filters: SharedFilters;
  onChange: (next: SharedFilters) => void;
  placeholder: string;
}) {
  const { cities, states, services } = useLookups();

  return (
    <Space wrap style={{ marginBottom: 12 }}>
      <TypewriterSearchInput
        allowClear
        prefix={<SearchOutlined />}
        style={{ width: 240 }}
        phrases={[placeholder]}
        value={filters.search}
        onChange={(e) => onChange({ ...filters, search: e.target.value })}
      />
      <Select
        allowClear
        placeholder="State"
        style={{ width: 160 }}
        value={filters.stateId}
        onChange={(stateId) => onChange({ ...filters, stateId })}
        options={states.map((s) => ({ value: s.id, label: s.name }))}
      />
      <Select
        allowClear
        showSearch
        optionFilterProp="label"
        placeholder="City"
        style={{ width: 160 }}
        value={filters.cityId}
        onChange={(cityId) => onChange({ ...filters, cityId })}
        options={cities.map((c) => ({ value: c.id, label: c.name }))}
      />
      <Select
        allowClear
        showSearch
        optionFilterProp="label"
        placeholder="Service"
        style={{ width: 200 }}
        value={filters.serviceId}
        onChange={(serviceId) => onChange({ ...filters, serviceId })}
        options={services.map((s) => ({ value: s.id, label: s.name }))}
      />
      <RangePicker
        value={filters.range}
        onChange={(range) => onChange({ ...filters, range: range as [Dayjs, Dayjs] | null })}
      />
      <Button onClick={() => onChange({ ...EMPTY_FILTERS })}>Clear</Button>
    </Space>
  );
}

// ── Codes ────────────────────────────────────────────────────────────────────

function audienceLabel(row: CouponRow): string {
  switch (row.audience) {
    case "FIRST_TIME":
      return "First-time customers";
    case "AFTER_N_BOOKINGS":
      return `After ${row.minCompletedBookings ?? 0} bookings`;
    default:
      return "Everyone";
  }
}

function CouponsTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [filters, setFilters] = useState<SharedFilters>(EMPTY_FILTERS);
  const [editing, setEditing] = useState<CouponRow | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["coupons", page, status, filters],
    queryFn: () =>
      listCoupons({
        page,
        limit: PAGE_SIZE,
        isActive: status === "ALL" ? undefined : status === "ACTIVE",
        ...toParams(filters),
      }),
  });

  const toggle = useMutation({
    mutationFn: toggleCoupon,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["coupons"] });
      message.success("Updated");
    },
    onError: (error) =>
      message.error(getApiErrorMessage(error, "Could not update the code")),
  });

  const columns: TableProps<CouponRow>["columns"] = [
    {
      title: "Code",
      key: "code",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text code strong>{row.code}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{row.name}</Text>
        </Space>
      ),
    },
    {
      title: "Discount",
      key: "discount",
      render: (_, row) =>
        row.discountType === "FLAT" ? (
          <Text>₹{Number(row.discountValue)}</Text>
        ) : (
          <Space direction="vertical" size={0}>
            <Text>{Number(row.discountValue)}%</Text>
            {row.maxDiscountAmount != null && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                up to ₹{Number(row.maxDiscountAmount)}
              </Text>
            )}
          </Space>
        ),
    },
    {
      title: "Conditions",
      key: "conditions",
      render: (_, row) => (
        <Space direction="vertical" size={2}>
          <Tag>{audienceLabel(row)}</Tag>
          {row.minCartAmount != null && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              Min cart ₹{Number(row.minCartAmount)}
            </Text>
          )}
          {row.maxCartAmount != null && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              Max cart ₹{Number(row.maxCartAmount)}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: "Where",
      key: "where",
      render: (_, row) => {
        // Cities named, then whole states with none of their cities named.
        const cityStates = new Set(row.cities.map((c) => c.city.stateId));
        const parts = [
          ...row.cities.map((c) => c.city.name),
          ...row.states.filter((s) => !cityStates.has(s.state.id)).map((s) => s.state.name),
        ];
        const area = parts.length ? parts.join(", ") : "All areas";
        const services =
          row.services.length === 0
            ? "All services"
            : row.services.map((s) => s.service.name).join(", ");
        return (
          <Space direction="vertical" size={0}>
            <Text style={{ fontSize: 13 }}>{area}</Text>
            <Tooltip title={services}>
              <Text type="secondary" style={{ fontSize: 12 }} ellipsis>
                {row.services.length === 0 ? "All services" : `${row.services.length} service(s)`}
              </Text>
            </Tooltip>
          </Space>
        );
      },
    },
    {
      title: "Runs",
      key: "runs",
      render: (_, row) =>
        row.startsAt || row.endsAt ? (
          <Text style={{ fontSize: 12 }}>
            {row.startsAt ? dayjs(row.startsAt).format("DD MMM") : "—"} →{" "}
            {row.endsAt ? dayjs(row.endsAt).format("DD MMM YY") : "—"}
          </Text>
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>Always</Text>
        ),
    },
    {
      title: "Used",
      key: "used",
      align: "right",
      render: (_, row) => (
        <Space direction="vertical" size={0} style={{ textAlign: "right" }}>
          <Text>
            {row.redeemedCount}
            {row.usageLimitTotal != null ? ` / ${row.usageLimitTotal}` : ""}
          </Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.usageLimitPerCustomer} per customer
          </Text>
        </Space>
      ),
    },
    {
      title: "Active",
      key: "active",
      render: (_, row) => (
        <Switch
          size="small"
          checked={row.isActive}
          loading={toggle.isPending && toggle.variables === row.id}
          onChange={() => toggle.mutate(row.id)}
        />
      ),
    },
    {
      title: "",
      key: "edit",
      render: (_, row) => (
        <Button
          size="small"
          onClick={() => {
            setEditing(row);
            setDrawerOpen(true);
          }}
        >
          Edit
        </Button>
      ),
    },
  ];

  return (
    <>
      <Space style={{ marginBottom: 12, width: "100%", justifyContent: "space-between" }}>
        <Segmented
          value={status}
          onChange={(value) => {
            setStatus(value as typeof status);
            setPage(1);
          }}
          options={[
            { label: "All", value: "ALL" },
            { label: "Active", value: "ACTIVE" },
            { label: "Inactive", value: "INACTIVE" },
          ]}
        />
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditing(null);
            setDrawerOpen(true);
          }}
        >
          New code
        </Button>
      </Space>

      <FilterBar
        filters={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        placeholder="Search code or name"
      />

      <DataTable<CouponRow>
        rowKey="id"
        size="small"
        loading={isLoading}
        dataSource={data?.coupons ?? []}
        columns={columns}
        locale={{ emptyText: <Empty description="No codes yet" /> }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: data?.pagination.total ?? 0,
          onChange: setPage,
          showSizeChanger: false,
          showTotal: (total) => `${total} codes`,
        }}
      />

      <CouponFormDrawer
        open={drawerOpen}
        coupon={editing}
        onClose={() => setDrawerOpen(false)}
        onSaved={() => {
          setDrawerOpen(false);
          queryClient.invalidateQueries({ queryKey: ["coupons"] });
        }}
      />
    </>
  );
}

// ── Usage history ────────────────────────────────────────────────────────────

function RedemptionsTab() {
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<SharedFilters>(EMPTY_FILTERS);

  const { data, isLoading } = useQuery({
    queryKey: ["coupon-redemptions", page, filters],
    queryFn: () => listRedemptions({ page, limit: PAGE_SIZE, ...toParams(filters) }),
  });

  const columns: TableProps<RedemptionRow>["columns"] = [
    {
      title: "Code",
      key: "code",
      render: (_, row) => <Text code>{row.coupon.code}</Text>,
    },
    {
      title: "Customer",
      key: "customer",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text>{row.customer.name ?? row.customer.phone}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{row.customer.phone}</Text>
        </Space>
      ),
    },
    {
      title: "Booking",
      key: "booking",
      render: (_, row) =>
        row.booking ? (
          <Space direction="vertical" size={0}>
            <Text code>{row.booking.bookingNo}</Text>
            <Tag
              color={row.booking.status === "COMPLETED" ? "green" : undefined}
              style={{ marginInlineEnd: 0 }}
            >
              {row.booking.status}
            </Tag>
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Area",
      key: "area",
      render: (_, row) =>
        row.booking?.city ? (
          <Space direction="vertical" size={0}>
            <Text style={{ fontSize: 13 }}>{row.booking.city.name}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {row.booking.city.state?.name ?? "—"}
            </Text>
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Discount",
      key: "discount",
      align: "right",
      render: (_, row) => <Text strong>₹{Number(row.discountAmount)}</Text>,
    },
    {
      title: "When",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (value: string) => dayjs(value).format("DD MMM YYYY, HH:mm"),
    },
  ];

  return (
    <>
      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic title="Redemptions" value={data?.pagination.total ?? 0} />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic
              title="Discount given"
              value={data?.totalDiscount ?? 0}
              prefix="₹"
            />
          </Card>
        </Col>
      </Row>

      <FilterBar
        filters={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        placeholder="Search code, customer or booking"
      />

      <DataTable<RedemptionRow>
        rowKey="id"
        size="small"
        loading={isLoading}
        dataSource={data?.redemptions ?? []}
        columns={columns}
        locale={{ emptyText: <Empty description="No redemptions yet" /> }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: data?.pagination.total ?? 0,
          onChange: setPage,
          showSizeChanger: false,
          showTotal: (total) => `${total} redemptions`,
        }}
      />
    </>
  );
}
