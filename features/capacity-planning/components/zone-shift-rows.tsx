"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, InputNumber, Tooltip } from "antd";
import { AimOutlined } from "@ant-design/icons";
import { listZoneDaily, setZoneDaily } from "../services/capacity-planning-service";

/**
 * Under a shift, one row per service-group zone the capacity group sells:
 * how many of the zone's heroes work that shift each day. A blank day sells
 * every eligible hero of the zone; a number caps it. Heroes are assigned to a
 * zone in Services → edit a service → Service zones.
 */
export function ZoneShiftRows({
  groupId,
  workScheduleId,
  weekDates,
  todayStr,
  fromDate,
  toDate,
  shiftSells,
}: {
  groupId: number;
  workScheduleId: number;
  /** The services this shift sells; empty means every service of the group. */
  shiftSells: number[];
  weekDates: string[];
  todayStr: string;
  fromDate: string;
  toDate: string;
}) {
  const { data } = useQuery({
    queryKey: ["cap-zone-daily", groupId, fromDate, toDate],
    queryFn: () => listZoneDaily(groupId, fromDate, toDate),
    staleTime: 15_000,
  });
  if (!data || data.zones.length === 0) return null;
  // A zone is staffed on a shift only if the shift sells one of its services:
  // a day shift that does not sell car cleaning has no car-cleaning zone.
  const zones = data.zones.filter((zone) => {
    const ids = zone.serviceIds ?? [];
    return shiftSells.length === 0 ? ids.length > 0 : ids.some((id) => shiftSells.includes(id));
  });
  if (zones.length === 0) return null;

  const typed = new Map(
    data.counts
      .filter((c) => c.workScheduleId === workScheduleId)
      .map((c) => [`${c.zoneId}:${c.date}`, c.heroCount]),
  );

  return (
    <>
      {zones.map((zone) => (
        <tr key={`z-${zone.id}-${workScheduleId}`} className="cp-shift-row cp-zone-row">
          <td className="cp-td-first">
            <div className="cp-zone">
              <AimOutlined />
              <div style={{ minWidth: 0 }}>
                <div className="cp-zone-name">{zone.name}</div>
                <div className="cp-shift-time">
                  {zone.serviceGroup.name} · {(zone.radiusMeters / 1000).toFixed(1)} km
                  {zone.extraCircles ? ` +${zone.extraCircles} circle${zone.extraCircles === 1 ? "" : "s"}` : ""} ·{" "}
                  {zone.heroCount === 0 ? <span className="cp-warn">no heroes — no slots</span> : `${zone.heroCount} hero${zone.heroCount === 1 ? "" : "es"}`}
                </div>
              </div>
            </div>
          </td>
          {weekDates.map((date) => (
            <td key={date} className={`cp-td${date === todayStr ? " cp-td--today" : ""}`}>
              <ZoneCell
                zoneId={zone.id}
                groupId={groupId}
                workScheduleId={workScheduleId}
                date={date}
                value={typed.get(`${zone.id}:${date}`) ?? null}
                heroCount={zone.heroCount}
                isPast={date < todayStr}
              />
            </td>
          ))}
          <td className="cp-td cp-td--total" />
        </tr>
      ))}
    </>
  );
}

function ZoneCell({
  zoneId, groupId, workScheduleId, date, value, heroCount, isPast,
}: {
  zoneId: number; groupId: number; workScheduleId: number; date: string;
  value: number | null; heroCount: number; isPast: boolean;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<number | null>(null);

  const save = useMutation({
    mutationFn: (heroCount: number | null) => setZoneDaily({ zoneId, date, workScheduleId, heroCount }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["cap-zone-daily", groupId] });
      setEditing(false);
    },
    onError: () => void message.error("Could not save the zone count"),
  });

  const commit = () => {
    if (draft !== value) save.mutate(draft);
    else setEditing(false);
  };

  if (editing) {
    return (
      <div className="cp-cell cp-cell--editing">
        <InputNumber
          autoFocus
          min={0}
          max={heroCount || 999}
          value={draft}
          placeholder="all"
          onChange={(v) => setDraft(v == null ? null : Number(v))}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
          size="small"
          controls={false}
          className="cp-cell-input"
        />
      </div>
    );
  }

  const tip = isPast
    ? "Past day"
    : value == null
      ? `All ${heroCount} of the zone's heroes sell this shift. Click to cap it; leave blank for all.`
      : `${value} of the zone's ${heroCount} heroes sell this shift. Click to change; clear it for all.`;

  return (
    <Tooltip title={tip} mouseEnterDelay={0.5}>
      <button
        type="button"
        disabled={isPast}
        className={["cp-cell", value == null ? "cp-cell--plan cp-zone-all" : "cp-cell--plan", isPast ? "cp-cell--past" : "", save.isPending ? "cp-cell--saving" : ""].filter(Boolean).join(" ")}
        onClick={() => { setDraft(value); setEditing(true); }}
      >
        {value == null ? <span className="cp-cell-of">all {heroCount}</span> : <span className="cp-cell-num">{value}</span>}
      </button>
    </Tooltip>
  );
}
