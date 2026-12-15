"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Empty,
  Input,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import {
  EditOutlined,
  EnvironmentOutlined,
  GlobalOutlined,
  LoginOutlined,
  PlusOutlined,
  SearchOutlined,
  TeamOutlined,
  UnorderedListOutlined,
} from "@ant-design/icons";
import type { HubRecord } from "../types";
import { HubMap } from "./hub-map";
import { listCities, listHubs, listStates, toggleHub } from "../services/master-service";
import { DeleteGeographyButton } from "./delete-geography-button";

const { Text } = Typography;

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const next = Number(value);
  return Number.isFinite(next) ? next : null;
}

/** The same distance in the unit people picture: 10000 is "10 km". */
function distance(value: unknown): string {
  const metres = toNumberOrNull(value);
  if (metres == null) return "—";
  return metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(metres % 1000 === 0 ? 0 : 1)} km`;
}

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

const HUBS_CSS = `
.geo-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 12px; }
.geo-toolbar-left { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.geo-hub { display: flex; gap: 12px; align-items: flex-start; min-width: 260px; }
.geo-hub-icon { flex: none; width: 38px; height: 38px; border-radius: 10px; display: grid; place-items: center;
  background: color-mix(in srgb, var(--jf-primary) 12%, transparent); color: var(--jf-primary); font-size: 17px; }
.geo-hub-meta { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.geo-sub { font-size: 12px; color: var(--jf-text-secondary); }
.geo-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.geo-chips .ant-tag { margin-inline-end: 0; }
.geo-row-off td { opacity: .6; }
`;

export function HubsView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [stateFilter, setStateFilter] = useState<number | undefined>();
  const [cityFilter, setCityFilter] = useState<number | undefined>();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<"list" | "map">("list");
  const { data: states = [] } = useQuery({ queryKey: ["states"], queryFn: listStates });
  const { data: allCities = [] } = useQuery({ queryKey: ["cities"], queryFn: () => listCities() });
  const { data: hubs = [], isLoading } = useQuery({
    queryKey: ["hubs", cityFilter],
    queryFn: () => listHubs(cityFilter),
  });

  const router = useRouter();
  const openCreate = () =>
    router.push(`/master/geography/hubs/new${cityFilter ? `?cityId=${cityFilter}` : ""}`);
  const openEdit = (hub: HubRecord) => router.push(`/master/geography/hubs/${hub.id}`);

  const invalidateHubs = () => {
    void queryClient.invalidateQueries({ queryKey: ["hubs"] });
    void queryClient.invalidateQueries({ queryKey: ["cities"] });
  };

  const toggleMutation = useMutation({
    mutationFn: toggleHub,
    onSuccess: invalidateHubs,
    onError: () => void message.error("Toggle failed"),
  });

  const stateOptions = states.map((state) => ({ value: state.id, label: state.name }));
  const cityOptions = (stateFilter ? allCities.filter((c) => c.stateId === stateFilter) : allCities)
    .map((city) => ({ value: city.id, label: city.name }));

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hubs.filter((hub) => {
      if (stateFilter && hub.city.stateId !== stateFilter) return false;
      if (statusFilter === "ACTIVE" && !hub.isActive) return false;
      if (statusFilter === "INACTIVE" && hub.isActive) return false;
      if (!q) return true;
      return [hub.name, hub.address, hub.city.name, hub.manager?.name ?? ""].some((v) => v.toLowerCase().includes(q));
    });
  }, [hubs, search, stateFilter, statusFilter]);

  const columns: TableProps<HubRecord>["columns"] = [
    {
      title: "Hub",
      render: (_, hub) => (
        <div className="geo-hub">
          <div className="geo-hub-icon"><EnvironmentOutlined /></div>
          <div className="geo-hub-meta">
            <Text strong>{hub.name}</Text>
            <Text type="secondary" className="geo-sub" ellipsis={{ tooltip: hub.address }} style={{ maxWidth: 320 }}>
              {hub.address}
            </Text>
            <span className="geo-sub">Manager: {hub.manager?.name ?? "—"}</span>
          </div>
        </div>
      ),
    },
    {
      title: "Place",
      width: 170,
      render: (_, hub) => (
        <div className="geo-hub-meta">
          <Text>{hub.city.name}</Text>
          <span className="geo-sub">{hub.city.state.name}</span>
        </div>
      ),
    },
    {
      title: "Coverage",
      width: 260,
      render: (_, hub) => (
        <div className="geo-chips">
          <Tooltip title="Bookings inside this radius are served from this hub">
            <Tag color="cyan" icon={<GlobalOutlined />}>Service {distance(hub.serviceRadiusMeters)}</Tag>
          </Tooltip>
          {(hub.serviceAreas?.length ?? 0) > 0 ? (
            <Tooltip title={(hub.serviceAreas ?? []).map((a) => `${a.label} · ${distance(a.radiusMeters)}`).join(", ")}>
              <Tag color="blue">+{hub.serviceAreas!.length} area{hub.serviceAreas!.length === 1 ? "" : "s"}</Tag>
            </Tooltip>
          ) : null}
          <Tooltip title="Heroes can punch in only inside this radius">
            <Tag color="purple" icon={<LoginOutlined />}>Check-in {distance(hub.checkinRadiusMeters)}</Tag>
          </Tooltip>
        </div>
      ),
    },
    {
      title: "Heroes",
      width: 90,
      align: "center",
      render: (_, hub) => (
        <Space size={4}>
          <TeamOutlined style={{ color: "var(--jf-text-secondary)" }} />
          <Text>{hub._count.heroes}</Text>
        </Space>
      ),
    },
    {
      title: "Status",
      dataIndex: "isActive",
      width: 110,
      render: (isActive: boolean, hub) => (
        <Popconfirm
          title={`${isActive ? "Deactivate" : "Activate"} ${hub.name}?`}
          onConfirm={() => toggleMutation.mutate(hub.id)}
        >
          <Space size={6} style={{ cursor: "pointer" }} onClick={(e) => e.stopPropagation()}>
            <Switch checked={isActive} size="small" />
            <Text type={isActive ? "success" : "secondary"} style={{ fontSize: 12 }}>{isActive ? "Active" : "Off"}</Text>
          </Space>
        </Popconfirm>
      ),
    },
    {
      title: "",
      width: 90,
      align: "right",
      render: (_, hub) => (
        <span style={{ display: "inline-flex", gap: 2 }} onClick={(e) => e.stopPropagation()}>
          <Tooltip title="Edit hub">
            <Button type="text" icon={<EditOutlined />} onClick={() => openEdit(hub)} />
          </Tooltip>
          <DeleteGeographyButton kind="hubs" id={hub.id} name={hub.name} />
        </span>
      ),
    },
  ];

  return (
    <div>
      <style>{HUBS_CSS}</style>
      {!hideHeader ? <Typography.Title level={4} style={{ marginBottom: 16 }}>Hubs</Typography.Title> : null}

      <div className="geo-toolbar">
        <div className="geo-toolbar-left">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search hub, address or manager"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 250 }}
          />
          <Select
            allowClear
            placeholder="All states"
            options={stateOptions}
            value={stateFilter}
            onChange={(value) => {
              setStateFilter(value);
              setCityFilter(undefined);
            }}
            style={{ width: 160 }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All cities"
            options={cityOptions}
            value={cityFilter}
            onChange={setCityFilter}
            style={{ width: 170 }}
          />
          <Segmented<StatusFilter>
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "ALL", label: "All" },
              { value: "ACTIVE", label: "Active" },
              { value: "INACTIVE", label: "Inactive" },
            ]}
          />
        </div>
        <Space>
          <Segmented<"list" | "map">
            value={view}
            onChange={setView}
            options={[
              { value: "list", label: "List", icon: <UnorderedListOutlined /> },
              { value: "map", label: "Map", icon: <GlobalOutlined /> },
            ]}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Add hub
          </Button>
        </Space>
      </div>

      {view === "map" ? (
        visible.length === 0 ? (
          <Empty description="No hubs match these filters" />
        ) : (
          <div style={{ height: "clamp(380px, 62vh, 760px)", borderRadius: 12, overflow: "hidden", border: "1px solid var(--jf-border)" }}>
            <HubMap key={visible.map((h) => h.id).join(",")} hubs={visible} />
          </div>
        )
      ) : (
        <DataTable
          rowKey="id"
          dataSource={visible}
          loading={isLoading}
          size="middle"
          columns={columns}
          rowClassName={(hub) => (hub.isActive ? "" : "geo-row-off")}
          onRow={(hub) => ({ onDoubleClick: () => openEdit(hub), style: { cursor: "pointer" } })}
          pagination={{ pageSize: 20, showSizeChanger: false, showTotal: (t) => `${t} hub${t === 1 ? "" : "s"}` }}
        />
      )}

    </div>
  );
}
