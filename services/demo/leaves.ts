import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import type { Dataset } from "./seed";
import { indiaDay, shift } from "./seed";
import { authorize, inScope } from "./session";
import { conflict, required, dateKey, paging, unavailable, unsupported } from "./shared";
import { forbidden, invalid } from "./errors";

// Fictional annual allocations for the demo, unrelated to compensation.
const quotas = { CASUAL: 8, SICK: 6, PAID: 10 };
type Request = Dataset["leaves"][number];
const lengthOf = (l: Request) =>
  l.isHalfDay ? 0.5 : 1 + (Date.parse(l.toDate) - Date.parse(l.fromDate)) / 86400000;
export function leaves(r: LocalRequest, access: AccessMe) {
  const { db, method, path, body, params } = r;
  const mine = path.startsWith("/hra/me/");
  if (!mine) authorize(access, "/hra/leaves");
  const self = db.employees.find((e) => e.id === access.userId)!;
  const now = new Date().toISOString();
  const eligible = new Date(self.joiningDate);
  eligible.setUTCMonth(eligible.getUTCMonth() + 6);
  const eligibleFrom = eligible.toISOString().slice(0, 10),
    unpaidOnly = indiaDay() < eligibleFrom;
  const get = method === "GET";
  const used = (userId: number, year: string, type: string) =>
    db.leaves
      .filter(
        (l) =>
          l.userId === userId && l.type === type && l.fromDate.startsWith(year) && l.status === "APPROVED",
      )
      .reduce((sum, l) => sum + lengthOf(l), 0);
  if (get && path === "/hra/me/leave-eligibility")
    return {
      eligible: !unpaidOnly,
      reason: unpaidOnly ? "TOO_EARLY" : null,
      joiningDate: self.joiningDate,
      eligibleFrom,
      unpaidOnly,
      message: unpaidOnly ? "Only unpaid leave is available in the first six months." : null,
    };
  if (get && path === "/hra/me/leave-balances") {
    const year = params.get("year") ?? indiaDay().slice(0, 4);
    if (!/^\d{4}$/.test(year)) invalid("year", "Choose a valid year.");
    return Object.entries(quotas).map(([type, allotted], i) => ({
      id: i + 1,
      type,
      year: Number(year),
      allotted,
      used: used(self.id, year, type),
    }));
  }
  const detail = (l: Request) => {
    const person = db.employees.find((e) => e.id === l.userId)!;
    const reviewer = db.employees.find((e) => e.id === l.reviewerId);
    return {
      ...l,
      user: {
        id: person.id,
        name: person.name,
        username: person.username,
        employeeCode: "SF-E" + String(person.id).padStart(3, "0"),
      },
      reviewedBy: reviewer ? { id: reviewer.id, name: reviewer.name } : null,
    };
  };
  const visible = (l: Request) =>
    mine ? l.userId === self.id : db.employees.some((e) => e.id === l.userId && inScope(access, e.hubId));
  const commit = (l: Request) => {
    r.changed();
    r.notify("workforce:updated", { employeeId: l.userId });
    return detail(l);
  };
  if (path === "/hra/me/leaves" || path === "/hra/leaves") {
    if (get) {
      const rows = db.leaves
        .filter(visible)
        .filter(
          (l) =>
            (!params.has("status") || params.get("status") === l.status) &&
            (!params.has("userId") || Number(params.get("userId")) === l.userId),
        )
        .reverse()
        .map(detail);
      if (mine) return rows;
      const { items, meta } = paging(rows, params);
      return { ...meta, leaves: items };
    }
    if (method === "POST") {
      if (body instanceof FormData || body.proof || body.isHalfDay) return unsupported();
      if (body.userId != null && Number(body.userId) !== self.id) forbidden();
      const fromDate = dateKey(body.fromDate, "fromDate"),
        toDate = dateKey(body.toDate, "toDate");
      if (fromDate > toDate || fromDate < self.joiningDate || fromDate.slice(0, 4) !== toDate.slice(0, 4))
        invalid("toDate", "Choose consecutive dates in one calendar year after joining.");
      const type = body.type as Request["type"];
      if (![...Object.keys(quotas), "UNPAID"].includes(type) || (unpaidOnly && type !== "UNPAID"))
        invalid("type", "Choose an eligible leave type.");
      if (
        db.leaves.some(
          (l) =>
            l.userId === self.id &&
            ["PENDING", "APPROVED"].includes(l.status) &&
            l.fromDate <= toDate &&
            l.toDate >= fromDate,
        )
      )
        conflict("There is already a request for these dates.");
      if (db.attendance.some((a) => a.employeeId === self.id && a.date >= fromDate && a.date <= toDate))
        conflict("A day in this range already has an attendance record.");
      const l: Request = {
        id: Math.max(0, ...db.leaves.map((l) => l.id)) + 1,
        userId: self.id,
        type,
        fromDate,
        toDate,
        reason: required(body.reason, "reason"),
        status: "PENDING",
        createdAt: now,
        reviewNote: null,
        reviewedAt: null,
      };
      db.leaves.push(l);
      return commit(l);
    }
  }
  const edit = path.match(/^\/hra\/(?:me\/)?leaves\/(\d+)\/(review|cancel)$/);
  if (!edit || method !== "PATCH") return unsupported();
  if (edit[2] === "review" && mine) return unsupported();
  if (!mine) authorize(access, "leave.review");
  const l = db.leaves.find((l) => l.id === Number(edit[1]) && visible(l));
  if (!l) return unavailable();
  if (l.status !== "PENDING") conflict("This request has already been processed.");
  if (edit[2] === "cancel") {
    l.status = "CANCELLED";
    return commit(l);
  }
  if (l.userId === self.id) forbidden();
  if (body.status !== "APPROVED" && body.status !== "REJECTED")
    invalid("status", "Approve or reject this request.");
  if (body.status === "APPROVED") {
    const limit = quotas[l.type as keyof typeof quotas];
    if (limit != null && used(l.userId, l.fromDate.slice(0, 4), l.type) + lengthOf(l) > limit)
      conflict("Insufficient demo balance.");
    if (!db.employees.some((e) => e.id === l.userId && e.isActive)) conflict("Employee is inactive.");
    let id = Math.max(...db.attendance.map((a) => a.id));
    for (let date = l.fromDate; date <= l.toDate; date = shift(date, 1)) {
      if (db.attendance.some((a) => a.date === date && a.employeeId === l.userId))
        conflict("Attendance already recorded for " + date);
      db.attendance.push({
        id: ++id,
        date,
        employeeId: l.userId,
        status: "ON_LEAVE",
        leaveId: l.id,
        checkInAt: null,
        checkOutAt: null,
      });
    }
  }
  l.status = body.status;
  l.reviewNote = typeof body.reviewNote === "string" ? body.reviewNote.trim() : null;
  l.reviewedAt = now;
  l.reviewerId = self.id;
  return commit(l);
}
