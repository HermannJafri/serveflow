import type { AccessMe } from "@/features/access/services/access-service";
import type { PackageValidityChange } from "@/features/customers/types";
import type { LocalRequest } from "./router";
import { indiaDay, shift, type Dataset, type Job } from "./seed";
import { authorize, inScope } from "./session";
import { forbidden, invalid } from "./errors";
import { paise } from "./finance";
import {
  bookingNumber,
  conflict,
  dateKey,
  isOpen,
  paging,
  region,
  required,
  unavailable,
  unsupported,
} from "./shared";

export type Plan = {
  id: number;
  name: string;
  serviceId: number;
  visits: number;
  pricePaise: number;
  days: number;
  active: boolean;
  version: number;
};
export type Pass = {
  id: number;
  customerId: number;
  planId: number;
  name: string;
  serviceId: number;
  visits: number;
  pricePaise: number;
  start: string;
  validUntil: string;
  cancelledAt?: string;
  changes: PackageValidityChange[];
  key?: string;
};
export function plansFor(
  old: Pick<Pass, "id" | "visits" | "serviceId">[],
  services: { id: number; name: string; pricePaise: number }[],
): Plan[] {
  return old.map((p) => {
    const s = services.find((v) => v.id === p.serviceId)!;
    return {
      id: p.id,
      name: s.name + " · " + p.visits + " visits",
      serviceId: p.serviceId,
      visits: p.visits,
      pricePaise: s.pricePaise * p.visits,
      days: 31,
      active: true,
      version: 1,
    };
  });
}
export function positive(v: unknown, field: string, max = 1000000) {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1 || n > max || typeof v === "boolean")
    invalid(field, "Enter a positive whole number up to " + max + ".");
  return n;
}
export function commitDesk(r: LocalRequest, id: number) {
  r.changed();
  r.notify("workspace:updated", { id });
}
export function visits(db: Dataset, p: Pass) {
  const jobs = db.bookings.filter((b) => b.passId === p.id);
  const used = jobs.filter((b) => b.status === "COMPLETED").length,
    reserved = jobs.filter(isOpen).length;
  return { jobs, used, reserved, left: p.visits - used - reserved };
}
export function summary(db: Dataset, p: Pass) {
  const { used, reserved, left } = visits(db, p);
  return {
    id: p.id,
    serviceId: p.serviceId,
    packageName: p.name,
    totalVisits: p.visits,
    usedVisits: used,
    reserved,
    left,
    validityDays: 1 + (Date.parse(p.validUntil) - Date.parse(p.start)) / 86400000,
    status: p.cancelledAt
      ? "CANCELLED"
      : used === p.visits
        ? "COMPLETED"
        : p.validUntil < indiaDay()
          ? "EXPIRED"
          : "ACTIVE",
  };
}
export function reserve(db: Dataset, b: Job, id: number) {
  const p = db.packages.find(
    (p) => p.id === id && p.customerId === b.customerId && p.serviceId === b.serviceId,
  );
  if (
    !p ||
    p.cancelledAt ||
    p.start > b.scheduledDate ||
    p.validUntil < b.scheduledDate ||
    indiaDay() > p.validUntil
  )
    conflict("Choose a valid package for this service and date.");
  const v = visits(db, p);
  if (
    v.left + Number(v.jobs.some((j) => j.id === b.id && isOpen(j))) < 1 ||
    v.jobs.some(
      (j) =>
        j.id !== b.id &&
        (isOpen(j) || j.status === "COMPLETED") &&
        j.scheduledDate === b.scheduledDate &&
        j.scheduledFromTime === b.scheduledFromTime,
    )
  )
    conflict("No visit available or the slot is already reserved.");
  b.passId = p.id;
  b.amountPaise = 0;
}
export function packageRows(db: Dataset, access: AccessMe, params: URLSearchParams) {
  const scoped = region(db, access, params);
  return db.packages
    .flatMap((p) => {
      const customer = db.customers.find((c) => c.id === p.customerId)!;
      if (!scoped(customer)) return [];
      const details = summary(db, p),
        status = details.status,
        jobs = db.bookings.filter((b) => b.passId === p.id);
      const service = db.services.find((s) => s.id === p.serviceId)!;
      if (
        (params.has("status") && status !== params.get("status")) ||
        (params.has("customerId") && Number(params.get("customerId")) !== customer.id) ||
        ![p.name, service.name, customer.name, customer.phone, "PK-" + p.id]
          .join(" ")
          .toLowerCase()
          .includes(params.get("search")?.toLowerCase() ?? "")
      )
        return [];
      return [
        {
          ...details,
          customer: { id: customer.id, name: customer.name, phone: customer.phone },
          service,
          startDate: p.start,
          endDate: p.validUntil,
          createdAt: p.start,
          pricePaise: p.pricePaise,
          cancelledAt: p.cancelledAt,
          validityChanges: p.changes,
          purchaseBooking: null,
          visitBookings: jobs.map((b) => ({
            id: b.id,
            bookingNo: bookingNumber(b.id),
            scheduledDate: b.scheduledDate,
            status: b.status,
            rowKind: "VISIT",
            key: "visit-" + b.id,
          })),
        },
      ];
    })
    .reverse();
}
export function packages(r: LocalRequest, a: AccessMe) {
  const { db, path, body, method, params } = r;
  const customer = path.match(/^\/customers\/(\d+)\/packages(?:\/(\d+)\/(validity|cancel))?$/);
  authorize(a, customer ? "/customers" : "/bookings");
  if (customer && !db.customers.some((c) => c.id === Number(customer[1]) && inScope(a, c.hubId)))
    unavailable();
  if (method === "GET") {
    const rows = packageRows(db, a, params);
    if (customer && !customer[2]) return rows.filter((p) => p.customer.id === Number(customer[1]));
    if (path === "/bookings/packages") {
      const { items, meta } = paging(rows, params, 500);
      return { ...meta, packages: items };
    }
    if (/^\/bookings\/packages\/\d+$/.test(path))
      return rows.find((p) => p.id === Number(path.split("/").pop())) ?? unavailable();
    if (path === "/demo/packages")
      return {
        plans: db.plans,
        rows,
        services: db.services,
        customers: db.customers
          .filter((c) => inScope(a, c.hubId) && c.active)
          .map(({ id, name, phone }) => ({ id, name, phone })),
      };
    return unsupported();
  }
  if (!a.isSuperAdmin) forbidden();
  if (customer) {
    const p =
      db.packages.find((p) => p.id === Number(customer[2]) && p.customerId === Number(customer[1])) ??
      unavailable();
    if (p.cancelledAt) conflict("Already cancelled.");
    const v = visits(db, p);
    if (method === "POST" && customer[3] === "cancel") {
      if (v.reserved) conflict("Cancel scheduled visits first.");
      p.cancelledAt = new Date().toISOString();
    } else if (method === "PATCH" && customer[3] === "validity") {
      const end = dateKey(body.endDate, "endDate");
      if (end < p.start || v.jobs.some((b) => isOpen(b) && b.scheduledDate > end) || end === p.validUntil)
        conflict("Choose a different expiry that covers all scheduled visits.");
      p.changes.unshift({
        id: p.changes.length + 1,
        previousEndDate: p.validUntil,
        newEndDate: end,
        reason: required(body.reason, "reason"),
        changedById: a.userId,
        changedBy: db.employees.find((e) => e.id === a.userId)!.name,
        createdAt: new Date().toISOString(),
      });
      p.validUntil = end;
    } else return unsupported();
    commitDesk(r, p.id);
    return p;
  }
  if (path === "/demo/packages/purchase" && method === "POST") {
    const plan = db.plans.find((v) => v.id === Number(body.planId) && v.active) ?? unavailable();
    const c = db.customers.find((c) => c.id === Number(body.customerId) && c.active) ?? unavailable();
    if (!r.key || db.packages.some((p) => p.key === r.key) || body.version !== plan.version)
      conflict("Duplicate request or changed plan. Check purchases.");
    const p: Pass = {
      id: db.packages.length + 1,
      planId: plan.id,
      serviceId: plan.serviceId,
      name: plan.name,
      visits: plan.visits,
      pricePaise: plan.pricePaise,
      customerId: c.id,
      start: indiaDay(),
      validUntil: shift(indiaDay(), plan.days - 1),
      changes: [],
      key: r.key,
    };
    db.packages.push(p);
    commitDesk(r, p.id);
    return p;
  }
  if (method !== "POST" || path !== "/demo/packages") return unsupported();
  const old = body.id === undefined ? undefined : (db.plans.find((v) => v.id === body.id) ?? unavailable());
  if (old && body.version !== old.version) conflict("Refresh this plan before editing.");
  const plan: Plan = {
    id: old?.id ?? db.plans.length + 1,
    name: required(body.name, "name"),
    serviceId: positive(body.serviceId, "service"),
    visits: positive(body.visits, "visits", 1000),
    pricePaise: paise(body.price),
    days: positive(body.days, "days", 3650),
    active: body.active !== false,
    version: (old?.version ?? 0) + 1,
  };
  if (!db.services.some((s) => s.id === plan.serviceId)) invalid("service", "Unknown service.");
  if (old) Object.assign(old, plan);
  else db.plans.push(plan);
  commitDesk(r, plan.id);
  return plan;
}
