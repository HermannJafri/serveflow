"use client";

import { keepAssignedOptions } from "@/lib/utils/usable-options";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Avatar, Button, Empty, Form, Input, InputNumber, List, Modal, Popconfirm,
  Segmented, Select, Spin, Switch, Tag, TimePicker, Tooltip, Typography,
} from "antd";
import {
  AppstoreOutlined, ArrowLeftOutlined, CalendarOutlined, ClockCircleOutlined, DeleteOutlined, EditOutlined,
  EnvironmentOutlined, FieldTimeOutlined, IdcardOutlined, PlusOutlined, SearchOutlined, ShopOutlined,
  StopOutlined, TeamOutlined, ToolOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { listEmployees } from "@/features/employees/services/employees-service";
import { listHeroes, listServicesForHeroWork } from "@/features/heroes/services/heroes-service";
import { listActiveHubs, listActiveStates } from "@/features/master/services/master-service";
import { listHolidays, type Holiday } from "@/features/hra/services/hra-service";
import { formatTime12h } from "@/lib/utils/format-time";
import { MultiSelect } from "@/components/shared/multi-select";
import {
  createCustomWorkSchedule,
  deleteCustomWorkSchedule,
  listWorkSchedules,
  updateCustomWorkSchedule,
  type OperationalScope,
  type SchedulePerson,
  type WorkScheduleAudience,
  type WorkScheduleCard,
} from "../services/operational-settings-service";

const { Text } = Typography;

const WEEKDAY_SHORT: Record<string, string> = {
  MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun",
};
const WEEKDAY_ORDER = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

const COLOR_SWATCHES = ["#7c3aed", "#2563eb", "#0f766e", "#0891b2", "#d97706", "#dc2626", "#be185d", "#4f46e5"];

const AUDIENCE: Record<WorkScheduleAudience, {
  label: string;
  plural: string;
  icon: ReactNode;
  accent: string;
  hint: string;
  presets: Array<[string, string]>;
  defaultColor: string;
}> = {
  HERO: {
    label: "Heroes",
    plural: "Hero shifts",
    icon: <ToolOutlined />,
    accent: "var(--jf-purple-500)",
    hint: "Field hours. These decide who can punch in, take jobs and which slots customers see.",
    presets: [["07:00", "16:00"], ["08:00", "17:00"], ["09:30", "18:30"], ["10:00", "19:00"]],
    defaultColor: "#7c3aed",
  },
  STAFF: {
    label: "Staff",
    plural: "Staff shifts",
    icon: <IdcardOutlined />,
    accent: "var(--jf-blue-600)",
    hint: "Office hours for dashboard users. Attendance only, never customer bookings.",
    presets: [["09:00", "18:00"], ["09:30", "18:30"], ["10:00", "19:00"]],
    defaultColor: "#2563eb",
  },
};

type AudienceFilter = "ALL" | WorkScheduleAudience;

interface ShiftFormValues {
  name: string;
  scope: OperationalScope;
  stateId?: number;
  hubId?: number;
  shiftStart: string;
  shiftEnd: string;
  scheduleColor?: string;
  bookingEnabled?: boolean;
  /** The shift's late rule: on/off, minutes after the start (blank is 15), free late days (staff). */
  lateRuleEnabled?: boolean;
  lateCutoffMinutes?: number | null;
  lateFreeDaysPerMonth?: number | null;
  /** The shift's day rules, in hours worked; blank is null (see the Day rules section). */
  fullDayMinHours?: number | null;
  halfDayMinHours?: number | null;
  punchOutGraceHours?: number | null;
  assignedHeroIds?: number[];
  assignedEmployeeIds?: number[];
  serviceIds?: number[];
}

/** Lunch-break cards share the card type and carry no audience; shifts made before it read as hero shifts. */
function audienceOf(card: WorkScheduleCard): WorkScheduleAudience {
  return card.audience ?? "HERO";
}

export function WorkScheduleView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<ShiftFormValues>();
  const [filter, setFilter] = useState<AudienceFilter>("ALL");
  const [search, setSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editorAudience, setEditorAudience] = useState<WorkScheduleAudience | null>(null);
  const [editing, setEditing] = useState<WorkScheduleCard | null>(null);
  const [peopleCard, setPeopleCard] = useState<WorkScheduleCard | null>(null);
  const [formSeed, setFormSeed] = useState<ShiftFormValues | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useQuery({ queryKey: ["work-schedules"], queryFn: listWorkSchedules });
  const { data: states = [] } = useQuery({ queryKey: ["states", "active"], queryFn: listActiveStates });
  const { data: hubs = [] } = useQuery({ queryKey: ["hubs", "active"], queryFn: () => listActiveHubs() });
  const { data: holidays = [] } = useQuery({ queryKey: ["hra-holidays", "weekly"], queryFn: () => listHolidays({ year: dayjs().year() }) });
  // Only fetched once a form for that audience is open: a staff shift has no
  // use for 500 heroes, and the list page needs neither.
  const { data: heroResult } = useQuery({
    queryKey: ["work-schedule-heroes"],
    queryFn: () => listHeroes({ limit: 500 }),
    enabled: editorAudience === "HERO",
  });
  const { data: employeeResult } = useQuery({
    queryKey: ["work-schedule-employees"],
    queryFn: () => listEmployees({ page: 1, limit: 500, isActive: true }),
    enabled: editorAudience !== null,
  });
  const { data: services = [] } = useQuery({
    queryKey: ["work-schedule-services"],
    queryFn: listServicesForHeroWork,
    enabled: editorAudience === "HERO",
  });

  const scope = Form.useWatch("scope", form);
  const stateId = Form.useWatch("stateId", form);
  const hubId = Form.useWatch("hubId", form);
  const shiftStart = Form.useWatch("shiftStart", form);
  const shiftEnd = Form.useWatch("shiftEnd", form);
  const bookingEnabled = Form.useWatch("bookingEnabled", form);
  const lateRuleEnabled = Form.useWatch("lateRuleEnabled", form);
  const lateCutoffMinutes = Form.useWatch("lateCutoffMinutes", form);
  // The clock time the late rule starts at, for the hint under the minutes.
  const lateFrom = useMemo(() => {
    if (!shiftStart || !/^\d{2}:\d{2}$/.test(shiftStart)) return null;
    const [h, m] = shiftStart.split(":").map(Number);
    const total = h * 60 + m + Number(lateCutoffMinutes ?? 15);
    return formatTime12h(`${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`);
  }, [shiftStart, lateCutoffMinutes]);
  const assignedHeroIds = Form.useWatch("assignedHeroIds", form);
  const assignedEmployeeIds = Form.useWatch("assignedEmployeeIds", form);

  const cards = useMemo(() => data?.schedules ?? [], [data?.schedules]);
  const heroCards = useMemo(() => cards.filter((card) => audienceOf(card) === "HERO"), [cards]);
  const staffCards = useMemo(() => cards.filter((card) => audienceOf(card) === "STAFF"), [cards]);

  const matches = (card: WorkScheduleCard) => {
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return `${card.name} ${card.label}`.toLowerCase().includes(needle);
  };

  const hubOptions = useMemo(() => hubs.map((hub) => ({
    value: hub.id,
    label: `${hub.name} (${hub.city.name}, ${hub.city.state.code})`,
  })), [hubs]);

  // Heroes of the chosen hub float to the top; anyone else can still be picked.
  const heroOptions = useMemo(() => {
    const heroes = (heroResult?.heroes ?? []).filter((hero) => hero.status !== "REJECTED");
    const local = scope === "HUB" && hubId ? heroes.filter((hero) => hero.hubId === hubId) : [];
    const localIds = new Set(local.map((hero) => hero.id));
    return [...local, ...heroes.filter((hero) => !localIds.has(hero.id))].map((hero) => ({
      value: hero.id,
      label: `${hero.name ?? hero.phone} · ${hero.hub?.name ?? hero.city?.name ?? hero.phone}`,
    }));
  }, [heroResult?.heroes, scope, hubId]);

  const employeeOptions = useMemo(() => (employeeResult?.employees ?? []).map((employee) => ({
    value: employee.id,
    label: `${employee.name} · ${prettyRole(employee.role)}`,
  })), [employeeResult?.employees]);

  const saveMutation = useMutation<unknown, Error, ShiftFormValues>({
    mutationFn: (values) => {
      const audience = editorAudience ?? "HERO";
      const isHero = audience === "HERO";
      const payload = {
        audience,
        name: values.name.trim(),
        scope: values.scope,
        stateId: values.scope === "STATE" ? values.stateId : undefined,
        hubId: values.scope === "HUB" ? values.hubId : undefined,
        values: { shiftStart: values.shiftStart, shiftEnd: values.shiftEnd },
        scheduleColor: values.scheduleColor,
        bookingEnabled: isHero ? values.bookingEnabled ?? true : false,
        lateRuleEnabled: values.lateRuleEnabled ?? false,
        lateCutoffMinutes: values.lateCutoffMinutes ?? null,
        lateFreeDaysPerMonth: isHero ? null : values.lateFreeDaysPerMonth ?? null,
        fullDayMinHours: values.fullDayMinHours ?? null,
        halfDayMinHours: values.halfDayMinHours ?? null,
        punchOutGraceHours: isHero ? null : values.punchOutGraceHours ?? null,
        assignedHeroIds: isHero ? values.assignedHeroIds ?? [] : [],
        assignedEmployeeIds: values.assignedEmployeeIds ?? [],
        // Empty is meaningful and must be sent: it clears any restriction and
        // puts the shift back to covering every service.
        serviceIds: isHero ? values.serviceIds ?? [] : [],
      };
      return editing?.scheduleId
        ? updateCustomWorkSchedule(editing.scheduleId, payload)
        : createCustomWorkSchedule(payload);
    },
    onSuccess: () => {
      void message.success(editing ? "Shift updated" : "Shift created");
      closeEditor();
      void queryClient.invalidateQueries({ queryKey: ["work-schedules"] });
      void queryClient.invalidateQueries({ queryKey: ["operational-settings"] });
      void queryClient.invalidateQueries({ queryKey: ["app-settings"] });
    },
    onError: (error) => void message.error(error.message || "Failed to save shift"),
  });

  const deleteMutation = useMutation({
    mutationFn: (card: WorkScheduleCard) => deleteCustomWorkSchedule(card.scheduleId!),
    onSuccess: () => {
      void message.success("Shift removed");
      void queryClient.invalidateQueries({ queryKey: ["work-schedules"] });
      void queryClient.invalidateQueries({ queryKey: ["operational-settings"] });
    },
    onError: () => void message.error("Failed to remove shift"),
  });

  const startCreate = (audience: WorkScheduleAudience) => {
    const [start, end] = AUDIENCE[audience].presets[audience === "HERO" ? 2 : 1];
    setPickerOpen(false);
    setEditing(null);
    setEditorAudience(audience);
    setFormSeed({
      name: "",
      scope: "HUB",
      stateId: undefined,
      hubId: undefined,
      shiftStart: start,
      shiftEnd: end,
      scheduleColor: AUDIENCE[audience].defaultColor,
      bookingEnabled: true,
      lateRuleEnabled: false,
      lateCutoffMinutes: 15,
      lateFreeDaysPerMonth: audience === "STAFF" ? 5 : null,
      fullDayMinHours: null,
      halfDayMinHours: null,
      punchOutGraceHours: null,
      assignedHeroIds: [],
      assignedEmployeeIds: [],
      serviceIds: [],
    });
  };

  const openEdit = (card: WorkScheduleCard) => {
    setEditing(card);
    setEditorAudience(audienceOf(card));
    setFormSeed({
      name: card.name,
      scope: card.scope,
      stateId: card.stateId ?? undefined,
      hubId: card.hubId ?? undefined,
      shiftStart: card.values.shiftStart,
      shiftEnd: card.values.shiftEnd,
      scheduleColor: card.color,
      bookingEnabled: card.bookingEnabled ?? true,
      lateRuleEnabled: card.lateRuleEnabled ?? false,
      lateCutoffMinutes: card.lateCutoffMinutes ?? 15,
      lateFreeDaysPerMonth: card.lateFreeDaysPerMonth ?? (audienceOf(card) === "STAFF" ? 5 : null),
      fullDayMinHours: card.fullDayMinHours ?? null,
      halfDayMinHours: card.halfDayMinHours ?? null,
      punchOutGraceHours: card.punchOutGraceHours ?? null,
      assignedHeroIds: card.assignedHeroIds ?? [],
      assignedEmployeeIds: card.assignedEmployeeIds ?? [],
      serviceIds: card.serviceIds ?? [],
    });
  };

  const closeEditor = () => {
    setEditorAudience(null);
    setEditing(null);
    setFormSeed(null);
  };

  // One form instance serves every open of the editor, and a remounted Form
  // keeps the store it had; without the reset a second edit opens showing the
  // previous shift's values. The editor also replaces the list in place, so
  // whoever scrolled down to a card would otherwise land halfway through the
  // form (and back again on close).
  useEffect(() => {
    if (formSeed) form.resetFields();
    rootRef.current?.scrollIntoView({ block: "start" });
  }, [form, formSeed]);

  const weeklyOffPreview = weeklyOffsForScope(holidays, hubs, scope, stateId, hubId, cards[0]?.values.weeklyOffs ?? ["THU"]);
  const audience = editorAudience ?? "HERO";
  const isHeroForm = audience === "HERO";
  // A hero shift made before shifts had an audience may still hold staff.
  // Shown only then, so they can be seen and moved off; never offered fresh.
  const legacyStaffOnHeroShift = isHeroForm && (editing?.assignedEmployeeIds?.length ?? 0) > 0;
  const duration = shiftDurationLabel(shiftStart, shiftEnd);

  const totals = {
    hero: heroCards.length,
    staff: staffCards.length,
    open: heroCards.filter((card) => card.bookingEnabled).length,
    people: cards.reduce((sum, card) => sum + card.people.total, 0),
  };

  const sections: Array<{ audience: WorkScheduleAudience; list: WorkScheduleCard[] }> = [
    ...(filter !== "STAFF" ? [{ audience: "HERO" as const, list: heroCards.filter(matches) }] : []),
    ...(filter !== "HERO" ? [{ audience: "STAFF" as const, list: staffCards.filter(matches) }] : []),
  ];

  return (
    <div className="ws-root" ref={rootRef}>
      {!hideHeader && (
        <div>
          <Typography.Title level={3} style={{ marginBottom: 4 }}>Work Schedule</Typography.Title>
          <Text type="secondary">Shifts for heroes in the field and for staff in the office.</Text>
        </div>
      )}

      {!formSeed && (
        <>
      <div className="ws-kpis">
        <Kpi icon={<ToolOutlined />} accent="var(--jf-purple-500)" label="Hero shifts" value={totals.hero} />
        <Kpi icon={<IdcardOutlined />} accent="var(--jf-blue-600)" label="Staff shifts" value={totals.staff} />
        <Kpi icon={<ShopOutlined />} accent="var(--jf-success)" label="Open for bookings" value={totals.open} />
        <Kpi icon={<TeamOutlined />} accent="var(--jf-warning)" label="People on shifts" value={totals.people} />
      </div>

      <div className="ws-toolbar">
        <div className="ws-toolbar-left">
          <Segmented<AudienceFilter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: `All (${cards.length})`, icon: <AppstoreOutlined /> },
              { value: "HERO", label: `Heroes (${totals.hero})`, icon: <ToolOutlined /> },
              { value: "STAFF", label: `Staff (${totals.staff})`, icon: <IdcardOutlined /> },
            ]}
          />
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search shifts"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            style={{ width: 220 }}
          />
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setPickerOpen(true)}>New shift</Button>
      </div>

      {isLoading ? (
        <div style={{ textAlign: "center", padding: 80 }}><Spin size="large" /></div>
      ) : (
        sections.map((section) => (
          <div className="ws-section" key={section.audience}>
            <div className="ws-section-head">
              <span className="ws-section-title">{AUDIENCE[section.audience].plural}</span>
              <span className="ws-section-hint">{AUDIENCE[section.audience].hint}</span>
            </div>
            {section.list.length === 0 ? (
              <div className="ws-empty">
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={search ? "No shifts match your search" : `No ${AUDIENCE[section.audience].plural.toLowerCase()} yet`}
                >
                  {!search && (
                    <Button icon={<PlusOutlined />} onClick={() => startCreate(section.audience)}>
                      Create {section.audience === "HERO" ? "a hero" : "a staff"} shift
                    </Button>
                  )}
                </Empty>
              </div>
            ) : (
              <div className="ws-grid">
                {section.list.map((card) => (
                  <ShiftCard
                    key={card.id}
                    card={card}
                    onEdit={() => openEdit(card)}
                    onPeople={() => setPeopleCard(card)}
                    onDelete={() => deleteMutation.mutate(card)}
                    deleting={deleteMutation.isPending && deleteMutation.variables?.id === card.id}
                  />
                ))}
              </div>
            )}
          </div>
        ))
      )}
        </>
      )}

      <Modal
        open={pickerOpen}
        onCancel={() => setPickerOpen(false)}
        footer={null}
        width={620}
        title="Who is this shift for?"
        destroyOnHidden
      >
        <Text type="secondary">Pick one. The form only asks for what that kind of shift needs.</Text>
        <div className="ws-pick">
          <AudienceOption
            audience="HERO"
            title="Heroes"
            desc="Field team who go to customers."
            points={["Punch-in window", "Opens booking slots", "Can be limited to services"]}
            onPick={startCreate}
          />
          <AudienceOption
            audience="STAFF"
            title="Staff"
            desc="Office and dashboard team."
            points={["Office hours for attendance", "When sign-out is asked", "Nothing to do with bookings"]}
            onPick={startCreate}
          />
        </div>
      </Modal>

      {/*
        The editor takes the list's place rather than opening as a drawer of
        its own: this view usually sits inside the Policies drawer, and a
        drawer on a drawer pushed the list aside and left it half-visible
        behind the form.
      */}
      {formSeed && (
      <div className="ws-editor">
        <div className="ws-editor-head">
          <Button icon={<ArrowLeftOutlined />} onClick={closeEditor}>Back</Button>
          <span className={`ws-audience ws-audience--${audience}`}>{AUDIENCE[audience].icon}{AUDIENCE[audience].label}</span>
          <span className="ws-editor-title">{editing ? `Edit ${editing.name}` : `New ${audience === "HERO" ? "hero" : "staff"} shift`}</span>
        </div>
        <Form
          key={editing?.id ?? `new-${audience}`}
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={formSeed}
          onFinish={(values) => saveMutation.mutate(values)}
        >
          <FormSection icon={<EditOutlined />} title="Basics">
            <Form.Item name="name" label="Shift name" rules={[{ required: true, whitespace: true, message: "Give the shift a name" }]}>
              <Input
                placeholder={isHeroForm ? "Morning cleaning, Car wash early round…" : "Office general, Support evening…"}
                maxLength={120}
              />
            </Form.Item>
            <Form.Item name="scheduleColor" label="Colour">
              <ColorSwatches />
            </Form.Item>
          </FormSection>

          <FormSection icon={<ClockCircleOutlined />} title="Timing">
            <div className="ws-presets">
              {AUDIENCE[audience].presets.map(([start, end]) => (
                <button
                  key={`${start}-${end}`}
                  type="button"
                  className={`ws-preset${shiftStart === start && shiftEnd === end ? " ws-preset--active" : ""}`}
                  onClick={() => form.setFieldsValue({ shiftStart: start, shiftEnd: end })}
                >
                  {formatTime12h(start)} – {formatTime12h(end)}
                </button>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <Form.Item name="shiftStart" label="Starts" rules={[{ required: true, message: "Pick a start time" }]}>
                <TimePickerField />
              </Form.Item>
              <Form.Item
                name="shiftEnd"
                label="Ends"
                dependencies={["shiftStart"]}
                rules={[
                  { required: true, message: "Pick an end time" },
                  ({ getFieldValue }) => ({
                    validator(_, value?: string) {
                      const start = getFieldValue("shiftStart") as string | undefined;
                      if (!value || !start || value > start) return Promise.resolve();
                      return Promise.reject(new Error("Must end after it starts (no night shifts)"));
                    },
                  }),
                ]}
              >
                <TimePickerField />
              </Form.Item>
            </div>
            <div className="ws-duration-note">
              {duration ? `${duration} shift` : "Day shifts only"}
              {weeklyOffPreview.length > 0 && <> · {weeklyOffPreview.map((day) => WEEKDAY_SHORT[day] ?? day).join(", ")} off (from holidays)</>}
            </div>
          </FormSection>

          {/*
            The late rule lives on the shift, because "late" is measured from
            this shift's start. Hero: late punch-ins need the office and are
            half days. Staff: free late days a month, then LOP.
          */}
          <FormSection icon={<ClockCircleOutlined />} title={isHeroForm ? "Late punch-in" : "Late arrivals"}>
            <div className="ws-switch-row" style={{ marginBottom: 14 }}>
              <div>
                <div className="ws-switch-title">{isHeroForm ? "Late punch-in needs office approval" : "Count late arrivals (LOP after the free days)"}</div>
                <div className="ws-switch-desc">
                  {isHeroForm
                    ? lateRuleEnabled
                      ? "On: after the cut-off below a hero cannot punch in on their own — the request goes to Hero Attendance → Attendance requests. Approved: a half day. Not approved: absent."
                      : "Off: heroes punch in any time during the shift."
                    : lateRuleEnabled
                      ? "On: a punch-in after the minutes below is late. The free late days of each month cost nothing; every late day after them is a whole day of LOP, marked LOP in My Attendance and Staff Attendance and taken off in payroll. A day told about in advance and approved does not count."
                      : "Off: late after 9:30 as before, and no LOP."}
                </div>
              </div>
              <Form.Item name="lateRuleEnabled" valuePropName="checked" noStyle>
                <Switch />
              </Form.Item>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: isHeroForm ? "1fr" : "1fr 1fr", gap: 12 }}>
              <Form.Item
                name="lateCutoffMinutes"
                label={isHeroForm ? "Cut-off: minutes after the shift starts" : "Late after: minutes after the shift starts"}
                extra={lateFrom ? `With this shift: from ${lateFrom}` : undefined}
                style={{ marginBottom: 8 }}
              >
                <InputNumber min={0} max={240} precision={0} placeholder="15" suffix="min" style={{ width: "100%" }} disabled={!lateRuleEnabled} />
              </Form.Item>
              {!isHeroForm && (
                <Form.Item name="lateFreeDaysPerMonth" label="Free late days a month" style={{ marginBottom: 8 }}>
                  <InputNumber min={0} max={31} precision={0} placeholder="5" suffix="days" style={{ width: "100%" }} disabled={!lateRuleEnabled} />
                </Form.Item>
              )}
            </div>
          </FormSection>

          {/*
            The day rules live on the shift, so every shift can work to its own
            hours: a five-hour early shift and a ten-hour day shift are not
            judged by one pair of numbers.
          */}
          <FormSection icon={<FieldTimeOutlined />} title="Day rules">
            <div style={{ display: "grid", gridTemplateColumns: isHeroForm ? "1fr 1fr" : "1fr 1fr 1fr", gap: 12 }}>
              <Form.Item name="fullDayMinHours" label="Full day from" style={{ marginBottom: 8 }}>
                <InputNumber min={0} max={24} step={0.5} placeholder={isHeroForm ? "whole shift" : "no hour rule"} suffix="h" style={{ width: "100%" }} />
              </Form.Item>
              <Form.Item
                name="halfDayMinHours"
                label="Half day from"
                dependencies={["fullDayMinHours"]}
                rules={[
                  ({ getFieldValue }) => ({
                    validator(_, value: number | null | undefined) {
                      const full = getFieldValue("fullDayMinHours") as number | null | undefined;
                      if (value == null || full == null || value <= full) return Promise.resolve();
                      return Promise.reject(new Error("Cannot be more than a full day"));
                    },
                  }),
                ]}
                style={{ marginBottom: 8 }}
              >
                <InputNumber min={0} max={24} step={0.5} placeholder={isHeroForm ? "half the shift" : "half of full"} suffix="h" style={{ width: "100%" }} />
              </Form.Item>
              {!isHeroForm && (
                <Form.Item name="punchOutGraceHours" label="Punch-out due within" style={{ marginBottom: 8 }}>
                  <InputNumber min={0} max={12} step={0.5} placeholder="2" suffix="h" style={{ width: "100%" }} />
                </Form.Item>
              )}
            </div>
            <div className="ws-switch-desc">
              {isHeroForm
                ? "Hours worked. Below the half-day mark the day counts as absent. Blank uses this shift — all of it for a full day, half of it for a half day. A shift shorter than these hours scales both down with it (a 5-hour shift against 10 and 6 needs 5 and 3), and a full day is allowed 15 minutes short. A hero who has not punched out by the start of their next shift is closed as a missed punch-out — a half day at most."
                : "Hours worked, applied when the day closes. Below the half-day mark the day counts as absent. Full day blank: no hour rule — the day counts as the punch-in made it. Half day blank: half the full-day hours. No punch-out within the set hours after the shift makes the day a half day at most (blank: 2 hours). Only a super admin can mark a day full, half or absent."}
            </div>
          </FormSection>

          <FormSection icon={<EnvironmentOutlined />} title="Where it applies">
            <Form.Item name="scope" style={{ marginBottom: 12 }}>
              <Segmented<OperationalScope>
                block
                options={[
                  { value: "HUB", label: "One hub" },
                  { value: "STATE", label: "One state" },
                  { value: "GLOBAL", label: "Everywhere" },
                ]}
                onChange={() => form.setFieldsValue({ stateId: undefined, hubId: undefined })}
              />
            </Form.Item>
            {scope === "HUB" && (
              <Form.Item name="hubId" label="Hub" rules={[{ required: true, message: "Select a hub" }]}>
                <Select showSearch optionFilterProp="label" placeholder="Select hub" options={hubOptions} />
              </Form.Item>
            )}
            {scope === "STATE" && (
              <Form.Item name="stateId" label="State" rules={[{ required: true, message: "Select a state" }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  placeholder="Select state"
                  options={states.map((state) => ({ value: state.id, label: `${state.name} (${state.code})` }))}
                />
              </Form.Item>
            )}
          </FormSection>

          <FormSection icon={<TeamOutlined />} title={isHeroForm ? "Heroes on this shift" : "Staff on this shift"}>
            {isHeroForm ? (
              <Form.Item
                name="assignedHeroIds"
                extra="A hero can be on one shift at a time; picking them here moves them off any other."
              >
                <MultiSelect
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  maxTagCount="responsive"
                  placeholder="Select heroes"
                  options={keepAssignedOptions(
                    heroOptions,
                    assignedHeroIds,
                    editing?.people.list.filter((person) => person.kind === "HERO"),
                  )}
                />
              </Form.Item>
            ) : (
              <Form.Item
                name="assignedEmployeeIds"
                extra="Someone can be on one shift at a time; picking them here moves them off any other."
              >
                <MultiSelect
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  maxTagCount="responsive"
                  placeholder="Select staff"
                  options={keepAssignedOptions(
                    employeeOptions,
                    assignedEmployeeIds,
                    editing?.people.list.filter((person) => person.kind === "EMPLOYEE"),
                  )}
                />
              </Form.Item>
            )}
            {legacyStaffOnHeroShift && (
              <>
                <Alert
                  type="warning"
                  showIcon
                  style={{ margin: "12px 0" }}
                  title="Staff are on this hero shift"
                  description="This was set up before shifts were split. Remove them here and put them on a staff shift instead."
                />
                <Form.Item name="assignedEmployeeIds" label="Staff (old setup)">
                  <MultiSelect
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    maxTagCount="responsive"
                    options={keepAssignedOptions(
                      employeeOptions,
                      assignedEmployeeIds,
                      editing?.people.list.filter((person) => person.kind === "EMPLOYEE"),
                    )}
                  />
                </Form.Item>
              </>
            )}
          </FormSection>

          {isHeroForm && (
            <FormSection icon={<ShopOutlined />} title="Bookings and services">
              <div className="ws-switch-row" style={{ marginBottom: 14 }}>
                <div>
                  <div className="ws-switch-title">Open for customer bookings</div>
                  <div className="ws-switch-desc">
                    {bookingEnabled === false
                      ? "Off: these hours add no slots to the app. Heroes can still punch in."
                      : "On: these hours show up as bookable slots in the customer app."}
                  </div>
                </div>
                <Form.Item name="bookingEnabled" valuePropName="checked" noStyle>
                  <Switch />
                </Form.Item>
              </div>
              {/*
                A hero's skills say what they can do; this says what the shift
                is for. Dispatch will not send a job to someone on this shift
                unless the shift covers that service — which is how a pre-dawn
                car-wash round stops collecting daytime cleaning work.
              */}
              <Form.Item
                name="serviceIds"
                label="Services covered"
                extra="Leave empty to cover every service. Pick some to limit what dispatch sends on this shift."
              >
                <MultiSelect
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  maxTagCount="responsive"
                  placeholder="All services"
                  options={services.map((service) => {
                    const name = service.category?.name ? `${service.name} — ${service.category.name}` : service.name;
                    // Off sale, but package visits are still booked against it.
                    return { value: service.id, label: service.isActive === false ? `${name} (not on sale)` : name };
                  })}
                />
              </Form.Item>
            </FormSection>
          )}
        </Form>
        <div className="ws-editor-foot">
          <Button onClick={closeEditor}>Cancel</Button>
          <Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>
            {editing ? "Save changes" : "Create shift"}
          </Button>
        </div>
      </div>
      )}

      <PeopleModal card={peopleCard} onClose={() => setPeopleCard(null)} />
    </div>
  );
}

function Kpi({ icon, accent, label, value }: { icon: ReactNode; accent: string; label: string; value: number }) {
  return (
    <div className="ws-kpi" style={{ "--ws-accent": accent } as CSSProperties}>
      <span className="ws-kpi-icon">{icon}</span>
      <div>
        <div className="ws-kpi-label">{label}</div>
        <div className="ws-kpi-value">{value}</div>
      </div>
    </div>
  );
}

function AudienceOption({
  audience,
  title,
  desc,
  points,
  onPick,
}: {
  audience: WorkScheduleAudience;
  title: string;
  desc: string;
  points: string[];
  onPick: (audience: WorkScheduleAudience) => void;
}) {
  return (
    <button
      type="button"
      className="ws-pick-option"
      style={{ "--ws-accent": AUDIENCE[audience].accent } as CSSProperties}
      onClick={() => onPick(audience)}
    >
      <span className="ws-pick-icon">{AUDIENCE[audience].icon}</span>
      <span className="ws-pick-title">{title}</span>
      <span className="ws-pick-desc">{desc}</span>
      <ul className="ws-pick-list">
        {points.map((point) => <li key={point}>{point}</li>)}
      </ul>
    </button>
  );
}

function FormSection({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="ws-form-section">
      <div className="ws-form-section-title">{icon}{title}</div>
      {children}
    </div>
  );
}

function ShiftCard({
  card,
  onEdit,
  onPeople,
  onDelete,
  deleting,
}: {
  card: WorkScheduleCard;
  onEdit: () => void;
  onPeople: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const audience = audienceOf(card);
  const isHero = audience === "HERO";
  const duration = shiftDurationLabel(card.values.shiftStart, card.values.shiftEnd);
  const people = card.people;

  return (
    <div className="ws-card" style={{ "--ws-color": card.color } as CSSProperties}>
      <div className="ws-card-head">
        <div style={{ minWidth: 0 }}>
          <div className="ws-card-name">{card.name}</div>
          <div className="ws-card-where">
            <EnvironmentOutlined /> {card.scope === "GLOBAL" ? "Everywhere" : card.label}
            {card.scope !== "HUB" && ` · ${card.hubsCovered} hub${card.hubsCovered === 1 ? "" : "s"}`}
          </div>
        </div>
        <div style={{ display: "flex", gap: 2, flexShrink: 0 }}>
          <Tooltip title="Edit">
            <Button type="text" size="small" icon={<EditOutlined />} onClick={onEdit} />
          </Tooltip>
          <Popconfirm
            title="Remove this shift?"
            description={people.total > 0 ? `${people.total} ${people.total === 1 ? "person is" : "people are"} on it and will have no shift.` : undefined}
            okText="Remove"
            okButtonProps={{ danger: true }}
            onConfirm={onDelete}
          >
            <Tooltip title="Remove">
              <Button type="text" size="small" danger icon={<DeleteOutlined />} loading={deleting} />
            </Tooltip>
          </Popconfirm>
        </div>
      </div>

      <div className="ws-card-time">
        <span className="ws-card-hours">{formatTime12h(card.values.shiftStart)} – {formatTime12h(card.values.shiftEnd)}</span>
        {duration && <span className="ws-card-duration">{duration}</span>}
      </div>

      <div className="ws-chips">
        <span className="ws-chip"><CalendarOutlined />{weekdayList(card.values.weeklyOffs)} off</span>
        {isHero && (card.bookingEnabled ? (
          <span className="ws-chip ws-chip--good"><ShopOutlined />Bookings open</span>
        ) : (
          <span className="ws-chip"><StopOutlined />No bookings</span>
        ))}
        {(card.fullDayMinHours != null || card.halfDayMinHours != null) && (
          <span className="ws-chip"><FieldTimeOutlined />
            {[
              card.fullDayMinHours != null ? `Full ${card.fullDayMinHours}h` : null,
              card.halfDayMinHours != null ? `half ${card.halfDayMinHours}h` : null,
            ].filter(Boolean).join(" · ")}
          </span>
        )}
        {card.lateRuleEnabled && (
          <span className="ws-chip"><ClockCircleOutlined />
            {isHero
              ? `Late approval after +${card.lateCutoffMinutes ?? 15} min`
              : `Late after +${card.lateCutoffMinutes ?? 15} min · ${card.lateFreeDaysPerMonth ?? 5} free/month`}
          </span>
        )}
        {/*
          Only shown when the shift is actually narrowed. A chip reading "all
          services" on every card would be noise on the one thing this row is
          meant to make noticeable.
        */}
        {isHero && (card.services?.length ?? 0) > 0 && (
          <Tooltip title={card.services.map((service) => service.name).join(", ")}>
            <span className="ws-chip ws-chip--accent">
              {card.services.length} service{card.services.length === 1 ? "" : "s"} only
            </span>
          </Tooltip>
        )}
      </div>

      <div className="ws-card-foot">
        <button type="button" className="ws-people-link" onClick={onPeople} disabled={people.total === 0}>
          {people.names.length > 0 ? (
            <Avatar.Group max={{ count: 4 }} size="small">
              {people.names.map((name) => (
                <Avatar key={name} size="small" style={{ backgroundColor: card.color }}>{initials(name)}</Avatar>
              ))}
            </Avatar.Group>
          ) : (
            <TeamOutlined />
          )}
          <span>{peopleSummary(card)}</span>
        </button>
        <span className={`ws-audience ws-audience--${audience}`}>{AUDIENCE[audience].icon}{AUDIENCE[audience].label}</span>
      </div>
    </div>
  );
}

function PeopleModal({ card, onClose }: { card: WorkScheduleCard | null; onClose: () => void }) {
  const people = card?.people.list ?? [];
  return (
    <Modal title={card ? `On ${card.name}` : "People"} open={Boolean(card)} onCancel={onClose} footer={null} width={480} destroyOnHidden>
      {people.length === 0 ? (
        <Empty description="Nobody on this shift yet" />
      ) : (
        <List
          dataSource={people}
          renderItem={(person: SchedulePerson) => (
            <List.Item>
              <List.Item.Meta
                avatar={<Avatar style={{ backgroundColor: card?.color }}>{initials(person.name)}</Avatar>}
                title={<span>{person.name} {person.kind === "EMPLOYEE" && card && audienceOf(card) === "HERO" && <Tag>Staff</Tag>}</span>}
                description={[person.subtitle, person.hubName].filter(Boolean).join(" · ")}
              />
            </List.Item>
          )}
        />
      )}
    </Modal>
  );
}

function ColorSwatches({ value, onChange }: { value?: string; onChange?: (value: string) => void }) {
  return (
    <div className="ws-swatches">
      {COLOR_SWATCHES.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`Colour ${color}`}
          className={`ws-swatch${value === color ? " ws-swatch--active" : ""}`}
          style={{ background: color }}
          onClick={() => onChange?.(color)}
        />
      ))}
    </div>
  );
}

function TimePickerField({ value, onChange }: { value?: string; onChange?: (value: string) => void }) {
  const dayjsValue: Dayjs | undefined = value ? dayjs(value, "HH:mm") : undefined;
  return (
    <TimePicker
      format="h:mm A"
      minuteStep={15}
      needConfirm={false}
      value={dayjsValue}
      onChange={(date) => onChange?.(date ? date.format("HH:mm") : "")}
      style={{ width: "100%" }}
    />
  );
}

function peopleSummary(card: WorkScheduleCard) {
  const { total, heroes, employees } = card.people;
  if (total === 0) return "Nobody assigned";
  if (audienceOf(card) === "STAFF") return `${employees} staff`;
  return employees > 0
    ? `${heroes} hero${heroes === 1 ? "" : "es"} + ${employees} staff`
    : `${heroes} hero${heroes === 1 ? "" : "es"}`;
}

function shiftDurationLabel(start?: string, end?: string) {
  if (!start || !end) return null;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  const minutes = eh * 60 + em - (sh * 60 + sm);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function prettyRole(role: string) {
  return role.toLowerCase().split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
}

function weekdayList(days: string[]) {
  const sorted = WEEKDAY_ORDER.filter((day) => days.includes(day));
  return sorted.length ? sorted.map((day) => WEEKDAY_SHORT[day]).join(", ") : "No day";
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase()).join("") || "J";
}

function weeklyOffsForScope(
  holidays: Holiday[],
  hubs: Array<{ id: number; city: { stateId: number } }>,
  scope: OperationalScope | undefined,
  stateId: number | undefined,
  hubId: number | undefined,
  fallback: string[],
) {
  const targetStateId = scope === "HUB"
    ? hubs.find((hub) => hub.id === hubId)?.city.stateId
    : scope === "STATE"
      ? stateId
      : undefined;
  const selected = holidays
    .filter((holiday) => holiday.type === "WEEKLY_HOLIDAY" && holiday.weekday)
    .filter((holiday) => holiday.stateId == null || holiday.stateId === targetStateId)
    .map((holiday) => holiday.weekday as string);
  const days = selected.length > 0 ? selected : fallback;
  return WEEKDAY_ORDER.filter((day) => days.includes(day));
}
