"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, Empty, Input, InputNumber, Popconfirm, Select, Skeleton, Space, Switch, Tag, Tooltip, Typography } from "antd";
import { AimOutlined, CloseOutlined, DeleteOutlined, PlusOutlined, SaveOutlined, TeamOutlined } from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { listGroupZones, listZoneHeroOptions, saveGroupZones } from "../services/catalog-service";
import type { ServiceZone } from "../types";
import { ZoneCirclesMap } from "./zone-circles-map";

const { Text } = Typography;

interface DraftCircle {
  key: string;
  latitude: number | null;
  longitude: number | null;
  radiusKm: number | null;
}

interface DraftZone {
  key: string;
  id?: number;
  name: string;
  /** The zone's own circle first, then any more. Always at least one. */
  circles: DraftCircle[];
  isActive: boolean;
  heroIds: number[];
}

let nextKey = 0;
const newKey = (prefix: string) => `${prefix}-${(nextKey += 1)}`;

const draftFrom = (zone: ServiceZone): DraftZone => ({
  key: `z${zone.id ?? newKey("new")}`,
  id: zone.id,
  name: zone.name,
  circles: [
    { key: newKey("c"), latitude: zone.latitude, longitude: zone.longitude, radiusKm: zone.radiusMeters / 1000 },
    ...(zone.areas ?? []).map((area) => ({
      key: newKey("c"),
      latitude: area.latitude,
      longitude: area.longitude,
      radiusKm: area.radiusMeters / 1000,
    })),
  ],
  isActive: zone.isActive,
  heroIds: zone.heroes.map((h) => h.id),
});

/**
 * A service group's zones. Each zone is one or more circles — a pin and a
 * radius each — and the heroes who work them.
 *
 * Group-wide — the same list whichever of the group's services it is opened
 * from. With zones, a customer gets slots only inside a zone's circles, and
 * only from its heroes; a zone with no hero sells nothing. With none, the
 * hubs' areas apply as they always have.
 */
export function ServiceZonesEditor({ groupId, groupName }: { groupId: number | null; groupName?: string }) {
  const { data, isLoading, dataUpdatedAt } = useQuery({
    queryKey: ["group-zones", groupId],
    queryFn: () => listGroupZones(groupId!),
    enabled: groupId != null,
  });

  if (groupId == null) {
    return <Alert type="info" showIcon title="Pick a service group first. Zones belong to the group." />;
  }
  if (isLoading || !data) return <Skeleton active paragraph={{ rows: 4 }} />;
  // Keyed on the load, so a fresh read starts a fresh draft.
  return <ZonesForm key={`${groupId}-${dataUpdatedAt}`} groupId={groupId} groupName={groupName} initial={data} />;
}

function ZonesForm({ groupId, groupName, initial }: { groupId: number; groupName?: string; initial: ServiceZone[] }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [zones, setZones] = useState<DraftZone[]>(() => initial.map(draftFrom));
  const [dirty, setDirty] = useState(false);

  const { data: heroResult, isLoading: heroesLoading } = useQuery({
    queryKey: ["catalog", "zone-heroes"],
    queryFn: listZoneHeroOptions,
    staleTime: 5 * 60_000,
  });
  const heroOptions = useMemo(
    () =>
      (heroResult ?? []).map((h) => ({
        value: h.id,
        label: `${h.name ?? "Hero"} · ${h.phone}${h.hub ? ` · ${h.hub.name}` : h.city ? ` · ${h.city.name}` : ""}`,
      })),
    [heroResult],
  );

  const update = (key: string, patch: Partial<DraftZone>) => {
    setZones((list) => list.map((z) => (z.key === key ? { ...z, ...patch } : z)));
    setDirty(true);
  };
  const add = () => {
    setZones((list) => [
      ...list,
      {
        key: newKey("new"),
        name: "",
        circles: [{ key: newKey("c"), latitude: null, longitude: null, radiusKm: 3 }],
        isActive: true,
        heroIds: [],
      },
    ]);
    setDirty(true);
  };
  const remove = (key: string) => {
    setZones((list) => list.filter((z) => z.key !== key));
    setDirty(true);
  };

  const problems = zones.flatMap((z, i) => {
    const label = z.name.trim() || `Zone ${i + 1}`;
    const out: string[] = [];
    if (!z.name.trim()) out.push(`${label}: name it`);
    z.circles.forEach((c, ci) => {
      const where = z.circles.length > 1 ? `${label}, circle ${ci + 1}` : label;
      if (c.latitude == null || c.longitude == null) out.push(`${where}: place it on the map`);
      if (c.radiusKm == null || c.radiusKm < 0.1 || c.radiusKm > 50) out.push(`${where}: radius 0.1–50 km`);
    });
    return out;
  });

  const save = useMutation({
    mutationFn: () =>
      saveGroupZones(
        groupId,
        zones.map((z) => {
          const [own, ...more] = z.circles;
          return {
            id: z.id,
            name: z.name.trim(),
            latitude: own.latitude!,
            longitude: own.longitude!,
            radiusMeters: Math.round((own.radiusKm ?? 0) * 1000),
            isActive: z.isActive,
            heroIds: z.heroIds,
            areas: more.map((c) => ({
              latitude: c.latitude!,
              longitude: c.longitude!,
              radiusMeters: Math.round((c.radiusKm ?? 0) * 1000),
            })),
          };
        }),
      ),
    onSuccess: () => {
      void message.success("Zones saved");
      setDirty(false);
      void qc.invalidateQueries({ queryKey: ["group-zones", groupId] });
      void qc.invalidateQueries({ queryKey: ["cap-zone-daily"] });
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save the zones")),
  });

  const activeCount = zones.filter((z) => z.isActive).length;

  return (
    <Space orientation="vertical" size={12} style={{ width: "100%" }}>
      <Alert
        type={activeCount > 0 ? "warning" : "info"}
        showIcon
        title={
          activeCount > 0
            ? `${groupName ?? "This group"} is sold only inside these zones`
            : `${groupName ?? "This group"} uses the hubs' areas`
        }
        description={
          activeCount > 0
            ? "Every service in this group: a customer gets slots only inside an active zone's circles, and only from that zone's heroes. A zone with no hero shows no slots. Bookings are offered only to the zone's heroes. Capacity Planning can set how many of them work each shift."
            : "Add a zone to sell this group only within chosen circles, by chosen heroes. Zones apply to every service in the group and override the hubs' geography radius for it."
        }
      />

      {zones.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No zones yet" />
      ) : (
        zones.map((zone, index) => (
          <ZoneCard
            key={zone.key}
            zone={zone}
            index={index}
            heroOptions={heroOptions}
            heroesLoading={heroesLoading}
            onChange={(patch) => update(zone.key, patch)}
            onRemove={() => remove(zone.key)}
          />
        ))
      )}

      {problems.length > 0 && dirty ? (
        <Alert type="error" showIcon title="Fix these before saving" description={problems.join(" · ")} />
      ) : null}

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
        <Button icon={<PlusOutlined />} onClick={add}>Add zone</Button>
        <Button
          type="primary"
          icon={<SaveOutlined />}
          disabled={!dirty || problems.length > 0}
          loading={save.isPending}
          onClick={() => save.mutate()}
        >
          Save zones
        </Button>
      </div>
    </Space>
  );
}

function ZoneCard({
  zone,
  index,
  heroOptions,
  heroesLoading,
  onChange,
  onRemove,
}: {
  zone: DraftZone;
  index: number;
  heroOptions: { value: number; label: string }[];
  heroesLoading: boolean;
  onChange: (patch: Partial<DraftZone>) => void;
  onRemove: () => void;
}) {
  // Which circle a click on the map places.
  const [active, setActive] = useState(0);
  const activeIndex = Math.min(active, zone.circles.length - 1);

  const setCircle = (ci: number, patch: Partial<DraftCircle>) =>
    onChange({ circles: zone.circles.map((c, i) => (i === ci ? { ...c, ...patch } : c)) });

  const addCircle = () => {
    // Starts beside the circle being placed, smaller, ready to be moved.
    const from = zone.circles[activeIndex];
    onChange({
      circles: [
        ...zone.circles,
        { key: newKey("c"), latitude: from?.latitude ?? null, longitude: from?.longitude ?? null, radiusKm: 1 },
      ],
    });
    setActive(zone.circles.length);
  };

  const removeCircle = (ci: number) => {
    if (zone.circles.length <= 1) return;
    onChange({ circles: zone.circles.filter((_, i) => i !== ci) });
    setActive((a) => (a >= ci && a > 0 ? a - 1 : a));
  };

  return (
    <Card
      size="small"
      title={
        <Space wrap>
          <AimOutlined />
          <Text strong>{zone.name.trim() || `Zone ${index + 1}`}</Text>
          <Tag style={{ marginInlineEnd: 0 }}>{zone.circles.length} circle{zone.circles.length === 1 ? "" : "s"}</Tag>
          {!zone.isActive ? <Tag>Paused</Tag> : null}
          {zone.heroIds.length === 0 ? (
            <Tag color="red">No hero — no slots</Tag>
          ) : (
            <Tag icon={<TeamOutlined />} color="purple">{zone.heroIds.length} hero{zone.heroIds.length === 1 ? "" : "es"}</Tag>
          )}
        </Space>
      }
      extra={
        <Space size={8}>
          <Text type="secondary" style={{ fontSize: 12 }}>Active</Text>
          <Switch size="small" checked={zone.isActive} onChange={(v) => onChange({ isActive: v })} />
          <Popconfirm
            title="Remove this zone?"
            description="Its Capacity Planning counts go with it once saved."
            okText="Remove"
            okButtonProps={{ danger: true }}
            onConfirm={onRemove}
          >
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      }
    >
      <div className="svc-zone-grid">
        <div className="svc-zone-fields">
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>Zone name</Text>
            <Input
              value={zone.name}
              maxLength={100}
              placeholder="e.g. Kankarbagh"
              onChange={(e) => onChange({ name: e.target.value })}
            />
          </div>

          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Circles — the zone covers all of them together
            </Text>
            <div className="svc-circle-list">
              {zone.circles.map((circle, ci) => (
                <div
                  key={circle.key}
                  className={`svc-circle${ci === activeIndex ? " is-on" : ""}`}
                  onClick={() => setActive(ci)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => { if (e.key === "Enter") setActive(ci); }}
                >
                  <span className="svc-circle-no">{ci + 1}</span>
                  <InputNumber
                    size="small"
                    value={circle.radiusKm}
                    min={0.1}
                    max={50}
                    step={0.5}
                    precision={1}
                    suffix="km"
                    style={{ width: 110 }}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(v) => setCircle(ci, { radiusKm: v == null ? null : Number(v) })}
                  />
                  <Text type={circle.latitude == null ? "warning" : "secondary"} style={{ fontSize: 11, flex: 1, minWidth: 0 }}>
                    {circle.latitude == null || circle.longitude == null
                      ? "Not placed"
                      : `${circle.latitude.toFixed(4)}, ${circle.longitude.toFixed(4)}`}
                  </Text>
                  {ci === activeIndex ? <Tag color="purple" style={{ marginInlineEnd: 0 }}>Placing</Tag> : null}
                  {zone.circles.length > 1 ? (
                    <Tooltip title="Remove this circle">
                      <Button
                        size="small"
                        type="text"
                        danger
                        icon={<CloseOutlined />}
                        onClick={(e) => { e.stopPropagation(); removeCircle(ci); }}
                      />
                    </Tooltip>
                  ) : null}
                </div>
              ))}
            </div>
            <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={addCircle} style={{ marginTop: 6 }}>
              Add circle
            </Button>
          </div>

          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>Heroes who work this zone</Text>
            <Select
              mode="multiple"
              allowClear
              showSearch
              loading={heroesLoading}
              optionFilterProp="label"
              placeholder="Choose heroes"
              value={zone.heroIds}
              options={heroOptions}
              onChange={(ids: number[]) => onChange({ heroIds: ids })}
              style={{ width: "100%" }}
              maxTagCount="responsive"
            />
          </div>
        </div>
        <div>
          <ZoneCirclesMap
            circles={zone.circles.map((c) => ({
              latitude: c.latitude,
              longitude: c.longitude,
              radiusMeters: c.radiusKm ? c.radiusKm * 1000 : null,
            }))}
            activeIndex={activeIndex}
            onSelect={setActive}
            onMove={(ci, latitude, longitude) => setCircle(ci, { latitude, longitude })}
          />
        </div>
      </div>
    </Card>
  );
}
