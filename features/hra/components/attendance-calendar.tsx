"use client";

import { Badge, Calendar, Space, Tooltip, Typography } from "antd";
import type { Dayjs } from "dayjs";

const { Text } = Typography;

export type CalendarDayStatus =
  | "PRESENT"
  | "LATE"
  | "HALF_DAY"
  | "ABSENT"
  | "LEAVE"
  | "WEEKLY_OFF"
  | "UPCOMING";

export interface CalendarDayEntry {
  status: CalendarDayStatus;
  note?: string;
}

const STATUS_META: Record<CalendarDayStatus, { color: string; label: string }> = {
  PRESENT:    { color: "#16a34a", label: "Present" },
  LATE:       { color: "#f59e0b", label: "Late" },
  HALF_DAY:   { color: "#eab308", label: "Half Day" },
  ABSENT:     { color: "#dc2626", label: "Absent / missed login" },
  LEAVE:      { color: "#3b82f6", label: "On approved leave" },
  WEEKLY_OFF: { color: "#94a3b8", label: "Weekly off" },
  UPCOMING:   { color: "#d1d5db", label: "Upcoming" },
};

interface AttendanceCalendarProps {
  value: Dayjs;
  onChange: (date: Dayjs) => void;
  /** Day entries keyed by "YYYY-MM-DD". */
  days: Record<string, CalendarDayEntry>;
}

/**
 * Reusable month-grid attendance calendar — color-codes each day so leaves,
 * missed logins, and absences are visible at a glance for one person at a time.
 * Used by both the Hero Attendance and Staff Attendance tabs.
 */
export function AttendanceCalendar({ value, onChange, days }: AttendanceCalendarProps) {
  return (
    <div>
      <Calendar
        value={value}
        onChange={onChange}
        fullscreen={false}
        cellRender={(date, info) => {
          if (info.type !== "date") return info.originNode;
          const entry = days[date.format("YYYY-MM-DD")];
          if (!entry) return null;
          const meta = STATUS_META[entry.status];
          return (
            <Tooltip title={entry.note ?? meta.label}>
              <div style={{ display: "flex", justifyContent: "center", marginTop: 2 }}>
                <Badge color={meta.color} />
              </div>
            </Tooltip>
          );
        }}
      />
      <Space size={14} wrap style={{ marginTop: 10 }}>
        {(Object.keys(STATUS_META) as CalendarDayStatus[]).map((key) => (
          <Space key={key} size={5}>
            <Badge color={STATUS_META[key].color} />
            <Text style={{ fontSize: 12 }} type="secondary">{STATUS_META[key].label}</Text>
          </Space>
        ))}
      </Space>
    </div>
  );
}
