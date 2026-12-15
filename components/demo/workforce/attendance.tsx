"use client";
import { LeaveDesk } from "./leaves";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import {
  checkIn,
  checkOut,
  getMyAttendance,
  getTodayAttendance,
  listAttendance,
  setStaffDayOverride,
  type AttendanceRecord,
} from "@/features/hra/services/hra-service";
import { indiaDay, shift } from "@/services/demo/seed";
import {
  css,
  Heading,
  Metrics,
  Grid,
  Panel,
  ErrorText,
  useFilters,
  useSave,
  size,
  dayLabel,
} from "../operations/common";
import { Options, label, StaffPicker } from "./shared";
const time = (v?: string | null) =>
  v
    ? new Date(v).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
export function MyAttendanceView() {
  const [month, setMonth] = useState(indiaDay().slice(0, 7));
  const { page, change, bind, filters } = useFilters();
  const today = useQuery({ queryKey: ["hra-attendance-today"], queryFn: getTodayAttendance });
  const report = useQuery({ queryKey: ["workforce", "mine", month], queryFn: () => getMyAttendance(month) });
  const save = useSave(() => setMonth(indiaDay().slice(0, 7)));
  const row = today.data,
    s = report.data?.summary;
  const days = (report.data?.days ?? [])
    .filter(
      (d) =>
        (d.date <= indiaDay() || d.outcome === "ON_LEAVE") &&
        (!filters.status || filters.status === d.outcome),
    )
    .reverse()
    .map((d, i) => ({ ...d, id: i + 1 }));
  return (
    <div className={css.space}>
      <Heading title="My attendance" sub="Local check-in simulation · All times in India Standard Time" />
      <div className={css.section}>
        <div className={css.line}>
          <div>
            <h3>{dayLabel(indiaDay())}</h3>
            <small>
              {row
                ? label(row.status) + " · " + time(row.checkInAt) + " – " + time(row.checkOutAt)
                : "No check-in recorded"}
            </small>
          </div>
          <div className={css.actions}>
            <a className={css.action} href="#my-leave">
              Leave &amp; balances
            </a>
            <button
              className={css.primary}
              disabled={save.isPending || !today.isSuccess || !!row?.checkOutAt || !!(row && !row.checkInAt)}
              onClick={() => save.mutate(() => (row ? checkOut({}) : checkIn({})))}
            >
              {row?.checkOutAt
                ? "Checked out"
                : row?.checkInAt
                  ? "Check out"
                  : row
                    ? "Unavailable"
                    : "Check in"}
            </button>
          </div>
        </div>
        <ErrorText error={today.error || save.error} />
      </div>
      {s && (
        <Metrics
          values={[
            ["Present", s.present],
            ["Late", s.late],
            ["Half days", s.halfDay],
            ["Absent", s.absent],
            ["On leave", s.onLeave],
          ]}
        />
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <label>
            Month
            <input
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) {
                  setMonth(e.target.value);
                  change(1);
                }
              }}
            />
          </label>
          <select aria-label="Outcome" {...bind("status")}>
            <option value="">All outcomes</option>
            <Options
              values={[
                "PRESENT",
                "LATE",
                "HALF_DAY",
                "ABSENT_MARKED",
                "HOLIDAY",
                "ON_LEAVE",
                "NOT_CHECKED_IN",
              ]}
            />
          </select>
          <small>
            {s
              ? Math.floor(s.workedMinutes / 60) + "h " + (s.workedMinutes % 60) + "m recorded this month"
              : ""}
          </small>
        </div>
        <Grid
          rows={days.slice((page - 1) * size, page * size)}
          total={days.length}
          page={page}
          change={change}
          loading={report.isPending}
          error={report.error}
          retry={report.refetch}
          cols={[
            ["Date", (d) => dayLabel(d.date)],
            ["Outcome", (d) => d.holiday ?? label(d.outcome)],
            ["In", (d) => time(d.record?.checkInAt)],
            ["Out", (d) => time(d.record?.checkOutAt)],
          ]}
        />
      </div>
      <div id="my-leave" className={css.space}>
        <LeaveDesk mine />
      </div>
    </div>
  );
}
export function LeavesTabsView() {
  const [requests, setRequests] = useState(false);
  return (
    <div className={css.space}>
      <Heading title="Leaves & attendance" sub="Staff attendance and time away from work" />
      <div className={css.actions}>
        <button
          aria-pressed={!requests}
          className={!requests ? css.primary : ""}
          onClick={() => setRequests(false)}
        >
          Staff attendance
        </button>
        <button
          aria-pressed={requests}
          className={requests ? css.primary : ""}
          onClick={() => setRequests(true)}
        >
          Leave requests
        </button>
      </div>
      {requests ? <LeaveDesk /> : <TeamAttendance />}
    </div>
  );
}
function TeamAttendance() {
  const { isSuperAdmin } = useAccess();
  const { page, change, filters, bind } = useFilters({ fromDate: shift(indiaDay(), -6), toDate: indiaDay() });
  const [edit, setEdit] = useState<AttendanceRecord>();
  const save = useSave(() => setEdit(undefined));
  const report = useQuery({
    queryKey: ["workforce", "team", filters, page],
    queryFn: () => listAttendance({ ...filters, page, limit: size }),
  });
  const summary = (report.data as { summary?: Record<string, number> })?.summary;
  return (
    <>
      {summary && (
        <Metrics
          values={[
            ["Present", summary.present],
            ["Late", summary.late],
            ["Half days", summary.halfDay],
            ["Absent", summary.absent],
            ["On leave", summary.onLeave],
          ]}
        />
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <StaffPicker {...bind("userId")} />
          <label>
            From
            <input type="date" {...bind("fromDate")} />
          </label>
          <label>
            To
            <input type="date" {...bind("toDate")} />
          </label>
          <select aria-label="Status" {...bind("status")}>
            <option value="">All outcomes</option>
            <Options values={["PRESENT", "LATE", "ABSENT", "HALF_DAY", "ON_LEAVE", "WEEKLY_OFF"]} />
          </select>
        </div>
        <Grid
          rows={report.data?.records ?? []}
          page={page}
          change={change}
          total={report.data?.total ?? 0}
          loading={report.isPending}
          error={report.error}
          retry={report.refetch}
          cols={[
            [
              "Employee",
              (a) => (
                <>
                  {a.user?.name}
                  <small>{a.user?.hub?.name}</small>
                </>
              ),
            ],
            ["Day", (a) => dayLabel(a.attendanceDate)],
            [
              "Outcome",
              (a) => (
                <>
                  {label(a.status)}
                  <small>{a.notes}</small>
                </>
              ),
            ],
            ["In", (a) => time(a.checkInAt)],
            ["Out", (a) => time(a.checkOutAt)],
            [
              "Review",
              (a) =>
                isSuperAdmin && (a.checkOutAt || a.status === "ABSENT") ? (
                  <button
                    className={css.link}
                    onClick={() => {
                      save.reset();
                      setEdit(a);
                    }}
                  >
                    Correct day
                  </button>
                ) : (
                  "—"
                ),
            ],
          ]}
        />
      </div>
      {edit && (
        <Panel title="Correct attendance" close={() => setEdit(undefined)}>
          <p>
            {edit.user?.name} · {dayLabel(edit.attendanceDate)}
          </p>
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              save.mutate(() =>
                setStaffDayOverride(
                  edit.id,
                  (f.get("status") || null) as Parameters<typeof setStaffDayOverride>[1],
                  String(f.get("note")),
                ),
              );
            }}
          >
            <label>
              Outcome
              <select name="status">
                <Options values={["FULL_DAY", "HALF_DAY", "ABSENT"]} />
                <option value="">Restore original</option>
              </select>
            </label>
            <label>
              Reason
              <input name="note" required />
            </label>
            <ErrorText error={save.error} />
            <button className={css.primary} disabled={save.isPending}>
              Save correction
            </button>
          </form>
        </Panel>
      )}
    </>
  );
}
