"use client";

import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { App, Button, Checkbox, Empty, Input, Segmented, Tag, Typography } from "antd";
import {
  ArrowLeftOutlined,
  CheckOutlined,
  ClockCircleOutlined,
  GlobalOutlined,
  SearchOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { MultiSelect } from "@/components/shared/multi-select";
import { createCapacityGroup, updateCapacityGroup } from "../services/capacity-planning-service";
import type { CapacityGroup, CapacityGroupOptions, CapacityWorkSchedule } from "../types";

const { Text } = Typography;

type ServiceEntry = CapacityGroupOptions["services"][number];

function formatShiftTime(start: string, end: string) {
  const fmt = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    const p = (h ?? 0) >= 12 ? "PM" : "AM";
    const h12 = (h ?? 0) % 12 || 12;
    return `${h12}:${String(m ?? 0).padStart(2, "0")} ${p}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

interface GroupEditorPageProps {
  hubId: number;
  hubLabel?: string;
  options: CapacityGroupOptions | undefined;
  /** The shifts this hub can staff: its own, or the global ones. */
  availableShifts: CapacityWorkSchedule[];
  editing: CapacityGroup | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Creating or editing a capacity group, as a page of its own.
 *
 * It used to be a 640-pixel modal holding the name, the shifts and every
 * service in the catalogue, with the service list squeezed into a 320-pixel
 * box inside it. With a real catalogue the dialog ran off the screen and the
 * list was a thumb-width scroll. Here the name and shifts sit on the left, the
 * services take the rest of the page with a search, a selected-only view and
 * a scroll of their own, and Save stays in reach at the top however far down
 * the list the office has gone.
 */
export function GroupEditorPage({
  hubId,
  hubLabel,
  options,
  availableShifts,
  editing,
  onClose,
  onSaved,
}: GroupEditorPageProps) {
  const { message, modal } = App.useApp();

  const initialName = editing?.name ?? "";
  const initialShifts = useMemo(() => editing?.schedules.map((s) => s.workSchedule.id) ?? [], [editing]);

  // Each shift's own services. The group's services are simply all of these
  // together, so the right-hand panel always edits one shift at a time: two
  // heroes on car wash in the early morning, ten on everything in the day.
  // A shift saved without its own rows sells the whole group, so it opens
  // with the whole group ticked.
  const initialShiftServices = useMemo(() => {
    const whole = editing?.services.map((s) => s.service.id) ?? [];
    const map: Record<number, number[]> = {};
    for (const entry of editing?.schedules ?? []) {
      const own = entry.services?.map((s) => s.serviceId) ?? [];
      map[entry.workSchedule.id] = own.length > 0 ? own : whole;
    }
    return map;
  }, [editing]);

  const [name, setName] = useState(initialName);
  const [shiftIds, setShiftIds] = useState<number[]>(initialShifts);
  const [shiftServices, setShiftServices] = useState<Record<number, number[]>>(initialShiftServices);
  // The shift whose services the right side shows. None until one is picked.
  const [activeShiftId, setActiveShiftId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<"all" | "selected">("all");

  const activeShift = activeShiftId != null && shiftIds.includes(activeShiftId)
    ? availableShifts.find((s) => s.id === activeShiftId) ?? null
    : null;
  const activeServices = useMemo(
    () => (activeShift ? shiftServices[activeShift.id] ?? [] : []),
    [activeShift, shiftServices],
  );
  const selected = useMemo(() => new Set(activeServices), [activeServices]);

  // Only services the panel can show count or get saved. One that has been
  // switched off never appears, so "Clear shown" could not untick it, and it
  // quietly rode along: one service picked, four saved.
  const knownServiceIds = useMemo(() => new Set((options?.services ?? []).map((s) => s.id)), [options]);
  const servicesOf = (shiftId: number) =>
    options ? (shiftServices[shiftId] ?? []).filter((id) => knownServiceIds.has(id)) : shiftServices[shiftId] ?? [];
  const groupServiceIds = [...new Set(shiftIds.flatMap((id) => servicesOf(id)))];
  const groupServiceCount = groupServiceIds.length;

  const sameList = (a: number[], b: number[]) => a.length === b.length && a.every((id) => b.includes(id));
  const dirty =
    name !== initialName ||
    !sameList(shiftIds, initialShifts) ||
    shiftIds.some((id) => !sameList(shiftServices[id] ?? [], initialShiftServices[id] ?? []));

  // Services by the group (or category) they are sold under, filtered by the
  // search and the All / Selected switch.
  const sections = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const map = new Map<string, ServiceEntry[]>();
    for (const svc of options?.services ?? []) {
      const section = svc.serviceGroup?.name ?? svc.category?.name ?? "Other";
      if (needle && !svc.name.toLowerCase().includes(needle) && !section.toLowerCase().includes(needle)) {
        continue;
      }
      if (show === "selected" && !selected.has(svc.id)) continue;
      if (!map.has(section)) map.set(section, []);
      map.get(section)!.push(svc);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [options, search, show, selected]);

  const visibleIds = useMemo(() => sections.flatMap(([, svcs]) => svcs.map((s) => s.id)), [sections]);
  const totalServices = options?.services.length ?? 0;

  const setActiveServices = (update: (prev: number[]) => number[]) => {
    if (!activeShift) return;
    setShiftServices((prev) => ({ ...prev, [activeShift.id]: update(prev[activeShift.id] ?? []) }));
  };

  const toggleService = (id: number, on: boolean) =>
    setActiveServices((prev) => (on ? (prev.includes(id) ? prev : [...prev, id]) : prev.filter((x) => x !== id)));

  const toggleMany = (ids: number[], on: boolean) =>
    setActiveServices((prev) => (on ? Array.from(new Set([...prev, ...ids])) : prev.filter((id) => !ids.includes(id))));

  const changeShifts = (ids: number[]) => {
    setShiftIds(ids);
    // A shift just added opens on the right, ready for its services.
    const added = ids.find((id) => !shiftIds.includes(id));
    if (added != null) setActiveShiftId(added);
  };

  const payload = () => ({
    name: name.trim(),
    serviceIds: groupServiceIds,
    shiftIds,
    // A shift whose list is the whole group is stored as "all of the group".
    shifts: shiftIds.map((id) => ({ workScheduleId: id, serviceIds: servicesOf(id) })),
  });

  const save = useMutation({
    mutationFn: () =>
      editing
        ? updateCapacityGroup(editing.id, payload())
        : createCapacityGroup({ hubId, ...payload() }),
    onSuccess: () => {
      void message.success(editing ? "Group updated" : "Group created");
      onSaved();
    },
    // The server says which shift it refused and why; a bare "failed" left
    // the office guessing.
    onError: (err) => {
      const reason = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      void message.error(reason || (editing ? "Failed to update group" : "Failed to create group"));
    },
  });

  const handleSave = () => {
    if (!name.trim()) {
      void message.warning("Give the group a name");
      return;
    }
    if (shiftIds.length === 0) {
      void message.warning("Pick at least one shift");
      return;
    }
    const empty = availableShifts.find((s) => shiftIds.includes(s.id) && servicesOf(s.id).length === 0);
    if (empty) {
      setActiveShiftId(empty.id);
      void message.warning(`Pick the services "${empty.name}" covers`);
      return;
    }
    save.mutate();
  };

  const handleClose = () => {
    if (!dirty) {
      onClose();
      return;
    }
    modal.confirm({
      title: "Discard your changes?",
      content: "Nothing you picked here has been saved.",
      okText: "Discard",
      okButtonProps: { danger: true },
      cancelText: "Keep editing",
      onOk: onClose,
    });
  };

  const chosenShifts = availableShifts.filter((shift) => shiftIds.includes(shift.id));

  return (
    <div className="cge">
      {/* Sticky: Save is always one click away, however long the list. */}
      <header className="cge-header">
        <div className="cge-header-title">
          <Button type="text" icon={<ArrowLeftOutlined />} onClick={handleClose} aria-label="Back to capacity planning" />
          <div>
            <div className="cge-title">{editing ? `Edit “${editing.name}”` : "Create capacity group"}</div>
            {hubLabel && <div className="cge-subtitle">{hubLabel}</div>}
          </div>
        </div>
        <div className="cge-header-actions">
          <Text type="secondary" className="cge-summary">
            {shiftIds.length} shift{shiftIds.length === 1 ? "" : "s"} · {groupServiceCount} service
            {groupServiceCount === 1 ? "" : "s"}
          </Text>
          <Button onClick={handleClose}>Cancel</Button>
          <Button type="primary" icon={<CheckOutlined />} loading={save.isPending} onClick={handleSave}>
            {editing ? "Save changes" : "Create group"}
          </Button>
        </div>
      </header>

      <div className="cge-body">
        {/* Left: what it is called and when it works. */}
        <aside className="cge-side">
          <section className="cge-card">
            <div className="cge-card-title">Group name</div>
            <Input
              size="large"
              autoFocus
              placeholder="e.g. AC Technicians, Home Cleaning Team"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onPressEnter={handleSave}
              maxLength={100}
            />
            <div className="cge-card-hint">What the office calls this team on the planning grid.</div>
          </section>

          <section className="cge-card">
            <div className="cge-card-title-row">
              <div className="cge-card-title">Work shifts</div>
              <Text type="secondary" className="cge-count">
                {shiftIds.length} of {availableShifts.length}
              </Text>
            </div>
            {availableShifts.length === 0 ? (
              <div className="cge-card-hint">
                No booking-enabled work schedules for this hub.{" "}
                <a href="/hra/payroll" className="cge-link">
                  Add one in HR Admin → Payroll &amp; Policies → Work Schedule
                </a>
                .
              </div>
            ) : (
              <>
                {/* Which shifts the group has. Taking one off here removes it. */}
                <MultiSelect
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Choose the shifts this group works"
                  value={shiftIds}
                  onChange={(ids: number[]) => changeShifts(ids)}
                  options={availableShifts.map((shift) => ({
                    value: shift.id,
                    label: `${shift.name} · ${formatShiftTime(shift.shiftStart, shift.shiftEnd)}`,
                  }))}
                  style={{ width: "100%", marginBottom: 10 }}
                />
                {/* One shift open at a time; its services are on the right. */}
                <div className="cge-shifts" role="radiogroup" aria-label="Shift whose services to edit">
                  {chosenShifts.map((shift) => {
                    const on = activeShift?.id === shift.id;
                    const count = servicesOf(shift.id).length;
                    return (
                      <button
                        key={shift.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        className={`cge-shift${on ? " cge-shift--on" : ""}`}
                        onClick={() => setActiveShiftId(shift.id)}
                      >
                        <span className="cge-shift-text">
                          <span className="cge-shift-name">{shift.name}</span>
                          <span className="cge-shift-time">
                            <ClockCircleOutlined /> {formatShiftTime(shift.shiftStart, shift.shiftEnd)}
                          </span>
                        </span>
                        <span className={`cge-shift-count${count === 0 ? " cge-shift-count--empty" : ""}`}>
                          {count === 0 ? "No services" : `${count} service${count === 1 ? "" : "s"}`}
                        </span>
                        {shift.scope === "GLOBAL" && (
                          <Tag className="cap-shift-global-tag" icon={<GlobalOutlined />}>
                            GLOBAL
                          </Tag>
                        )}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <div className="cge-card-hint">
              The planning grid gets one row per shift, for hero counts day by day. Click a shift to
              choose its services, e.g. car wash only early morning, everything in the day.
            </div>
          </section>
        </aside>

        {/* Right: what the chosen shift sells, as long as the catalogue is. */}
        <section className="cge-card cge-services">
          {!activeShift ? (
            <div className="cge-services-empty">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  shiftIds.length === 0
                    ? "Add a shift on the left, then choose the services it covers."
                    : "Choose a shift to see the services assigned to it for this group's capacity planning."
                }
              />
            </div>
          ) : (
            <>
              <div className="cge-services-head">
                <div className="cge-card-title-row">
                  <div className="cge-card-title">
                    Services in {activeShift.name}
                    <span className="cge-services-time"> · {formatShiftTime(activeShift.shiftStart, activeShift.shiftEnd)}</span>
                  </div>
                  <Text type="secondary" className="cge-count">
                    {servicesOf(activeShift.id).length} of {totalServices} selected
                  </Text>
                </div>
                <div className="cge-services-tools">
                  <Input
                    allowClear
                    prefix={<SearchOutlined />}
                    placeholder="Search services or categories"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="cge-search"
                  />
                  <Segmented
                    value={show}
                    onChange={(v) => setShow(v as "all" | "selected")}
                    options={[
                      { value: "all", label: "All" },
                      { value: "selected", label: `Selected (${servicesOf(activeShift.id).length})` },
                    ]}
                  />
                  <Button size="small" onClick={() => toggleMany(visibleIds, true)} disabled={visibleIds.length === 0}>
                    Select shown
                  </Button>
                  <Button size="small" onClick={() => toggleMany(visibleIds, false)} disabled={visibleIds.length === 0}>
                    Clear shown
                  </Button>
                </div>
              </div>

              <div className="cge-services-scroll">
                {sections.length === 0 ? (
                  <Empty
                    className="cge-empty"
                    description={
                      show === "selected" && activeServices.length === 0
                        ? "No services selected for this shift yet"
                        : "No services match the search"
                    }
                  />
                ) : (
                  sections.map(([section, svcs]) => {
                    const ids = svcs.map((s) => s.id);
                    const picked = ids.filter((id) => selected.has(id)).length;
                    const all = picked === ids.length;
                    return (
                      <div key={section} className="cge-section">
                        <div className="cge-section-head">
                          <Checkbox
                            checked={all}
                            indeterminate={picked > 0 && !all}
                            onChange={(e) => toggleMany(ids, e.target.checked)}
                          >
                            <span className="cge-section-name">{section}</span>
                          </Checkbox>
                          <span className="cge-section-count">
                            {picked}/{ids.length}
                          </span>
                        </div>
                        <div className="cge-items">
                          {svcs.map((svc) => {
                            const on = selected.has(svc.id);
                            return (
                              <label key={svc.id} className={`cge-item${on ? " cge-item--on" : ""}`}>
                                <Checkbox checked={on} onChange={(e) => toggleService(svc.id, e.target.checked)} />
                                <span className="cge-item-name">{svc.name}</span>
                                {svc.workerCount && svc.workerCount > 1 ? (
                                  <span className="cge-item-crew">
                                    <TeamOutlined /> {svc.workerCount}
                                  </span>
                                ) : null}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
