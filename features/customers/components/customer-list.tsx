"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Badge, Button, DatePicker, Popconfirm, Select, Space, Tag, Tooltip, Typography, type TableProps,
} from "antd";
import { DeleteOutlined, DownloadOutlined, EyeOutlined, SearchOutlined, UserOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import apiClient from "@/services/api/client";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import { deleteCustomer, downloadCustomersExcel, listCustomers } from "../services/customers-service";
import { useAccess } from "@/features/access/hooks/use-access";
import type { CustomerListItem } from "../types";
import { LEAD_SOURCE_OPTIONS, type LeadSource } from "../lib/lead-source";
import { LeadSourceTag } from "./lead-source-tag";

import { getApiErrorMessage } from "@/lib/utils/errors";

// The number to show for a row.
//
// Closing an account moves the phone to deletedPhone and leaves a
// "deleted-<id>" tombstone in the unique column, so the number a support agent
// needs is in one place for a live account and another for a closed one.
function contactPhone(c: { phone: string; deletedPhone?: string }): string {
  return c.deletedPhone || c.phone;
}

const { Text } = Typography;
const { Option } = Select;

interface City { id: number; name: string; state?: { id: number; name: string } }
interface State { id: number; name: string }
interface Hub { id: number; name: string; cityId: number }

/** A range of days a customer joined in, both ends included. */
export type JoinedRange = [Dayjs, Dayjs] | null;

interface Props {
  onSelect: (id: number) => void;
  /** Held by the screen, so the Registered today card can set it. */
  joinedRange: JoinedRange;
  onJoinedRangeChange: (range: JoinedRange) => void;
}

const JOINED_PRESETS = [
  { label: "Today", value: [dayjs().startOf("day"), dayjs().startOf("day")] as [Dayjs, Dayjs] },
  { label: "Yesterday", value: [dayjs().subtract(1, "day").startOf("day"), dayjs().subtract(1, "day").startOf("day")] as [Dayjs, Dayjs] },
  { label: "Last 7 days", value: [dayjs().subtract(6, "day").startOf("day"), dayjs().startOf("day")] as [Dayjs, Dayjs] },
  { label: "This month", value: [dayjs().startOf("month"), dayjs().startOf("day")] as [Dayjs, Dayjs] },
];

/** Where the app last placed a customer, in words. */
export const APP_LOCATION_LABEL: Record<string, string> = {
  DEVICE: "Phone location",
  PIN: "Pin on the map",
  APP: "From the app",
};

/**
 * Through which door a customer arrived - the same answer as the Registered
 * from column, and in its colours, so a filtered list and its tags agree.
 * Accounts older than signup recording are matched on their first booking,
 * exactly as the column derives them.
 */
const REGISTERED_FROM_FILTERS = [
  { value: "WEB" as const, label: "Website", color: "geekblue" },
  { value: "ANDROID" as const, label: "Android", color: "green" },
  { value: "IOS" as const, label: "iOS", color: "purple" },
  { value: "ADMIN" as const, label: "Admin", color: "blue" },
];

export function CustomerList({ onSelect, joinedRange, onJoinedRangeChange }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [stateId, setStateId] = useState<number | undefined>();
  const [cityId, setCityId] = useState<number | undefined>();
  const [nearHubId, setNearHubId] = useState<number | undefined>();
  const [isActive, setIsActive] = useState<boolean | undefined>();
  const [registeredFrom, setRegisteredFrom] = useState<"WEB" | "ANDROID" | "IOS" | "ADMIN" | undefined>();
  const [signupSource, setSignupSource] = useState<LeadSource | undefined>();
  const [page, setPage] = useState(1);
  const [selectedKeys, setSelectedKeys] = useState<number[]>([]);

  const { data: states = [] } = useQuery<State[]>({
    queryKey: ["states-active"],
    queryFn: () => apiClient.get<{ data: State[] }>("/geography/states", { params: { active: "true" } }).then((r) => r.data.data),
  });

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-active"],
    queryFn: () => apiClient.get<{ data: City[] }>("/geography/cities", { params: { active: "true" } }).then((r) => r.data.data),
  });

  const { data: hubs = [] } = useQuery<Hub[]>({
    queryKey: ["hubs-active"],
    queryFn: () => apiClient.get<{ data: Hub[] }>("/geography/hubs", { params: { active: "true" } }).then((r) => r.data.data),
  });

  const joinedFrom = joinedRange?.[0]?.format("YYYY-MM-DD");
  const joinedTo = joinedRange?.[1]?.format("YYYY-MM-DD");
  const today = dayjs().format("YYYY-MM-DD");
  // Set from outside too (the Registered today card): back to the first page.
  const rangeKey = `${joinedFrom ?? ""}:${joinedTo ?? ""}`;
  const [seenRange, setSeenRange] = useState(rangeKey);
  if (seenRange !== rangeKey) {
    setSeenRange(rangeKey);
    setPage(1);
  }

  const filteredCities = stateId ? cities.filter((c) => c.state?.id === stateId) : cities;

  // The filters as the API takes them; the Excel download sends the same set,
  // so the file holds exactly the customers the table counts.
  const filterParams = {
    search: search || undefined,
    stateId,
    cityId,
    nearHubId,
    isActive,
    registeredFrom,
    signupSource,
    joinedFrom,
    joinedTo,
  };

  const { data, isLoading } = useQuery({
    queryKey: ["customers", { ...filterParams, page }],
    queryFn: () => listCustomers({ ...filterParams, page, limit: 20 }),
  });

  const { isSuperAdmin, can } = useAccess();
  const canExport = isSuperAdmin || can("customers.export");
  const exportMutation = useMutation({
    mutationFn: () => downloadCustomersExcel(filterParams),
    onError: (err) => message.error(getApiErrorMessage(err, "Could not download the customer list")),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteCustomer(id),
    onSuccess: (serverMessage) => {
      // Says whether this removed the customer or erased them, so the two
      // presses are distinguishable instead of both reading "Customer deleted".
      void message.success(serverMessage);
      setSelectedKeys((keys) =>
        deleteMutation.variables ? keys.filter((id) => id !== deleteMutation.variables) : keys,
      );
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-stats"] });
    },
    // A refusal carries its reason — most usefully that the account still has
    // bookings and erasing it would orphan them.
    onError: (err: unknown) =>
      void message.error(getApiErrorMessage(err, "Failed to delete customer")),
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      await Promise.all(ids.map((id) => deleteCustomer(id)));
    },
    onSuccess: (_, ids) => {
      void message.success(`Deleted ${ids.length} customer(s)`);
      setSelectedKeys([]);
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: () => void message.error("Bulk delete failed"),
  });

  const columns: TableProps<CustomerListItem>["columns"] = [
    {
      title: "ID",
      dataIndex: "id",
      width: 60,
      render: (id: number) => <Text type="secondary" style={{ fontSize: 12, fontFamily: "monospace" }}>#{id}</Text>,
    },
    {
      title: "Name",
      key: "name",
      render: (_, r) => (
        <Space>
          <UserOutlined style={{ color: "var(--jf-text-muted)" }} />
          <div>
            <div style={{ fontWeight: 500 }}>
              {r.name || <Text type="secondary">No name</Text>}
              {dayjs(r.createdAt).format("YYYY-MM-DD") === today ? (
                <Tag color="green" style={{ marginLeft: 6 }}>New today</Tag>
              ) : null}
            </div>
            <Text type="secondary" style={{ fontSize: 12 }}>{contactPhone(r)}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: "Email",
      dataIndex: "email",
      key: "email",
      render: (_: unknown, r: CustomerListItem) => {
        const email = r.email || r.deletedEmail;
        return email ? <Text style={{ fontSize: 12 }}>{email}</Text> : <Text type="secondary">—</Text>;
      },
    },
    {
      title: "Location",
      key: "location",
      render: (_, r) => {
        const addr = r.addresses[0];
        if (!addr) {
          // No address saved yet: where the app last placed them, if anywhere.
          if (!r.lastLocationAddress) return <Text type="secondary">—</Text>;
          return (
            <Tooltip title={r.lastLocationAddress}>
              <div style={{ maxWidth: 200 }}>
                <div style={{ fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {r.lastLocationAddress.split(",").slice(-3, -1).join(",").trim() || r.lastLocationAddress}
                </div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {APP_LOCATION_LABEL[r.lastLocationSource ?? "APP"] ?? "From the app"}
                </Text>
              </div>
            </Tooltip>
          );
        }
        return (
          <div>
            <div style={{ fontWeight: 500 }}>{addr.city.name}</div>
            <Text type="secondary" style={{ fontSize: 11 }}>
              {addr.city.state?.name} · {addr.pincode}
            </Text>
          </div>
        );
      },
    },
    {
      title: "Addresses",
      key: "addresses",
      align: "center",
      render: (_, r) => r._count.addresses,
    },
    {
      title: "Bookings",
      key: "bookings",
      align: "center",
      render: (_, r) => r._count.bookings,
    },
    {
      // Live packages and the visits left in them; the drawer lists each one.
      title: "Packages",
      key: "packages",
      align: "center",
      render: (_, r) => {
        const pk = r.activePackages;
        if (!pk || pk.active === 0) return <Text type="secondary">—</Text>;
        return (
          <Tooltip title={`${pk.active} active package${pk.active > 1 ? "s" : ""} · ${pk.visitsLeft} visits left`}>
            <Tag color="purple" style={{ margin: 0 }}>
              {pk.active} · {pk.visitsLeft} left
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: "WhatsApp",
      key: "whatsapp",
      align: "center",
      render: (_, r) =>
        r.whatsappOptIn ? (
          <Tag color="green" style={{ margin: 0 }}>Yes</Tag>
        ) : (
          <Tag color="default" style={{ margin: 0 }}>No</Tag>
        ),
    },
    {
      title: "Account",
      key: "status",
      render: (_, r) => {
        if (!r.isActive) return <Tag color="error">Inactive</Tag>;
        // Legacy import: these customers never booked for themselves in the
        // old system, staff booked on their behalf. The old system filed that
        // under a status field the migration found was never about login at
        // all, so isActive stays true and they sign in like anyone else.
        //
        // It used to read "Inactive (staff-assisted)", which put the word for
        // a closed account on an account that is open — two different things
        // wearing the same word, on the one column somebody checks to find out
        // whether a caller can log in.
        if (r.legacyBookingChannel === "STAFF_ASSISTED") {
          return <Tag color="warning">Staff-booked (legacy)</Tag>;
        }
        return <Tag color="success">Active</Tag>;
      },
    },
    {
      // Home already answers where bookings come from. The question here is a
      // different one, asked once per customer: through which door did this
      // phone number arrive.
      title: (
        <Tooltip title="Recorded when the account was opened. Where that was never recorded — every account older than this — it is taken from their first booking instead, and marked.">
          <span>Registered from</span>
        </Tooltip>
      ),
      key: "registeredFrom",
      render: (_, r) => {
        const value = r.registeredFrom;
        // Never booked and opened before signup was recorded: nothing is known,
        // and a dash says that better than a guess or an empty cell.
        if (!value) return <Text type="secondary">—</Text>;
        const label = {
          WEB: "Website",
          ANDROID: "Android",
          IOS: "IOS",
          APP: "App",
          ADMIN: "Admin",
        }[value.source];
        const colour = {
          WEB: "geekblue",
          ANDROID: "green",
          IOS: "purple",
          APP: undefined,
          ADMIN: "blue",
        }[value.source];
        const tag = <Tag color={colour}>{label}</Tag>;
        // A derived value is dimmed and says so on hover, so nobody reads an
        // inference as a record.
        return value.derived ? (
          <Tooltip title="Not recorded at signup — taken from their first booking">
            <span style={{ opacity: 0.65 }}>{tag}</span>
          </Tooltip>
        ) : (
          tag
        );
      },
    },
    {
      title: (
        <Tooltip title="Where the customer came from when the account was opened (Instagram, Facebook, WhatsApp, Direct, or the office). Fixed once set.">
          <span>Source</span>
        </Tooltip>
      ),
      key: "signupSource",
      render: (_, r) => <LeadSourceTag source={r.signupSource} />,
    },
    {
      title: "Joined",
      key: "joined",
      render: (_, r) => (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {dayjs(r.createdAt).format("DD MMM YYYY")}
        </Text>
      ),
    },
    {
      title: "",
      key: "action",
      width: 48,
      render: (_, r) => (
        <Space size={0} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="View details">
            <Button
              type="text"
              icon={<EyeOutlined />}
              onClick={(e) => { e.stopPropagation(); onSelect(r.id); }}
            />
          </Tooltip>
          <Popconfirm
            title={`Delete "${r.name || r.phone}"?`}
            // Two different actions behind one button, so say which one this
            // press is. Removing is reversible by the customer; erasing is not.
            description={
              r.isActive
                ? "They will be removed from the working lists. Their bookings are kept, and they can restore the account by logging in."
                : "Already removed — this erases the account for good and frees the phone number. Refused if they still have bookings."
            }
            okText={r.isActive ? "Remove" : "Erase permanently"}
            okButtonProps={{ danger: true }}
            onConfirm={() => deleteMutation.mutate(r.id)}
          >
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              loading={deleteMutation.isPending && deleteMutation.variables === r.id}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <TypewriterSearchInput
          prefix={<SearchOutlined />}
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          style={{ width: 260 }}
          allowClear
        />
        <Select
          placeholder="All states"
          value={stateId}
          onChange={(v) => { setStateId(v); setCityId(undefined); setPage(1); }}
          style={{ width: 160 }}
          allowClear
        >
          {states.map((s) => <Option key={s.id} value={s.id}>{s.name}</Option>)}
        </Select>
        <Select
          placeholder="All cities"
          value={cityId}
          onChange={(v) => { setCityId(v); setPage(1); }}
          style={{ width: 160 }}
          allowClear
          showSearch
          optionFilterProp="children"
        >
          {filteredCities.map((c) => <Option key={c.id} value={c.id}>{c.name}</Option>)}
        </Select>
        <Select
          placeholder="Near hub"
          value={nearHubId}
          onChange={(v) => { setNearHubId(v); setPage(1); }}
          style={{ width: 160 }}
          allowClear
        >
          {hubs.map((h) => <Option key={h.id} value={h.id}>{h.name}</Option>)}
        </Select>
        <DatePicker.RangePicker
          value={joinedRange}
          onChange={(dates) => { onJoinedRangeChange(dates as JoinedRange); setPage(1); }}
          presets={JOINED_PRESETS}
          format="DD MMM YYYY"
          placeholder={["Joined from", "Joined to"]}
          allowClear
          style={{ width: 250 }}
        />
        <Select
          placeholder="All statuses"
          value={isActive}
          onChange={(v) => { setIsActive(v); setPage(1); }}
          style={{ width: 140 }}
          allowClear
        >
          <Option value={true}>Active</Option>
          <Option value={false}>Inactive</Option>
        </Select>
        <Select
          placeholder="Registered from"
          value={registeredFrom}
          onChange={(v) => { setRegisteredFrom(v); setPage(1); }}
          style={{ width: 180 }}
          allowClear
          options={REGISTERED_FROM_FILTERS.map((option) => ({
            value: option.value,
            label: (
              <Space size={8}>
                <Badge color={option.color} />
                {option.label}
              </Space>
            ),
          }))}
        />
        <Select
          placeholder="Source"
          value={signupSource}
          onChange={(v) => { setSignupSource(v); setPage(1); }}
          style={{ width: 150 }}
          allowClear
          options={LEAD_SOURCE_OPTIONS}
        />
        {canExport && (
          <Tooltip title="Every customer these filters match, with phone numbers and addresses">
            <Button
              icon={<DownloadOutlined />}
              loading={exportMutation.isPending}
              disabled={!data?.total}
              onClick={() => exportMutation.mutate()}
            >
              Download Excel{data?.total ? ` (${data.total})` : ""}
            </Button>
          </Tooltip>
        )}
        {selectedKeys.length > 0 && (
          <Popconfirm
            title={`Delete ${selectedKeys.length} customer(s)?`}
            description="This cannot be undone."
            okText="Delete All"
            okButtonProps={{ danger: true }}
            onConfirm={() => bulkDeleteMutation.mutate(selectedKeys)}
          >
            <Button
              danger
              icon={<DeleteOutlined />}
              loading={bulkDeleteMutation.isPending}
            >
              Delete Selected ({selectedKeys.length})
            </Button>
          </Popconfirm>
        )}
      </div>

      <DataTable
        rowKey="id"
        dataSource={data?.customers ?? []}
        columns={columns}
        loading={isLoading}
        size="small"
        rowSelection={{
          selectedRowKeys: selectedKeys,
          onChange: (keys) => setSelectedKeys(keys as number[]),
        }}
        pagination={{
          total: data?.total,
          current: page,
          pageSize: 20,
          onChange: setPage,
          showTotal: (t) => `${t} customers`,
        }}
        onRow={(r) => ({ onClick: () => onSelect(r.id), style: { cursor: "pointer" } })}
      />
    </div>
  );
}
