"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button, Popover, Space, Tag, Typography } from "antd";
import { CalendarOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { listCelebrations, listHolidays, type Celebration, type Holiday } from "@/features/hra/services/hra-service";

const { Text } = Typography;

// Birthdays and joining days sit alongside holidays on the same grid, in their
// own two colours so a day that is both still reads as both.
const CELEBRATION_META: Record<Celebration["kind"], { label: string; color: string; dot: string }> = {
  BIRTHDAY: { label: "Birthday", color: "purple", dot: "#803ba3" },
  WORK_ANNIVERSARY: { label: "Joined", color: "green", dot: "#059669" },
};

const TYPE_META: Record<Holiday["type"], { label: string; color: string; dot: string }> = {
  WEEKLY_HOLIDAY: { label: "Weekly holiday", color: "blue", dot: "#2563eb" },
  PUBLIC_HOLIDAY: { label: "Public holiday", color: "red", dot: "#dc2626" },
  CELEBRATION: { label: "Celebration", color: "gold", dot: "#d97706" },
  NATIONAL: { label: "Public holiday", color: "red", dot: "#dc2626" },
  REGIONAL: { label: "Public holiday", color: "red", dot: "#dc2626" },
  COMPANY: { label: "Weekly holiday", color: "blue", dot: "#2563eb" },
  OPTIONAL: { label: "Celebration", color: "gold", dot: "#d97706" },
};

export function HeaderCalendarWidget() {
  const [now, setNow] = useState(() => dayjs());
  const [viewMonth, setViewMonth] = useState(() => dayjs().startOf("month"));
  const [selectedDate, setSelectedDate] = useState(() => dayjs());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(dayjs()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const { data: holidays = [] } = useQuery({
    queryKey: ["header-holidays", viewMonth.year()],
    queryFn: () => listHolidays({ year: viewMonth.year() }),
    staleTime: 5 * 60_000,
  });

  const holidaysByDate = useMemo(() => {
    const map = new Map<string, Holiday[]>();
    for (const holiday of holidays) {
      if (holiday.type === "WEEKLY_HOLIDAY" && holiday.weekday) {
        for (const date of datesInYear(viewMonth.year())) {
          if (weekdayCode(date) === holiday.weekday) {
            const key = date.format("YYYY-MM-DD");
            if (!map.has(key)) map.set(key, []);
            map.get(key)!.push(holiday);
          }
        }
      } else {
        const key = dayjs(holiday.date).format("YYYY-MM-DD");
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push(holiday);
      }
    }
    return map;
  }, [holidays, viewMonth]);

  // Every active hero and employee in all three states — the calendar is how
  // one state's team finds out it is someone's day in another.
  const { data: celebrations = [] } = useQuery({
    queryKey: ["header-celebrations", viewMonth.year(), viewMonth.month() + 1],
    queryFn: () => listCelebrations(viewMonth.month() + 1),
    staleTime: 30 * 60_000,
  });

  const celebrationsByDay = useMemo(() => {
    const map = new Map<number, Celebration[]>();
    for (const celebration of celebrations) {
      if (!map.has(celebration.day)) map.set(celebration.day, []);
      map.get(celebration.day)!.push(celebration);
    }
    return map;
  }, [celebrations]);

  /** The month's celebrations only apply to cells actually in that month. */
  const celebrationsOn = (date: Dayjs) =>
    date.month() === viewMonth.month() ? (celebrationsByDay.get(date.date()) ?? []) : [];

  const selectedEvents = holidaysByDate.get(selectedDate.format("YYYY-MM-DD")) ?? [];
  const selectedCelebrations = celebrationsOn(selectedDate);

  const content = (
    <div className="header-calendar-panel">
      <div className="header-calendar-top">
        <Button size="small" type="text" aria-label="Previous month" icon={<LeftOutlined />} onClick={() => setViewMonth((m) => m.subtract(1, "month"))} />
        <div>
          <Text strong>{viewMonth.format("MMMM YYYY")}</Text>
          <div><Text type="secondary" style={{ fontSize: 12 }}>{now.format("dddd, DD MMM")}</Text></div>
        </div>
        <Button size="small" type="text" aria-label="Next month" icon={<RightOutlined />} onClick={() => setViewMonth((m) => m.add(1, "month"))} />
      </div>

      <div className="header-calendar-weekdays">
        {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => <span key={`${day}-${index}`}>{day}</span>)}
      </div>
      <div className="header-calendar-grid">
        {calendarCells(viewMonth).map((date) => {
          const key = date.format("YYYY-MM-DD");
          const events = holidaysByDate.get(key) ?? [];
          const days = celebrationsOn(date);
          const isMuted = date.month() !== viewMonth.month();
          const isToday = date.isSame(now, "day");
          const isSelected = date.isSame(selectedDate, "day");
          return (
            <button
              key={key}
              aria-label={date.format("D MMMM YYYY")}
              aria-pressed={isSelected}
              type="button"
              className={[
                "header-calendar-day",
                isMuted ? "is-muted" : "",
                isToday ? "is-today" : "",
                isSelected ? "is-selected" : "",
              ].filter(Boolean).join(" ")}
              onClick={() => {
                setSelectedDate(date);
                if (date.month() !== viewMonth.month()) setViewMonth(date.startOf("month"));
              }}
            >
              <span>{date.date()}</span>
              {(events.length > 0 || days.length > 0) && (
                <span className="header-calendar-dots">
                  {events.slice(0, 2).map((event) => (
                    <i key={`${event.id}-${event.type}`} style={{ background: TYPE_META[event.type].dot }} />
                  ))}
                  {/* One dot per kind, not per person: a day with nine
                      birthdays would otherwise push the row out of the cell. */}
                  {(["BIRTHDAY", "WORK_ANNIVERSARY"] as const)
                    .filter((kind) => days.some((day) => day.kind === kind))
                    .map((kind) => (
                      <i key={kind} style={{ background: CELEBRATION_META[kind].dot }} />
                    ))}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <Space wrap size={6} style={{ marginTop: 12 }}>
        <Badge color="#2563eb" text={<Text style={{ fontSize: 12 }}>Weekly</Text>} />
        <Badge color="#dc2626" text={<Text style={{ fontSize: 12 }}>Public</Text>} />
        <Badge color="#d97706" text={<Text style={{ fontSize: 12 }}>Celebration</Text>} />
        <Badge color="#803ba3" text={<Text style={{ fontSize: 12 }}>Birthday</Text>} />
        <Badge color="#059669" text={<Text style={{ fontSize: 12 }}>Joined</Text>} />
      </Space>

      <div className="header-calendar-events">
        <Text strong>{selectedDate.format("DD MMM YYYY")}</Text>
        {selectedEvents.length === 0 && selectedCelebrations.length === 0 ? (
          <div><Text type="secondary" style={{ fontSize: 12 }}>Nothing on this day</Text></div>
        ) : (
          <Space direction="vertical" size={6} style={{ width: "100%", marginTop: 8 }}>
            {selectedEvents.map((event) => (
              <div className="header-calendar-event" key={event.id}>
                <Tag color={TYPE_META[event.type].color}>{TYPE_META[event.type].label}</Tag>
                <Text>{event.name}</Text>
              </div>
            ))}
            {selectedCelebrations.map((person) => (
              <div className="header-calendar-event" key={person.id}>
                <Tag color={CELEBRATION_META[person.kind].color}>{CELEBRATION_META[person.kind].label}</Tag>
                <Text>{person.name}</Text>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  {[
                    person.personType === "HERO" ? "Hero" : (person.role ?? "Employee"),
                    person.state,
                    yearsLabel(person, selectedDate),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              </div>
            ))}
          </Space>
        )}
      </div>
    </div>
  );

  return (
    <Popover classNames={{ root: "jf-desk-popup" }} trigger="click" placement="bottomRight" content={content} arrow={false}>
      <Button className="header-calendar-trigger" aria-label="Open calendar" type="text">
        <Space size={8}>
          <CalendarOutlined />
          <span className="header-calendar-date">{now.format("DD MMM")}</span>
          <span className="header-calendar-time">{now.format("h:mm A")}</span>
        </Space>
      </Button>
    </Popover>
  );
}

function calendarCells(month: Dayjs) {
  const start = month.startOf("month");
  const mondayOffset = (start.day() + 6) % 7;
  const first = start.subtract(mondayOffset, "day");
  return Array.from({ length: 42 }, (_, index) => first.add(index, "day"));
}

function datesInYear(year: number) {
  const first = dayjs(`${year}-01-01`);
  const days = first.endOf("year").diff(first, "day") + 1;
  return Array.from({ length: days }, (_, index) => first.add(index, "day"));
}

function weekdayCode(date: Dayjs) {
  return ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"][date.day()];
}

/**
 * "3 years" on a joining day, counted against the year being looked at. Someone
 * who joined this year gets "new joiner" rather than "0 years", and a birthday
 * gets nothing at all — the API never sends a birth year, so there is no age to
 * print even by accident.
 */
function yearsLabel(person: Celebration, viewing: Dayjs): string | null {
  if (person.kind !== "WORK_ANNIVERSARY" || person.sinceYear == null) return null;
  const years = viewing.year() - person.sinceYear;
  if (years <= 0) return "new joiner";
  return years === 1 ? "1 year" : `${years} years`;
}
