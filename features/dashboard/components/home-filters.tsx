"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, DatePicker, Segmented, Select } from "antd";
import dayjs from "dayjs";
import { listHeroCities, listHeroStates } from "@/features/heroes/services/heroes-service";
import {
  HOME_PRESETS,
  MAX_HOME_RANGE_DAYS,
  loadHomeHubs,
  presetRange,
  type HomePreset,
} from "../services/dashboard-service";

export interface HomeFilterValue {
  preset: HomePreset;
  from: string;
  to: string;
  stateId?: number;
  hubId?: number;
}

/**
 * Home's filters: a quick range, any calendar range, and a state and hub.
 *
 * The state and hub lists come from the server already limited to the viewer's
 * regions, so a regional manager only ever sees their own to pick from — and
 * the server checks the pick again, so this list is a convenience, not the lock.
 */
export function HomeFilters({ value, onChange }: { value: HomeFilterValue; onChange: (next: HomeFilterValue) => void }) {
  const { message } = App.useApp();

  const states = useQuery({ queryKey: ["home", "filters", "states"], queryFn: listHeroStates, staleTime: 10 * 60_000 });
  const hubs = useQuery({ queryKey: ["home", "filters", "hubs"], queryFn: loadHomeHubs, staleTime: 10 * 60_000 });
  const cities = useQuery({
    queryKey: ["home", "filters", "cities", value.stateId],
    queryFn: () => listHeroCities(value.stateId!),
    enabled: Boolean(value.stateId),
    staleTime: 10 * 60_000,
  });

  // With a state picked, only that state's hubs.
  const hubOptions = useMemo(() => {
    const inState = value.stateId ? new Set((cities.data ?? []).map((city) => city.id)) : null;
    return (hubs.data ?? [])
      .filter((hub) => !inState || inState.has(hub.cityId))
      .map((hub) => ({ value: hub.id, label: hub.name }));
  }, [cities.data, hubs.data, value.stateId]);

  return (
    <div className="jf-home-filters">
      <Segmented<HomePreset>
        value={value.preset}
        options={HOME_PRESETS}
        onChange={(preset) => {
          if (preset === "custom") return;
          onChange({ ...value, preset, ...presetRange(preset) });
        }}
      />
      <DatePicker.RangePicker
        classNames={{ popup: { root: "jf-desk-popup jf-home-calendar" } }}
        allowClear={false}
        format="D MMM YYYY"
        value={[dayjs(value.from), dayjs(value.to)]}
        disabledDate={(day) => day.isAfter(dayjs(), "day")}
        onChange={(dates) => {
          const [start, end] = dates ?? [];
          if (!start || !end) return;
          if (end.diff(start, "day") + 1 > MAX_HOME_RANGE_DAYS) {
            void message.warning(`Pick at most ${MAX_HOME_RANGE_DAYS} days`);
            return;
          }
          onChange({ ...value, preset: "custom", from: start.format("YYYY-MM-DD"), to: end.format("YYYY-MM-DD") });
        }}
      />
      <Select
        allowClear
        placeholder="All states"
        aria-label="State"
        classNames={{ popup: { root: "jf-desk-popup" } }}
        loading={states.isLoading}
        value={value.stateId}
        options={(states.data ?? []).map((state) => ({ value: state.id, label: state.name }))}
        // A hub belongs to one state, so a new state clears the hub.
        onChange={(stateId?: number) => onChange({ ...value, stateId, hubId: undefined })}
      />
      <Select
        allowClear
        showSearch={{ optionFilterProp: "label" }}
        placeholder="All hubs"
        aria-label="Hub"
        classNames={{ popup: { root: "jf-desk-popup" } }}
        loading={hubs.isLoading || cities.isLoading}
        value={value.hubId}
        options={hubOptions}
        onChange={(hubId?: number) => onChange({ ...value, hubId })}
      />
    </div>
  );
}
