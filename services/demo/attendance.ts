import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { authorize, inScope } from "./session";
import { indiaDay, shift, type Dataset, type Punch, type Staff } from "./seed";
import { forbidden, invalid } from "./errors";
import { between, required, conflict, region, paging, unavailable, unsupported, dateKey } from "./shared";

function record(db: Dataset, a: Punch) {
  const e = db.employees.find((e) => e.id === a.employeeId)!;
  return {
    ...a,
    userId: e.id,
    attendanceDate: a.date,
    notes: a.dayOverrideNote ?? null,
    checkoutReason: null,
    checkInSelfieUrl: null,
    checkInLatitude: null,
    checkInLongitude: null,
    hubDistanceMeters: null,
    checkOutSelfieUrl: null,
    checkOutLatitude: null,
    checkOutLongitude: null,
    checkOutDistanceMeters: null,
    user: {
      id: e.id,
      name: e.name,
      username: e.username,
      employeeCode: "SF-E" + String(e.id).padStart(3, "0"),
      hub: db.hubs.find((h) => h.id === e.hubId),
    },
  };
}
export function monthReport(db: Dataset, e: Staff, month: string) {
  const today = indiaDay(),
    start = dateKey(month + "-01", "month");
  const hub = db.hubs.find((h) => h.id === e.hubId)!;
  const days: {
    date: string;
    outcome: string;
    holiday: string | null;
    record: ReturnType<typeof record> | null;
  }[] = [];
  let workedMinutes = 0;
  for (let date = start; date.startsWith(month); date = shift(date, 1)) {
    const a = db.attendance.find((a) => a.employeeId === e.id && a.date === date);
    const outcome =
      date < e.joiningDate
        ? "NOT_EMPLOYED"
        : a?.leaveId
          ? "ON_LEAVE"
          : date > today
            ? "UPCOMING"
            : !a
              ? "NOT_CHECKED_IN"
              : a.status === "ABSENT"
                ? "ABSENT_MARKED"
                : a.status === "WEEKLY_OFF"
                  ? "HOLIDAY"
                  : a.status;
    if (a?.checkInAt && a.checkOutAt)
      workedMinutes += Math.max(0, Math.floor((Date.parse(a.checkOutAt) - Date.parse(a.checkInAt)) / 60000));
    days.push({
      date,
      outcome,
      holiday: a?.status === "WEEKLY_OFF" ? "Weekly off" : null,
      record: a ? record(db, a) : null,
    });
  }
  const count = (status: string) => days.filter((d) => d.outcome === status).length;
  const present = count("PRESENT"),
    late = count("LATE"),
    halfDay = count("HALF_DAY"),
    onLeave = count("ON_LEAVE"),
    holiday = count("HOLIDAY"),
    absent = count("ABSENT_MARKED");
  const attended = present + late + halfDay,
    expected = attended + absent;
  return {
    month,
    today,
    employee: {
      id: e.id,
      name: e.name,
      employeeCode: "SF-E" + String(e.id).padStart(3, "0"),
      designation: e.department,
      role: e.role,
      profilePhotoUrl: null,
      hub: hub.name,
      city: db.cities.find((c) => c.id === hub.cityId)?.name,
    },
    summary: {
      present,
      late,
      halfDay,
      onLeave,
      holiday,
      absent,
      expected,
      attended,
      workedMinutes,
      rate: expected ? Math.round((100 * attended) / expected) : null,
    },
    days,
  };
}

export function attendance(r: LocalRequest, access: AccessMe) {
  const { db, path, method, body, params } = r;
  const today = indiaDay(),
    userId = access.userId;
  const employee = db.employees.find((e) => e.id === userId)!;
  const current = db.attendance.find((a) => a.employeeId === userId && a.date === today);
  const get = method === "GET";
  const month = params.get("month") ?? today.slice(0, 7);
  if (get && path === "/hra/me/attendance") return monthReport(db, employee, month);
  if (get && path === "/hra/attendance/today") return current ? record(db, current) : null;
  const commit = (a: Punch) => {
    r.changed();
    r.notify("workforce:updated", { employeeId: a.employeeId });
    return record(db, a);
  };
  if (path === "/hra/attendance/check-in" && method === "POST") {
    if (current) conflict("There is already a record for today.");
    if (!employee.isActive || today < employee.joiningDate) forbidden();
    const now = new Date(),
      time = new Date(now.getTime() + 330 * 60000).toISOString().slice(11, 16);
    const a = {
      id: Math.max(0, ...db.attendance.map((a) => a.id)) + 1,
      date: today,
      employeeId: userId,
      status: time > "09:30" ? "LATE" : "PRESENT",
      checkInAt: now.toISOString(),
      checkOutAt: null,
    };
    db.attendance.push(a);
    return commit(a);
  }
  if (path === "/hra/attendance/check-out" && method === "PATCH") {
    if (!current?.checkInAt || current.checkOutAt) conflict("No open check-in for today.");
    current.checkOutAt = new Date(Math.max(Date.now(), Date.parse(current.checkInAt))).toISOString();
    return commit(current);
  }
  authorize(access, "/hra/leaves");
  const staff = path.match(/^\/hra\/attendance\/staff\/(\d+)\/month$/);
  if (get && staff) {
    const e = db.employees.find((e) => e.id === Number(staff[1]) && inScope(access, e.hubId));
    if (!e) return unavailable();
    return monthReport(db, e, month);
  }
  if (get && path === "/hra/attendance") {
    const dates = between(params, "fromDate", "toDate");
    const ids = new Set(db.employees.filter(region(db, access, params)).map((e) => e.id));
    const all = db.attendance
      .filter(
        (a) =>
          ids.has(a.employeeId) &&
          dates(a.date) &&
          (!params.has("userId") || a.employeeId === Number(params.get("userId"))) &&
          (!params.has("status") || a.status === params.get("status")),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    const { items, meta } = paging(all, params, 500);
    const count = (s: string) => all.filter((a) => a.status === s).length;
    return {
      ...meta,
      records: items.map((a) => record(db, a)),
      summary: {
        present: count("PRESENT"),
        late: count("LATE"),
        halfDay: count("HALF_DAY"),
        absent: count("ABSENT"),
        onLeave: count("ON_LEAVE"),
      },
    };
  }
  const edit = path.match(/^\/hra\/attendance\/(\d+)\/day$/);
  if (method === "PATCH" && edit) {
    if (!access.isSuperAdmin) forbidden();
    const a = db.attendance.find((a) => a.id === Number(edit[1]));
    if (!a) return unavailable();
    if ((!a.checkOutAt && a.status !== "ABSENT") || a.status === "ON_LEAVE")
      conflict("Only closed work days can be corrected.");
    const value = body.dayOverride;
    if (value !== null && value !== "FULL_DAY" && value !== "HALF_DAY" && value !== "ABSENT")
      invalid("dayOverride", "Choose a day outcome.");
    a.dayOverrideNote = required(body.note, "reason");
    a.dayOverrideAt = new Date().toISOString();
    a.originalStatus ??= a.status;
    a.dayOverride = value;
    a.status = value === null ? a.originalStatus : value === "FULL_DAY" ? "PRESENT" : value;
    return commit(a);
  }
  return unsupported();
}
