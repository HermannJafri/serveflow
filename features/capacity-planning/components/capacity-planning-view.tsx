"use client";

import { ZoneShiftRows } from "./zone-shift-rows";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  DatePicker,
  Dropdown,
  InputNumber,
  Popconfirm,
  Popover,
  Select,
  Skeleton,
  Tooltip,
  Typography,
} from "antd";
import {
  CalendarOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  GlobalOutlined,
  LeftOutlined,
  MoreOutlined,
  PlusOutlined,
  RightOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import {
  deleteCapacityGroup,
  getCapacityGroupOptions,
  listCapacityGroupDaily,
  listCapacityGroups,
  upsertCapacityGroupDaily,
} from "../services/capacity-planning-service";
import { GroupEditorPage } from "./group-editor-page";
import type { CapacityGroup, CapacityGroupDaily, CapacityGroupOptions, CapacityWorkSchedule } from "../types";

const { Text } = Typography;

// ── Helpers ────────────────────────────────────────────────────────────────────

const mondayOf = (date: Dayjs) => date.startOf("day").subtract((date.day() + 6) % 7, "day");

function buildWeekDates(startDate: Dayjs): string[] {
  return Array.from({ length: 7 }, (_, i) => startDate.add(i, "day").format("YYYY-MM-DD"));
}

function formatTime(value: string) {
  const [h, m] = value.split(":").map(Number);
  const suffix = (h ?? 0) >= 12 ? "pm" : "am";
  return `${(h ?? 0) % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${suffix}`;
}

// Every hero shift that reaches this hub: its own, its state's and the global
// ones, together. It used to be either/or — one hub shift hid every global
// shift — so a hub with a single shift of its own could pick nothing else.
// Shifts the group already uses stay listed so they can still be taken off.
function getShiftsForHub(
  schedules: CapacityWorkSchedule[],
  hubId: number | null,
  stateId: number | null,
  inUse: CapacityWorkSchedule[] = [],
): CapacityWorkSchedule[] {
  if (!hubId) return [];
  const rank = (s: CapacityWorkSchedule) => (s.scope === "HUB" ? 0 : s.scope === "STATE" ? 1 : 2);
  const reaches = (s: CapacityWorkSchedule) =>
    s.scope === "GLOBAL"
    || (s.scope === "HUB" && s.hubId === hubId)
    || (s.scope === "STATE" && stateId != null && s.stateId === stateId);
  const byId = new Map<number, CapacityWorkSchedule>();
  for (const s of [...schedules.filter((s) => s.shiftEnd > s.shiftStart && reaches(s)), ...inUse]) {
    if (!byId.has(s.id)) byId.set(s.id, s);
  }
  return [...byId.values()].sort((a, b) => rank(a) - rank(b) || a.shiftStart.localeCompare(b.shiftStart));
}

const key = (groupId: number, shiftId: number, date: string) => `${groupId}:${shiftId}:${date}`;

// ── Cell ──────────────────────────────────────────────────────────────────────

interface CellProps {
  groupId: number;
  workScheduleId: number;
  dateStr: string;
  planned: number;
  isToday: boolean;
  isPast: boolean;
  hubId: number;
  /** Heroes punched in on this shift: today once it has started, or on a day already over. Null otherwise. */
  live: number | null;
}

/**
 * One shift on one day: how many heroes are planned, and once the shift is
 * running, how many actually turned up against that. Click to change the plan;
 * Enter saves, Escape cancels. A day in the past is read only.
 */
function Cell({ groupId, workScheduleId, dateStr, planned, isToday, isPast, hubId, live }: CellProps) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<number | null>(null);

  const save = useMutation({
    mutationFn: (heroCount: number) => upsertCapacityGroupDaily(groupId, { capacityDate: dateStr, workScheduleId, heroCount }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["cap-daily", hubId] });
      setEditing(false);
      setDraft(null);
    },
    onError: () => void message.error("Could not save"),
  });

  const commit = () => {
    if (draft !== null && draft !== planned) save.mutate(draft);
    else { setEditing(false); setDraft(null); }
  };

  if (editing) {
    return (
      <div className="cp-cell cp-cell--editing">
        <InputNumber
          autoFocus
          min={0}
          max={999}
          value={draft ?? planned}
          onChange={(v) => setDraft(v ?? 0)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            if (e.key === "Escape") { setEditing(false); setDraft(null); }
          }}
          size="small"
          controls={false}
          className="cp-cell-input"
        />
      </div>
    );
  }

  // A day with nothing planned and nobody in stays a plain dash.
  const running = live != null && (!isPast || planned > 0 || live > 0);
  // Live (or, for a past day, what came) against plan: enough, short, or nobody.
  const tone = running ? (live >= planned && live > 0 ? "ok" : live === 0 ? "none" : "short") : planned === 0 && !isPast ? "gap" : "plan";
  const tip = running
    ? isPast
      ? `${live} came of ${planned} planned · past day`
      : `${live} punched in of ${planned} planned`
    : isPast
      ? `${planned} planned · past day`
      : planned === 0
        ? "No heroes planned: customers cannot book this shift. Click to set."
        : `${planned} hero${planned === 1 ? "" : "es"} planned · click to change`;

  return (
    <Tooltip title={tip} mouseEnterDelay={0.5}>
      <button
        type="button"
        disabled={isPast}
        className={["cp-cell", `cp-cell--${tone}`, isToday ? "cp-cell--today" : "", isPast ? "cp-cell--past" : "", save.isPending ? "cp-cell--saving" : ""].filter(Boolean).join(" ")}
        onClick={() => { setDraft(planned); setEditing(true); }}
      >
        {running ? (
          <>
            <span className="cp-cell-num">{live}</span>
            <span className="cp-cell-of">/ {planned}</span>
          </>
        ) : planned > 0 ? (
          <span className="cp-cell-num">{planned}</span>
        ) : isPast ? (
          <span className="cp-cell-dash">—</span>
        ) : (
          <span className="cp-cell-add"><PlusOutlined /></span>
        )}
      </button>
    </Tooltip>
  );
}

// ── Fill a row ────────────────────────────────────────────────────────────────

/** Set the same number on every remaining day of the week for one shift. */
function FillRow({ onFill, busy }: { onFill: (count: number) => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<number>(1);
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      title="Fill the rest of the week"
      content={
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <InputNumber min={0} max={999} value={count} onChange={(v) => setCount(v ?? 0)} style={{ width: 90 }} addonAfter="heroes" />
          <Button type="primary" loading={busy} onClick={() => { onFill(count); setOpen(false); }}>Apply</Button>
        </div>
      }
    >
      <Tooltip title="Same count on every day left this week">
        <Button size="small" type="text" icon={<ThunderboltOutlined />} className="cp-fill-btn" />
      </Tooltip>
    </Popover>
  );
}

// ── Main view ─────────────────────────────────────────────────────────────────

/**
 * Capacity planning: for one hub and one week, how many heroes each group of
 * services has on each shift. A slot is sold to customers only where the count
 * is above zero, so the gaps matter as much as the numbers. From the moment a
 * shift starts today, its cell shows who actually punched in against the plan.
 */
export function CapacityPlanningView() {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const today = dayjs();
  const todayStr = today.format("YYYY-MM-DD");

  const [weekStart, setWeekStart] = useState<Dayjs>(() => mondayOf(today));
  const [selectedHubId, setSelectedHubId] = useState<number | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<CapacityGroup | null>(null);

  const weekDates = useMemo(() => buildWeekDates(weekStart), [weekStart]);
  const fromDate = weekDates[0]!;
  const toDate = weekDates[6]!;
  const isThisWeek = weekStart.isSame(mondayOf(today), "day");

  const { data: options, isLoading: loadingOptions } = useQuery<CapacityGroupOptions>({
    queryKey: ["cap-options"],
    queryFn: getCapacityGroupOptions,
    staleTime: 5 * 60_000,
  });
  const hubId = selectedHubId ?? options?.hubs[0]?.id ?? null;

  const { data: groups = [], isLoading: loadingGroups } = useQuery<CapacityGroup[]>({
    queryKey: ["cap-groups", hubId],
    queryFn: () => listCapacityGroups(hubId!),
    enabled: hubId !== null,
    staleTime: 30_000,
  });

  const { data: daily } = useQuery({
    queryKey: ["cap-daily", hubId, fromDate, toDate],
    queryFn: () => listCapacityGroupDaily(hubId!, fromDate, toDate),
    enabled: hubId !== null,
    staleTime: 15_000,
    // Today's figure is people arriving, so it moves through the morning.
    refetchInterval: 60_000,
  });
  const dailyRows: CapacityGroupDaily[] = useMemo(() => daily?.daily ?? [], [daily]);
  const lookup = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of dailyRows) map.set(key(row.groupId, row.workScheduleId, dayjs(row.capacityDate).format("YYYY-MM-DD")), row.heroCount);
    return map;
  }, [dailyRows]);
  const liveToday = daily?.liveToday ?? {};
  const liveDate = daily?.liveDate ?? null;
  const attendedByDate = daily?.attendedByDate ?? {};
  // Today: heroes on shift right now. A day already over: heroes who came.
  const liveFor = (shiftId: number, date: string) =>
    date === liveDate
      ? liveToday[String(shiftId)] ?? null
      : attendedByDate[date]?.[String(shiftId)] ?? null;

  const hubOptions = useMemo(
    () => (options?.hubs ?? []).map((h) => ({ value: h.id, label: `${h.name} — ${h.city.name}` })),
    [options],
  );

  // ── The week in numbers ──
  const cells = groups.flatMap((group) =>
    group.schedules.map((s) => s.workSchedule).flatMap((shift) =>
      weekDates.map((date) => ({ group, shift, date, planned: lookup.get(key(group.id, shift.id, date)) ?? 0 }))));
  const plannedWeek = cells.reduce((sum, c) => sum + c.planned, 0);
  const gapsAhead = cells.filter((c) => c.date >= todayStr && c.planned === 0).length;
  const todayCells = cells.filter((c) => c.date === todayStr);
  const plannedToday = todayCells.reduce((sum, c) => sum + c.planned, 0);
  const liveShiftIds = new Set(todayCells.map((c) => c.shift.id));
  const onShiftToday = liveDate === todayStr ? [...liveShiftIds].reduce((sum, id) => sum + (liveToday[String(id)] ?? 0), 0) : null;
  const dayTotal = (date: string) => cells.filter((c) => c.date === date).reduce((sum, c) => sum + c.planned, 0);

  // ── Actions ──
  const refresh = () => void qc.invalidateQueries({ queryKey: ["cap-daily", hubId] });
  const deleteGroup = useMutation({
    mutationFn: (id: number) => deleteCapacityGroup(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["cap-groups", hubId] }); void message.success("Group deleted"); },
    onError: () => void message.error("Could not delete the group"),
  });

  const fillRow = useMutation({
    mutationFn: async ({ group, shift, count }: { group: CapacityGroup; shift: CapacityWorkSchedule; count: number }) => {
      const days = weekDates.filter((date) => date >= todayStr);
      await Promise.all(days.map((date) => upsertCapacityGroupDaily(group.id, { capacityDate: date, workScheduleId: shift.id, heroCount: count })));
      return days.length;
    },
    onSuccess: (days) => { void message.success(`Set for ${days} day${days === 1 ? "" : "s"}`); refresh(); },
    onError: () => void message.error("Could not fill the week"),
  });

  // Last week's plan, moved forward seven days, for the days not yet gone.
  const copyLastWeek = useMutation({
    mutationFn: async () => {
      const prevFrom = weekStart.subtract(7, "day").format("YYYY-MM-DD");
      const prevTo = weekStart.subtract(1, "day").format("YYYY-MM-DD");
      const previous = await listCapacityGroupDaily(hubId!, prevFrom, prevTo);
      const live = new Set(groups.flatMap((g) => g.schedules.map((s) => `${g.id}:${s.workSchedule.id}`)));
      const writes = previous.daily
        .map((row) => ({ row, date: dayjs(row.capacityDate).add(7, "day").format("YYYY-MM-DD") }))
        .filter(({ row, date }) => date >= todayStr && live.has(`${row.groupId}:${row.workScheduleId}`));
      for (let i = 0; i < writes.length; i += 10) {
        await Promise.all(writes.slice(i, i + 10).map(({ row, date }) =>
          upsertCapacityGroupDaily(row.groupId, { capacityDate: date, workScheduleId: row.workScheduleId, heroCount: row.heroCount })));
      }
      return writes.length;
    },
    onSuccess: (count) => {
      void message.success(count ? `Copied ${count} shift-day${count === 1 ? "" : "s"} from last week` : "Last week had nothing to copy for the days left");
      refresh();
    },
    onError: () => void message.error("Could not copy last week"),
  });

  const openEditor = (group: CapacityGroup | null) => { setEditingGroup(group); setEditorOpen(true); };

  // Creating or editing a group takes the whole page: the service list is as
  // long as the catalogue and needs the room.
  if (editorOpen && hubId) {
    return (
      <GroupEditorPage
        key={editingGroup?.id ?? "new"}
        hubId={hubId}
        hubLabel={hubOptions.find((h) => h.value === hubId)?.label}
        options={options}
        availableShifts={getShiftsForHub(
          options?.workSchedules ?? [],
          hubId,
          options?.hubs.find((h) => h.id === hubId)?.city.state.id ?? null,
          editingGroup?.schedules.map((s) => s.workSchedule),
        )}
        editing={editingGroup}
        onClose={() => { setEditorOpen(false); setEditingGroup(null); }}
        onSaved={() => {
          setEditorOpen(false);
          setEditingGroup(null);
          void qc.invalidateQueries({ queryKey: ["cap-groups", hubId] });
        }}
      />
    );
  }

  return (
    <div className="cp-root">
      {/* Header */}
      <div className="cp-header">
        <div className="cp-header-left">
          {loadingOptions ? (
            <Skeleton.Input active style={{ width: 240 }} />
          ) : (
            <Select
              placeholder="Choose a hub"
              options={hubOptions}
              value={hubId}
              onChange={setSelectedHubId}
              style={{ width: 260 }}
              showSearch
              optionFilterProp="label"
            />
          )}
          <div className="cp-week">
            <Button icon={<LeftOutlined />} onClick={() => setWeekStart((d) => d.subtract(7, "day"))} aria-label="Previous week" />
            <DatePicker
              picker="week"
              allowClear={false}
              value={weekStart}
              onChange={(value) => value && setWeekStart(mondayOf(value))}
              format={() => `${weekStart.format("D MMM")} – ${weekStart.add(6, "day").format("D MMM YYYY")}`}
              suffixIcon={<CalendarOutlined />}
              style={{ width: 210 }}
            />
            <Button icon={<RightOutlined />} onClick={() => setWeekStart((d) => d.add(7, "day"))} aria-label="Next week" />
            {!isThisWeek ? <Button onClick={() => setWeekStart(mondayOf(today))}>This week</Button> : null}
          </div>
        </div>
        {hubId ? (
          <div className="cp-header-right">
            <Popconfirm
              title="Copy last week's plan?"
              description="Last week's counts are set on the same weekdays this week, for days not yet gone. Counts already set this week are overwritten."
              okText="Copy"
              onConfirm={() => copyLastWeek.mutate()}
            >
              <Button icon={<CopyOutlined />} loading={copyLastWeek.isPending}>Copy last week</Button>
            </Popconfirm>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>Add group</Button>
          </div>
        ) : null}
      </div>

      {/* The week in numbers */}
      {hubId && groups.length > 0 ? (
        <div className="cp-kpis">
          <div className="cp-kpi" style={{ ["--cp-accent" as string]: "#7c3aed" }}>
            <span className="cp-kpi-icon"><TeamOutlined /></span>
            <div>
              <div className="cp-kpi-label">Hero-shifts planned this week</div>
              <div className="cp-kpi-value">{plannedWeek}</div>
            </div>
          </div>
          <div className="cp-kpi" style={{ ["--cp-accent" as string]: gapsAhead ? "#dc2626" : "#16a34a" }}>
            <span className="cp-kpi-icon"><WarningOutlined /></span>
            <div>
              <div className="cp-kpi-label">Gaps ahead (nothing to sell)</div>
              <div className="cp-kpi-value">{gapsAhead}</div>
            </div>
          </div>
          {weekDates.includes(todayStr) ? (
            <div className="cp-kpi" style={{ ["--cp-accent" as string]: "#0891b2" }}>
              <span className="cp-kpi-icon"><ThunderboltOutlined /></span>
              <div>
                <div className="cp-kpi-label">Today on shift</div>
                <div className="cp-kpi-value">
                  {onShiftToday ?? "—"}
                  <span className="cp-kpi-of"> / {plannedToday} planned</span>
                </div>
              </div>
            </div>
          ) : null}
          <div className="cp-kpi" style={{ ["--cp-accent" as string]: "#d97706" }}>
            <span className="cp-kpi-icon"><CalendarOutlined /></span>
            <div>
              <div className="cp-kpi-label">Groups · shifts</div>
              <div className="cp-kpi-value">
                {groups.length}
                <span className="cp-kpi-of"> · {groups.reduce((sum, g) => sum + g.schedules.length, 0)} shifts</span>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {!hubId ? (
        <div className="cp-empty">
          <TeamOutlined style={{ fontSize: 28 }} />
          <div>Choose a hub to plan its heroes.</div>
        </div>
      ) : loadingOptions || loadingGroups ? (
        <Skeleton active paragraph={{ rows: 8 }} />
      ) : groups.length === 0 ? (
        <div className="cp-empty">
          <TeamOutlined style={{ fontSize: 28 }} />
          <div style={{ fontWeight: 600 }}>No capacity groups for this hub yet</div>
          <Text type="secondary">A group is a set of services planned together, on the shifts you choose.</Text>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openEditor(null)}>Create the first group</Button>
        </div>
      ) : (
        <div className="cp-grid-wrap">
          <table className="cp-grid">
            <thead>
              <tr>
                <th className="cp-th cp-th--first">Group / shift</th>
                {weekDates.map((date) => {
                  const d = dayjs(date);
                  return (
                    <th key={date} className={`cp-th${date === todayStr ? " cp-th--today" : ""}${date < todayStr ? " cp-th--past" : ""}`}>
                      <div className="cp-th-day">{d.format("ddd")}</div>
                      <div className="cp-th-date">{d.format("D MMM")}</div>
                    </th>
                  );
                })}
                <th className="cp-th cp-th--total">Week</th>
              </tr>
            </thead>
            <tbody>
              {groups.map((group) => {
                const shifts = group.schedules.map((s) => s.workSchedule);
                const sellsByShift = new Map(group.schedules.map((s) => [s.workSchedule.id, s.services?.map((x) => x.serviceId) ?? []]));
                const services = group.services.map((s) => s.service.name);
                return [
                  <tr key={`g-${group.id}`} className="cp-group-row">
                    <td colSpan={weekDates.length + 2}>
                      <div className="cp-group">
                        <div style={{ minWidth: 0 }}>
                          <div className="cp-group-name">{group.name}</div>
                          <div className="cp-group-services">
                            {services.length === 0 ? (
                              <span className="cp-warn">No services yet — edit the group to add them</span>
                            ) : (
                              <>
                                {services.slice(0, 4).map((name) => <span key={name} className="cp-chip">{name}</span>)}
                                {services.length > 4 ? (
                                  <Tooltip title={services.slice(4).join(", ")}><span className="cp-chip">+{services.length - 4} more</span></Tooltip>
                                ) : null}
                              </>
                            )}
                          </div>
                        </div>
                        <Dropdown
                          trigger={["click"]}
                          placement="bottomRight"
                          menu={{
                            items: [
                              { key: "edit", icon: <EditOutlined />, label: "Edit group", onClick: () => openEditor(group) },
                              {
                                key: "delete", icon: <DeleteOutlined />, danger: true, label: "Delete group",
                                onClick: () => modal.confirm({
                                  title: `Delete ${group.name}?`,
                                  content: 'Its planned counts go with it, and its services stop being bookable at this hub until another group covers them.',
                                  okText: 'Delete',
                                  okButtonProps: { danger: true },
                                  onOk: () => deleteGroup.mutateAsync(group.id),
                                }),
                              },
                            ],
                          }}
                        >
                          <Button type="text" icon={<MoreOutlined />} aria-label="Group actions" />
                        </Dropdown>
                      </div>
                    </td>
                  </tr>,
                  ...(shifts.length === 0
                    ? [
                        <tr key={`n-${group.id}`} className="cp-shift-row">
                          <td className="cp-td-first" colSpan={weekDates.length + 2}>
                            <span className="cp-warn">No shifts on this group — edit it to choose them</span>
                          </td>
                        </tr>,
                      ]
                    : shifts.map((shift) => {
                        const week = weekDates.reduce((sum, date) => sum + (lookup.get(key(group.id, shift.id, date)) ?? 0), 0);
                        return [
                          <tr key={`s-${group.id}-${shift.id}`} className="cp-shift-row">
                            <td className="cp-td-first">
                              <div className="cp-shift">
                                <span className="cp-shift-bar" style={{ background: shift.scheduleColor ?? "var(--jf-primary)" }} />
                                <div style={{ minWidth: 0, flex: 1 }}>
                                  <div className="cp-shift-name">
                                    {shift.name}
                                    {shift.scope === "GLOBAL" ? (
                                      <Tooltip title="A shift for every hub. Hub-specific shifts are set in HR Admin → Payroll & Policies → Work schedules.">
                                        <GlobalOutlined className="cp-global" />
                                      </Tooltip>
                                    ) : null}
                                  </div>
                                  <div className="cp-shift-time">
                                    {formatTime(shift.shiftStart)} – {formatTime(shift.shiftEnd)}
                                    {(() => {
                                      // Only marked when the shift sells part of the group, so the
                                      // count typed in this row is read against the right work.
                                      const own = sellsByShift.get(shift.id) ?? [];
                                      // Covering the whole group is the ordinary case: no mark.
                                      if (own.length === 0 || group.services.every((s) => own.includes(s.service.id))) return null;
                                      const names = group.services
                                        .filter((s) => own.includes(s.service.id))
                                        .map((s) => s.service.name);
                                      return (
                                        <Tooltip title={names.join(", ")}>
                                          <span className="cp-chip cp-chip--sells">
                                            {own.length === 1 ? names[0] ?? "1 service" : `${own.length} services`}
                                          </span>
                                        </Tooltip>
                                      );
                                    })()}
                                  </div>
                                </div>
                                <FillRow
                                  busy={fillRow.isPending && fillRow.variables?.shift.id === shift.id && fillRow.variables?.group.id === group.id}
                                  onFill={(count) => fillRow.mutate({ group, shift, count })}
                                />
                              </div>
                            </td>
                            {weekDates.map((date) => (
                              <td key={date} className={`cp-td${date === todayStr ? " cp-td--today" : ""}`}>
                                <Cell
                                  groupId={group.id}
                                  workScheduleId={shift.id}
                                  dateStr={date}
                                  planned={lookup.get(key(group.id, shift.id, date)) ?? 0}
                                  isToday={date === todayStr}
                                  isPast={date < todayStr}
                                  hubId={hubId}
                                  live={liveFor(shift.id, date)}
                                />
                              </td>
                            ))}
                            <td className="cp-td cp-td--total">{week}</td>
                          </tr>,
                          // The service-group zones this group sells, staffed per shift.
                          <ZoneShiftRows
                            key={`zr-${group.id}-${shift.id}`}
                            groupId={group.id}
                            workScheduleId={shift.id}
                            weekDates={weekDates}
                            todayStr={todayStr}
                            fromDate={fromDate}
                            toDate={toDate}
                            shiftSells={sellsByShift.get(shift.id) ?? []}
                          />,
                        ];
                      }).flat()),
                ];
              })}
            </tbody>
            <tfoot>
              <tr className="cp-total-row">
                <td className="cp-td-first">Heroes planned</td>
                {weekDates.map((date) => (
                  <td key={date} className={`cp-td${date === todayStr ? " cp-td--today" : ""}`}>{dayTotal(date)}</td>
                ))}
                <td className="cp-td cp-td--total">{plannedWeek}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {hubId && groups.length > 0 ? (
        <div className="cp-legend">
          <span><i className="cp-swatch cp-swatch--plan" /> Planned</span>
          <span><i className="cp-swatch cp-swatch--gap" /> Nothing planned — not bookable</span>
          <span><i className="cp-swatch cp-swatch--ok" /> Came: enough (today &amp; past days)</span>
          <span><i className="cp-swatch cp-swatch--short" /> Came: short</span>
          <span><i className="cp-swatch cp-swatch--none" /> Came: nobody</span>
          <Text type="secondary" style={{ fontSize: 12 }}>Click a day to change it · <ThunderboltOutlined /> fills the rest of the week</Text>
        </div>
      ) : null}
    </div>
  );
}
