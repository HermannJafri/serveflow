"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Checkbox,
  Empty,
  Input,
  InputNumber,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Typography,
  type TableProps,
} from "antd";
import { ReloadOutlined, SaveOutlined } from "@ant-design/icons";
import { listActiveHubs } from "@/features/master/services/master-service";
import type { HubAvailabilityService, HubAvailabilityUpdateItem } from "../types";
import { getHubAvailability, updateHubAvailability } from "../services/catalog-service";
import { categoryTag } from "./catalog-format";

const { Text, Title } = Typography;

type DraftState = Record<number, { isActive: boolean; sortOrder: number }>;
type GroupKey = "all" | "ungrouped" | number;

interface GroupOption {
  key: GroupKey;
  name: string;
  total: number;
  enabled: number;
  services: HubAvailabilityService[];
}

function serviceWithDraft(service: HubAvailabilityService, draft: DraftState): HubAvailabilityService {
  return {
    ...service,
    availability: draft[service.id] ?? service.availability,
  };
}

function groupEnabledState(group: GroupOption) {
  const enabled = group.enabled;
  return {
    checked: group.total > 0 && enabled === group.total,
    indeterminate: enabled > 0 && enabled < group.total,
  };
}

export function HubAvailabilityTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [chosenHub, setHubId] = useState<number | undefined>();
  const [search, setSearch] = useState("");
  const [selectedGroupKey, setSelectedGroupKey] = useState<GroupKey>("all");
  const [selectedKeys, setSelectedKeys] = useState<number[]>([]);
  const [draft, setDraft] = useState<DraftState>({});

  const { data: hubs = [], isLoading: loadingHubs } = useQuery({
    queryKey: ["hubs", "hub-catalog", "active"],
    queryFn: () => listActiveHubs(),
  });

  const hubId = chosenHub ?? hubs[0]?.id;

  const {
    data,
    isLoading: loadingAvailability,
    isFetching: fetchingAvailability,
    refetch,
  } = useQuery({
    queryKey: ["hub-availability", hubId],
    queryFn: () => getHubAvailability(hubId as number),
    enabled: Boolean(hubId),
  });

  // Reset edits together when a different availability snapshot arrives.
  const [snapshot, setSnapshot] = useState(data);
  if (snapshot !== data) {
    setSnapshot(data);
    const next: DraftState = {};
    data?.services.forEach((service) => {
      next[service.id] = {
        isActive: service.availability.isActive,
        sortOrder: service.availability.sortOrder,
      };
    });
    setDraft(next);
    setSelectedKeys([]);
  }

  const allServices = useMemo(
    () => (data?.services ?? []).map((service) => serviceWithDraft(service, draft)),
    [data?.services, draft],
  );

  const groupOptions = useMemo<GroupOption[]>(() => {
    const grouped = new Map<GroupKey, HubAvailabilityService[]>();
    for (const service of allServices) {
      const key = service.serviceGroup?.id ?? "ungrouped";
      grouped.set(key, [...(grouped.get(key) ?? []), service]);
    }

    const groups: GroupOption[] = [
      {
        key: "all",
        name: "All service groups",
        total: allServices.length,
        enabled: allServices.filter((service) => service.availability.isActive).length,
        services: allServices,
      },
    ];

    for (const [key, services] of grouped.entries()) {
      groups.push({
        key,
        name:
          key === "ungrouped"
            ? "Ungrouped services"
            : services[0]?.serviceGroup?.name ?? "Service group",
        total: services.length,
        enabled: services.filter((service) => service.availability.isActive).length,
        services,
      });
    }

    return groups.sort((a, b) => {
      if (a.key === "all") return -1;
      if (b.key === "all") return 1;
      return a.name.localeCompare(b.name);
    });
  }, [allServices]);

  const selectedGroup =
    groupOptions.find((group) => group.key === selectedGroupKey) ?? groupOptions[0];

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (selectedGroup?.services ?? []).filter((service) => {
      if (!q) return true;
      return [
        service.name,
        service.slug,
        service.category?.name,
        service.serviceGroup?.name,
        ...service.tags,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [search, selectedGroup?.services]);

  const enabledCount = allServices.filter((service) => service.availability.isActive).length;
  const visibleGroupsCount = groupOptions.filter(
    (group) => group.key !== "all" && group.enabled > 0,
  ).length;

  const updateDraft = (serviceId: number, patch: Partial<DraftState[number]>) => {
    setDraft((prev) => ({
      ...prev,
      [serviceId]: {
        isActive: prev[serviceId]?.isActive ?? false,
        sortOrder: prev[serviceId]?.sortOrder ?? 0,
        ...patch,
      },
    }));
  };

  const setServicesActive = (serviceIds: number[], isActive: boolean) => {
    setDraft((prev) => {
      const next = { ...prev };
      serviceIds.forEach((serviceId) => {
        next[serviceId] = {
          isActive,
          sortOrder: next[serviceId]?.sortOrder ?? 0,
        };
      });
      return next;
    });
  };

  const applyBulk = (isActive: boolean) => {
    setServicesActive(selectedKeys, isActive);
  };

  const saveMutation = useMutation({
    mutationFn: (items: HubAvailabilityUpdateItem[]) => updateHubAvailability(hubId as number, items),
    onSuccess: () => {
      void message.success("Hub catalog saved");
      void queryClient.invalidateQueries({ queryKey: ["hub-availability", hubId] });
    },
    onError: () => void message.error("Failed to save hub catalog"),
  });

  const save = () => {
    const items: HubAvailabilityUpdateItem[] = allServices.map((service) => ({
      serviceId: service.id,
      isActive: service.availability.isActive,
      sortOrder: service.availability.sortOrder,
    }));
    saveMutation.mutate(items);
  };

  const columns: TableProps<HubAvailabilityService>["columns"] = [
    {
      title: "Leaf Service",
      render: (_, service) => (
        <Space orientation="vertical" size={0}>
          <Space size={6}>
            <Text strong>{service.name}</Text>
            {!service.isActive && <Tag>Service Off</Tag>}
          </Space>
          <Text type="secondary" style={{ fontSize: 12 }}>
            /{service.slug}
          </Text>
        </Space>
      ),
    },
    { title: "Category", width: 150, render: (_, service) => categoryTag(service.category) },
    {
      title: "Price",
      width: 90,
      render: (_, service) => (service.price ? <Text>₹{service.price}</Text> : <Text type="secondary">—</Text>),
    },
    {
      title: "Show in App",
      width: 120,
      render: (_, service) => (
        <Switch
          checked={service.availability.isActive}
          size="small"
          onChange={(checked) => updateDraft(service.id, { isActive: checked })}
        />
      ),
    },
    {
      title: "Order",
      width: 110,
      render: (_, service) => (
        <InputNumber
          min={0}
          size="small"
          style={{ width: 82 }}
          value={service.availability.sortOrder}
          onChange={(value) => updateDraft(service.id, { sortOrder: Number(value ?? 0) })}
        />
      ),
    },
  ];

  return (
    <Spin spinning={loadingAvailability && Boolean(hubId)} tip="Loading hub catalog...">
      <div className="toolbar-row" style={{ alignItems: "flex-start", gap: 16 }}>
        <Space wrap>
          <Select
            placeholder="Select hub"
            style={{ minWidth: 300 }}
            loading={loadingHubs}
            value={hubId}
            onChange={(value) => {
              setHubId(value);
              setSearch("");
              setSelectedGroupKey("all");
            }}
            options={hubs.map((hub) => ({
              value: hub.id,
              label: `${hub.name} · ${hub.city?.name ?? ""}`,
            }))}
            showSearch
            filterOption={(input, option) =>
              String(option?.label ?? "").toLowerCase().includes(input.toLowerCase())
            }
          />
          <Button
            icon={<ReloadOutlined />}
            loading={fetchingAvailability}
            disabled={!hubId}
            onClick={() => void refetch()}
          >
            Reload
          </Button>
        </Space>
        <Button
          type="primary"
          icon={<SaveOutlined />}
          loading={saveMutation.isPending}
          disabled={!hubId || !data}
          onClick={save}
        >
          Save Hub Catalog
        </Button>
      </div>

      {hubId ? (
        <>
          <Space wrap style={{ marginBottom: 14 }}>
            <Tag color="purple">{enabledCount} of {allServices.length} services visible</Tag>
            <Tag color="purple">{visibleGroupsCount} groups visible</Tag>
            <Text type="secondary">
              A group appears in the customer app when at least one leaf service inside it is enabled.
            </Text>
          </Space>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "300px minmax(0, 1fr)",
              gap: 16,
              alignItems: "start",
            }}
          >
            <div
              style={{
                border: "1px solid rgba(80, 110, 255, 0.28)",
                borderRadius: 8,
                overflow: "hidden",
                background: "rgba(6, 21, 42, 0.35)",
              }}
            >
              <div style={{ padding: "12px 14px", borderBottom: "1px solid rgba(80, 110, 255, 0.22)" }}>
                <Text strong>Service Groups</Text>
              </div>
              <div style={{ maxHeight: 560, overflowY: "auto" }}>
                {groupOptions.map((group) => {
                  const state = groupEnabledState(group);
                  const selected = group.key === selectedGroup?.key;
                  return (
                    <div
                      key={String(group.key)}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedGroupKey(group.key);
                        setSelectedKeys([]);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          setSelectedGroupKey(group.key);
                          setSelectedKeys([]);
                        }
                      }}
                      style={{
                        width: "100%",
                        borderBottom: "1px solid rgba(80, 110, 255, 0.14)",
                        background: selected ? "rgba(22, 119, 255, 0.16)" : "transparent",
                        color: "inherit",
                        textAlign: "left",
                        padding: "12px 14px",
                        cursor: "pointer",
                      }}
                    >
                      <Space align="start" style={{ width: "100%", justifyContent: "space-between" }}>
                        <Space align="start">
                          <Checkbox
                            checked={state.checked}
                            indeterminate={state.indeterminate}
                            onClick={(event) => event.stopPropagation()}
                            onChange={(event) => {
                              setServicesActive(
                                group.services.map((service) => service.id),
                                event.target.checked,
                              );
                            }}
                          />
                          <div>
                            <Text strong>{group.name}</Text>
                            <div>
                              <Text type="secondary" style={{ fontSize: 12 }}>
                                {group.enabled} of {group.total} visible
                              </Text>
                            </div>
                          </div>
                        </Space>
                      </Space>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="toolbar-row" style={{ marginBottom: 12 }}>
                <div>
                  <Title level={5} style={{ margin: 0 }}>
                    {selectedGroup?.name ?? "Services"}
                  </Title>
                  <Text type="secondary">
                    {selectedGroup?.enabled ?? 0} of {selectedGroup?.total ?? 0} leaf services visible
                  </Text>
                </div>
                <Space wrap>
                  {selectedGroup && selectedGroup.key !== "all" && (
                    <Checkbox
                      checked={groupEnabledState(selectedGroup).checked}
                      indeterminate={groupEnabledState(selectedGroup).indeterminate}
                      onChange={(event) =>
                        setServicesActive(
                          selectedGroup.services.map((service) => service.id),
                          event.target.checked,
                        )
                      }
                    >
                      Show this group
                    </Checkbox>
                  )}
                  <Input.Search
                    allowClear
                    placeholder="Search leaf services"
                    style={{ width: 260 }}
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                  {selectedKeys.length > 0 && (
                    <Space.Compact>
                      <Button onClick={() => applyBulk(true)}>Show Selected</Button>
                      <Button onClick={() => applyBulk(false)}>Hide Selected</Button>
                    </Space.Compact>
                  )}
                </Space>
              </div>

              <DataTable
                rowKey="id"
                dataSource={rows}
                loading={fetchingAvailability && !loadingAvailability}
                size="small"
                columns={columns}
                rowSelection={{
                  selectedRowKeys: selectedKeys,
                  onChange: (keys) => setSelectedKeys(keys as number[]),
                }}
                pagination={{ pageSize: 10, showSizeChanger: true }}
              />
            </div>
          </div>
        </>
      ) : (
        <Empty description="Create a hub first, then configure the customer app catalog for it" />
      )}
    </Spin>
  );
}
