"use client";

import { useQuery } from "@tanstack/react-query";
import { Button, Card, DatePicker, Select, Space } from "antd";
import dayjs from "dayjs";
import { appAnalyticsService } from "../services/app-analytics-service";
import { addDays, defaultFilters, istDayKey, sameFilters, type AnalyticsFilterState } from "../lib/filters";

const { RangePicker } = DatePicker;
const FORMAT = "YYYY-MM-DD";

type Range = [dayjs.Dayjs, dayjs.Dayjs];

/**
 * Quick ranges, worked out from today in India when the picker renders (a tab
 * left open past midnight must not offer yesterday as "Today"). The API
 * answers for at most 366 days, so there is no "all time".
 */
function presets(): { label: string; value: Range }[] {
  const today = istDayKey();
  const day = (key: string) => dayjs(key, FORMAT);
  const monthStart = `${today.slice(0, 7)}-01`;
  const lastMonthEnd = addDays(monthStart, -1);
  return [
    { label: "Today", value: [day(today), day(today)] },
    { label: "Yesterday", value: [day(addDays(today, -1)), day(addDays(today, -1))] },
    { label: "Last 7 days", value: [day(addDays(today, -6)), day(today)] },
    { label: "Last 30 days", value: [day(addDays(today, -29)), day(today)] },
    { label: "This month", value: [day(monthStart), day(today)] },
    { label: "Last month", value: [day(`${lastMonthEnd.slice(0, 7)}-01`), day(lastMonthEnd)] },
    { label: "Last 90 days", value: [day(addDays(today, -89)), day(today)] },
  ];
}

const PLATFORM_LABELS: Record<string, string> = { ANDROID: "Android", IOS: "iOS", WEB: "Website" };

interface Props {
  filters: AnalyticsFilterState;
  onChange: (patch: Partial<AnalyticsFilterState>) => void;
  /** The tabs that read a single customer's history have no use for the segment filters. */
  hideSegments?: boolean;
}

export function AnalyticsFilterBar({ filters, onChange, hideSegments }: Props) {
  // The versions and platforms the apps have actually reported lately. If the list cannot be
  // read, the filters still work: the platform list falls back to the three known ones, and the
  // version box keeps whatever the link asked for.
  const options = useQuery({
    queryKey: ["app-analytics", "filter-options"],
    queryFn: appAnalyticsService.filterOptions,
    staleTime: 5 * 60_000,
  });
  const platforms = options.data?.platforms.length ? options.data.platforms : ["ANDROID", "IOS", "WEB"];
  const versions = options.data?.appVersions ?? [];
  // A version in a pasted link that is not in the list (older than 90 days) is still shown, so it can be seen and cleared.
  const versionOptions = filters.appVersion && !versions.includes(filters.appVersion) ? [filters.appVersion, ...versions] : versions;

  const defaults = defaultFilters();

  return (
    <Card size="small" style={{ marginBottom: 16 }}>
      <Space wrap size={[12, 8]}>
        <RangePicker
          value={[dayjs(filters.from, FORMAT), dayjs(filters.to, FORMAT)]}
          allowClear={false}
          format="DD MMM YYYY"
          presets={presets()}
          disabledDate={(date) => date.format(FORMAT) > istDayKey()}
          onChange={(dates) => {
            if (dates?.[0] && dates?.[1]) onChange({ from: dates[0].format(FORMAT), to: dates[1].format(FORMAT) });
          }}
        />
        {!hideSegments && (
          <>
            <Select
              value={filters.platform ?? ""}
              style={{ width: 130 }}
              onChange={(value) => onChange({ platform: value ? (value as AnalyticsFilterState["platform"]) : null })}
              options={[
                { value: "", label: "All platforms" },
                ...platforms.map((platform) => ({ value: platform, label: PLATFORM_LABELS[platform] ?? platform })),
              ]}
            />
            <Select
              value={filters.appVersion ?? ""}
              style={{ width: 170 }}
              loading={options.isLoading}
              showSearch
              onChange={(value) => onChange({ appVersion: value || null })}
              options={[{ value: "", label: "All app versions" }, ...versionOptions.map((version) => ({ value: version, label: version }))]}
            />
            <Select
              value={filters.userType ?? ""}
              style={{ width: 150 }}
              onChange={(value) => onChange({ userType: value ? (value as AnalyticsFilterState["userType"]) : null })}
              options={[
                { value: "", label: "New + returning" },
                { value: "new", label: "New users" },
                { value: "returning", label: "Returning users" },
              ]}
            />
            <Select
              value={filters.authState ?? ""}
              style={{ width: 160 }}
              onChange={(value) => onChange({ authState: value ? (value as AnalyticsFilterState["authState"]) : null })}
              options={[
                { value: "", label: "Logged in + anonymous" },
                { value: "logged_in", label: "Logged in" },
                { value: "anonymous", label: "Anonymous" },
              ]}
            />
          </>
        )}
        {!sameFilters(filters, defaults) && (
          <Button type="link" onClick={() => onChange({ ...defaults })}>Reset</Button>
        )}
      </Space>
    </Card>
  );
}
