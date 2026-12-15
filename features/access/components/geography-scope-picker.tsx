"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { TreeSelect } from "antd";
import { getAccessGeography } from "../services/access-service";

export interface RegionSelection {
  stateIds: number[];
  cityIds: number[];
  hubIds: number[];
}

export const EMPTY_REGIONS: RegionSelection = { stateIds: [], cityIds: [], hubIds: [] };

export function regionCount(value: RegionSelection): number {
  return value.stateIds.length + value.cityIds.length + value.hubIds.length;
}

/**
 * States → cities → hubs, ticked at any level. Ticking a whole state keeps
 * the state (so a city added to it later is covered); ticking a whole city
 * keeps the city; otherwise the hubs themselves.
 */
export function GeographyScopePicker({
  value,
  onChange,
  disabled,
}: {
  value: RegionSelection;
  onChange: (next: RegionSelection) => void;
  disabled?: boolean;
}) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["access", "geography"],
    queryFn: getAccessGeography,
    staleTime: 5 * 60_000,
  });

  const treeData = useMemo(
    () =>
      data.map((state) => ({
        value: `state:${state.id}`,
        title: state.isActive ? state.name : `${state.name} (inactive)`,
        children: state.cities.map((city) => ({
          value: `city:${city.id}`,
          title: city.isActive ? city.name : `${city.name} (inactive)`,
          children: city.hubs.map((hub) => ({
            value: `hub:${hub.id}`,
            title: hub.isActive ? hub.name : `${hub.name} (inactive)`,
          })),
        })),
      })),
    [data],
  );

  const selected = [
    ...value.stateIds.map((id) => `state:${id}`),
    ...value.cityIds.map((id) => `city:${id}`),
    ...value.hubIds.map((id) => `hub:${id}`),
  ];

  const handleChange = (keys: string[]) => {
    const next: RegionSelection = { stateIds: [], cityIds: [], hubIds: [] };
    for (const key of keys) {
      const [kind, raw] = String(key).split(":");
      const id = Number(raw);
      if (!Number.isInteger(id)) continue;
      if (kind === "state") next.stateIds.push(id);
      else if (kind === "city") next.cityIds.push(id);
      else if (kind === "hub") next.hubIds.push(id);
    }
    onChange(next);
  };

  return (
    <TreeSelect
      treeData={treeData}
      value={selected}
      onChange={handleChange}
      treeCheckable
      showCheckedStrategy={TreeSelect.SHOW_PARENT}
      placeholder="Choose states, cities or hubs"
      maxTagCount="responsive"
      showSearch
      treeNodeFilterProp="title"
      allowClear
      loading={isLoading}
      disabled={disabled}
      listHeight={360}
      style={{ width: "100%" }}
    />
  );
}
