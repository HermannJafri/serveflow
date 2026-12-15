"use client";

import { useMemo, useState } from "react";
import { Avatar, Button, Card, DatePicker, Empty, Grid, Progress, Space, Tag, Tooltip, Typography } from "antd";
import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  CoffeeOutlined,
  EnvironmentOutlined,
  FieldTimeOutlined,
  LeftOutlined,
  RightOutlined,
  StarOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import type { AttendanceMonth, AttendanceMonthDay, DayOutcome } from "../services/hra-service";

const { Text, Title } = Typography;

/**
 * How each day reads, the same words and colours everywhere a month is shown:
 * My Attendance and the Staff Attendance calendar. The outcome itself comes
 * from the server (staffDayOutcome), so this only decides how it looks.
 */
export const OUTCOME_META: Record<DayOutcome, { label: string; color: string; tint: string }> = {
  PRESENT:        { label: "Present",        color: "var(--jf-success)", tint: "rgba(22,163,74,0.12)" },
  LATE:           { label: "Late",           color: "var(--jf-warning)", tint: "rgba(217,119,6,0.13)" },
  HALF_DAY:       { label: "Half day",       color: "var(--jf-warning)", tint: "rgba(202,138,4,0.13)" },
  ABSENT_MARKED:  { label: "Absent",         color: "var(--jf-danger)", tint: "rgba(220,38,38,0.11)" },
  NOT_CHECKED_IN: { label: "Absent",         color: "var(--jf-danger)", tint: "rgba(220,38,38,0.11)" },
  ON_LEAVE:       { label: "On leave",       color: "var(--jf-info)", tint: "rgba(37,99,235,0.12)" },
  HOLIDAY:        { label: "Holiday / off",  color: "var(--jf-primary-text)", tint: "rgba(124,58,237,0.11)" },
  NOT_EMPLOYED:   { label: "Not employed",   color: "var(--jf-text-muted)", tint: "transparent" },
  UPCOMING:       { label: "Upcoming",       color: "var(--jf-text-muted)", tint: "transparent" },
};

/** The legend: one entry per distinct label, in reading order. */
const LEGEND: DayOutcome[] = ["PRESENT", "LATE", "HALF_DAY", "ABSENT_MARKED", "ON_LEAVE", "HOLIDAY"];

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Today, before check-in, is not an absence yet — the day is not over. */
function dayMeta(day: AttendanceMonthDay, today: string) {
  if (day.outcome === "NOT_CHECKED_IN" && day.date === today) {
    return { label: "Not checked in yet", color: "var(--jf-text-secondary)", tint: "rgba(100,116,139,0.10)" };
  }
  return OUTCOME_META[day.outcome];
}

export function formatMinutes(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

function workedMinutes(record: AttendanceMonthDay["record"]) {
  if (!record?.checkOutAt) return null;
  return Math.max(0, dayjs(record.checkOutAt).diff(dayjs(record.checkInAt), "minute"));
}

// ── Month switcher ───────────────────────────────────────────────────────────

export function MonthSwitcher({ value, onChange }: { value: Dayjs; onChange: (month: Dayjs) => void }) {
  const current = dayjs().startOf("month");
  const atCurrent = !value.isBefore(current, "month");
  return (
    <Space.Compact>
      <Button icon={<LeftOutlined />} onClick={() => onChange(value.subtract(1, "month"))} aria-label="Previous month" />
      <DatePicker
        picker="month"
        value={value}
        allowClear={false}
        format="MMMM YYYY"
        disabledDate={(d) => d.isAfter(current, "month")}
        onChange={(d) => d && onChange(d.startOf("month"))}
        style={{ width: 160 }}
      />
      <Button icon={<RightOutlined />} disabled={atCurrent} onClick={() => onChange(value.add(1, "month"))} aria-label="Next month" />
      {!atCurrent ? <Button onClick={() => onChange(current)}>This month</Button> : null}
    </Space.Compact>
  );
}

// ── Header: who, and how today stands ────────────────────────────────────────

export function EmployeeHeader({ data, extra }: { data: AttendanceMonth; extra?: React.ReactNode }) {
  const { employee } = data;
  const todayDay = data.days.find((d) => d.date === data.today);
  const meta = todayDay ? dayMeta(todayDay, data.today) : null;
  const record = todayDay?.record;
  return (
    <Card styles={{ body: { padding: 18 } }} style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <Avatar src={employee.profilePhotoUrl ?? undefined} size={56} style={{ background: "var(--jf-primary)", fontSize: 22 }}>
          {employee.name?.[0]?.toUpperCase()}
        </Avatar>
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <Title level={4} style={{ margin: 0 }}>{employee.name}</Title>
          <Space size={[6, 4]} wrap style={{ marginTop: 4 }}>
            {employee.employeeCode ? <Tag>{employee.employeeCode}</Tag> : null}
            {employee.designation ? <Text type="secondary">{employee.designation}</Text> : null}
            {employee.hub || employee.city ? (
              <Text type="secondary"><EnvironmentOutlined /> {[employee.hub, employee.city].filter(Boolean).join(" · ")}</Text>
            ) : null}
          </Space>
        </div>
        {meta && todayDay && data.month === data.today.slice(0, 7) ? (
          <div
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              background: meta.tint,
              border: `1px solid color-mix(in srgb, ${meta.color} 20%, transparent)`,
              minWidth: 190,
            }}
          >
            <Text type="secondary" style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 0.4 }}>Today</Text>
            <div style={{ fontWeight: 600, color: meta.color, fontSize: 15 }}>{meta.label}</div>
            {record ? (
              <Text type="secondary" style={{ fontSize: 12 }}>
                In {dayjs(record.checkInAt).format("HH:mm")}
                {record.checkOutAt && record.checkoutReason !== "PUNCH_OUT_MISSED"
                  ? ` · Out ${dayjs(record.checkOutAt).format("HH:mm")}`
                  : " · still in"}
              </Text>
            ) : todayDay.holiday ? (
              <Text type="secondary" style={{ fontSize: 12 }}>{todayDay.holiday}</Text>
            ) : null}
          </div>
        ) : null}
        {extra}
      </div>
    </Card>
  );
}

// ── KPI tiles ────────────────────────────────────────────────────────────────

function Kpi({ icon, label, value, hint, color }: { icon: React.ReactNode; label: string; value: React.ReactNode; hint?: string; color: string }) {
  return (
    <Card size="small" styles={{ body: { padding: 14 } }} style={{ height: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div
          style={{
            width: 38, height: 38, borderRadius: 10, display: "grid", placeItems: "center",
            background: "color-mix(in srgb, currentColor 12%, transparent)", color, fontSize: 17, flexShrink: 0,
          }}
        >
          {icon}
        </div>
        <div style={{ minWidth: 0 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
          <div style={{ fontSize: 20, fontWeight: 650, lineHeight: 1.2 }}>{value}</div>
          {hint ? <Text type="secondary" style={{ fontSize: 11 }}>{hint}</Text> : null}
        </div>
      </div>
    </Card>
  );
}

export function MonthKpis({ data }: { data: AttendanceMonth }) {
  const s = data.summary;
  const rateColor = s.rate == null ? "var(--jf-text-muted)" : s.rate >= 90 ? "var(--jf-success)" : s.rate >= 75 ? "var(--jf-warning)" : "var(--jf-danger)";
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
        gap: 12,
        marginBottom: 16,
      }}
    >
      <Card size="small" styles={{ body: { padding: 14 } }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Progress
            type="circle"
            size={46}
            percent={s.rate ?? 0}
            strokeColor={rateColor}
            format={() => null}
          />
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>Attendance</Text>
            <div style={{ fontSize: 20, fontWeight: 650, lineHeight: 1.2, color: rateColor }}>
              {s.rate == null ? "—" : `${s.rate}%`}
            </div>
            <Text type="secondary" style={{ fontSize: 11 }}>{s.attended} of {s.expected} working days</Text>
          </div>
        </div>
      </Card>
      <Kpi icon={<CheckCircleOutlined />} label="Present" value={s.present} color="var(--jf-success)" />
      <Kpi icon={<ClockCircleOutlined />} label="Late" value={s.late} color="var(--jf-warning)" />
      {data.lateRule?.enabled ? (
        <Kpi
          icon={<CloseCircleOutlined />}
          label={`LOP from late (${Math.min(data.lateRule.counted, data.lateRule.freeLateDaysPerMonth)}/${data.lateRule.freeLateDaysPerMonth} free used)`}
          value={data.lateRule.lop}
          color="var(--jf-danger)"
        />
      ) : null}
      <Kpi icon={<FieldTimeOutlined />} label="Half day" value={s.halfDay} color="var(--jf-warning)" />
      <Kpi icon={<CoffeeOutlined />} label="On leave" value={s.onLeave} color="var(--jf-info)" />
      <Kpi icon={<CloseCircleOutlined />} label="Absent" value={s.absent} color="var(--jf-danger)" />
      <Kpi icon={<StarOutlined />} label="Holidays / off" value={s.holiday} color="var(--jf-primary-text)" />
      <Kpi icon={<CalendarOutlined />} label="Hours worked" value={formatMinutes(s.workedMinutes)} color="#0891b2" />
    </div>
  );
}

// ── Calendar grid + the chosen day ──────────────────────────────────────────

export function MonthCalendar({ data }: { data: AttendanceMonth }) {
  const screens = Grid.useBreakpoint();
  const compact = !screens.md;
  const [selected, setSelected] = useState<string>(() =>
    data.days.some((d) => d.date === data.today) ? data.today : data.days[0]?.date,
  );
  const selectedDay = data.days.find((d) => d.date === selected) ?? data.days[0];

  // Leading blanks so the 1st lands under its weekday (Monday first).
  const lead = useMemo(() => (dayjs(`${data.month}-01`).day() + 6) % 7, [data.month]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "minmax(0, 1fr) 280px", gap: 16 }}>
      <Card size="small" styles={{ body: { padding: compact ? 8 : 14 } }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: compact ? 4 : 6 }}>
          {WEEKDAYS.map((w) => (
            <div key={w} style={{ textAlign: "center", fontSize: 11, fontWeight: 600, color: "var(--jf-text-secondary)", paddingBottom: 4 }}>
              {compact ? w[0] : w}
            </div>
          ))}
          {Array.from({ length: lead }, (_, i) => <div key={`lead-${i}`} />)}
          {data.days.map((day) => {
            const meta = dayMeta(day, data.today);
            const isToday = day.date === data.today;
            const isSelected = day.date === selectedDay?.date;
            const muted = day.outcome === "UPCOMING" || day.outcome === "NOT_EMPLOYED";
            const r = day.record;
            return (
              <Tooltip key={day.date} title={compact ? meta.label : undefined}>
                <button
                  type="button"
                  onClick={() => setSelected(day.date)}
                  style={{
                    all: "unset",
                    cursor: "pointer",
                    boxSizing: "border-box",
                    minHeight: compact ? 46 : 78,
                    padding: compact ? 4 : 8,
                    borderRadius: 8,
                    background: meta.tint,
                    border: isSelected
                      ? `2px solid ${meta.color === "var(--jf-text-muted)" ? "var(--jf-primary)" : meta.color}`
                      : isToday ? "2px dashed var(--jf-primary)" : "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))",
                    opacity: muted ? 0.6 : 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: 2,
                    overflow: "hidden",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontWeight: isToday ? 700 : 600, fontSize: compact ? 12 : 13 }}>{Number(day.date.slice(8))}</span>
                    {!muted ? <span style={{ width: 7, height: 7, borderRadius: "50%", background: meta.color }} /> : null}
                  </div>
                  {!compact && !muted ? (
                    <>
                      <span style={{ fontSize: 11, fontWeight: 600, color: meta.color, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                        {day.outcome === "HOLIDAY" && day.holiday ? day.holiday : meta.label}
                      </span>
                      {/* A holiday lost to the sandwich rule shows as absent;
                          name it, so it does not read as an ordinary missed day. */}
                      {day.outcome !== "HOLIDAY" && day.holiday?.endsWith("absent both sides") ? (
                        <span style={{ fontSize: 10, fontWeight: 600, color: "var(--jf-primary-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {day.holiday.split(":")[0]} · unpaid
                        </span>
                      ) : null}
                      {day.late?.lop || day.late?.informed ? (
                        <span style={{ fontSize: 10, fontWeight: 700, color: day.late.lop ? "var(--jf-danger)" : "var(--jf-info)" }}>
                          {day.late.lop ? "LOP" : "Informed"}
                        </span>
                      ) : null}
                      {r ? (
                        <span style={{ fontSize: 10.5, color: "var(--jf-text-secondary)", whiteSpace: "nowrap" }}>
                          {dayjs(r.checkInAt).format("HH:mm")}–
                          {r.checkOutAt && r.checkoutReason !== "PUNCH_OUT_MISSED" ? dayjs(r.checkOutAt).format("HH:mm") : "··"}
                        </span>
                      ) : null}
                    </>
                  ) : null}
                </button>
              </Tooltip>
            );
          })}
        </div>
        <Space size={[14, 6]} wrap style={{ marginTop: 12 }}>
          {LEGEND.map((key) => (
            <Space key={key} size={5}>
              <span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 3, background: OUTCOME_META[key].color }} />
              <Text type="secondary" style={{ fontSize: 12 }}>{OUTCOME_META[key].label}</Text>
            </Space>
          ))}
        </Space>
      </Card>
      {selectedDay ? <DayDetail day={selectedDay} today={data.today} /> : null}
    </div>
  );
}

function DayDetail({ day, today }: { day: AttendanceMonthDay; today: string }) {
  const meta = dayMeta(day, today);
  const r = day.record;
  const missed = r?.checkoutReason === "PUNCH_OUT_MISSED";
  const minutes = workedMinutes(r);
  const row = (label: string, value: React.ReactNode) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "7px 0", borderBottom: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))" }}>
      <Text type="secondary">{label}</Text>
      <span style={{ textAlign: "right" }}>{value}</span>
    </div>
  );
  return (
    <Card size="small" title={dayjs(day.date).format("dddd, D MMM YYYY")} style={{ alignSelf: "start" }}>
      <div style={{ padding: "8px 12px", borderRadius: 8, background: meta.tint, color: meta.color, fontWeight: 600, marginBottom: 8 }}>
        {meta.label}
        {day.holiday ? <div style={{ fontWeight: 400, fontSize: 12 }}>{day.holiday}</div> : null}
      </div>
      {r ? (
        <>
          {row("Check-in", <Text strong>{dayjs(r.checkInAt).format("hh:mm A")}</Text>)}
          {row(
            "Check-out",
            missed ? <Tag color="orange" style={{ margin: 0 }}><WarningOutlined /> Never punched out</Tag>
              : r.checkOutAt ? <Text strong>{dayjs(r.checkOutAt).format("hh:mm A")}</Text>
              : <Tag style={{ margin: 0 }}>Not yet</Tag>,
          )}
          {row("Worked", minutes == null ? "—" : `${formatMinutes(minutes)}${missed ? " (to shift end)" : ""}`)}
          {row("Distance from hub", r.hubDistanceMeters != null ? `${r.hubDistanceMeters} m` : "—")}
        </>
      ) : (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={day.outcome === "UPCOMING" ? "This day is still ahead" : "No check-in on this day"} />
      )}
    </Card>
  );
}
