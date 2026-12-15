import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { indiaDay, type Job } from "./seed";
import { authorize } from "./session";
import {
  between,
  bookedDay,
  bookingNumber,
  doneDay,
  paid,
  participants,
  region,
  share,
  unsupported,
} from "./shared";
import { stage } from "./finance";
import { packageRows } from "./packages";
import { forbidden, invalid } from "./errors";

export type ReportLine = {
  id: number;
  date: string;
  item: string;
  group: string;
  status: string;
  amount: number;
  value: number;
  place: string;
};
export type Sheet = { rows: ReportLine[]; hubs: { id: number; name: string }[] };
export function reports(r: LocalRequest, a: AccessMe) {
  if (r.method !== "GET") return unsupported();
  const { path, db, params } = r;
  const local = path === "/demo/reports",
    kind = local ? params.get("kind") : path.slice(9);
  authorize(
    a,
    kind === "app"
      ? "/app-analytics"
      : kind === "sources" || kind === "meta"
        ? "/app-analytics#meta"
        : "/reports",
  );
  // The existing Admin grant covers the landing page only. Detailed
  // reports have separate grants that no non-super demo profile holds.
  if (!a.isSuperAdmin && kind !== "overview") forbidden();
  const scoped = region(db, a, params),
    dates = between(params, "dateFrom", "dateTo");
  const hubs = db.hubs.filter((h) => scoped({ hubId: h.id })),
    customers = db.customers.filter(scoped),
    jobs = db.bookings.filter(scoped);
  const rows: ReportLine[] = [];
  function push(
    date: string,
    item: string,
    group: string,
    status: string,
    hubId: number,
    amount = 0,
    value = 0,
  ) {
    const place = hubs.find((h) => h.id === hubId)?.name;
    if (!place || !dates(date) || (params.has("status") && params.get("status") !== status)) return;
    rows.push({ id: rows.length + 1, date, item, group, status, place, amount, value });
  }
  const service = (b: Job) => db.services.find((s) => s.id === b.serviceId)!.name;
  if (!local && !["bookings", "sales"].includes(kind ?? "")) return unsupported();
  switch (kind) {
    case "overview": {
      const buckets = new Map<
        string,
        { day: string; hubId: number; status: string; count: number; amount: number; received: number }
      >();
      for (const b of jobs) {
        const day = bookedDay(b),
          key = [day, b.hubId, b.status].join("/");
        const v = buckets.get(key) ?? {
          day,
          hubId: b.hubId,
          status: b.status,
          count: 0,
          amount: 0,
          received: 0,
        };
        v.amount += b.amountPaise;
        v.received += paid(db, b);
        v.count++;
        buckets.set(key, v);
      }
      for (const v of buckets.values())
        push(
          v.day,
          v.count + (v.count === 1 ? " booking" : " bookings"),
          v.status,
          v.status,
          v.hubId,
          v.amount,
          v.received,
        );
      break;
    }
    case "bookings":
    case "services":
    case "tasks":
    case "sources":
    case "app":
      for (const b of jobs) {
        if (kind === "app" && !["IOS", "ANDROID"].includes(b.channel)) continue;
        if (params.has("paymentMethod") && params.get("paymentMethod") !== b.paymentMethod) continue;
        const group =
          kind === "services"
            ? service(b)
            : kind === "sources" || kind === "app"
              ? b.channel
              : kind === "tasks"
                ? b.passId
                  ? "Package"
                  : "Single"
                : b.status;
        push(
          kind === "tasks" ? b.scheduledDate : bookedDay(b),
          bookingNumber(b.id) + " · " + b.customerName,
          group,
          b.status,
          b.hubId,
          b.amountPaise,
          paid(db, b),
        );
      }
      break;
    case "sales":
    case "invoices":
    case "margin":
      for (const i of db.invoices) {
        const b = jobs.find((j) => j.id === i.bookingId);
        if (!b) continue;
        const amount = paid(db, b);
        push(
          doneDay(b),
          i.number + " · " + b.customerName,
          kind === "margin" ? "Billed" : service(b),
          amount === i.amountPaise ? "PAID" : amount ? "PARTIALLY_PAID" : "UNPAID",
          b.hubId,
          i.amountPaise,
          amount,
        );
      }
      if (kind !== "margin") break;
      // The comparison includes approved claims only. No other costs are estimated.
      for (const e of db.expenses.filter((e) => e.status === "APPROVED")) {
        const h = hubs.find((h) => h.cityId === e.cityId);
        if (h)
          push(
            e.date,
            "EX-" + e.id + " · " + e.category,
            "Approved claims",
            e.status,
            h.id,
            -e.amountPaise,
            0,
          );
      }
      break;
    case "payments":
    case "collections":
      for (const p of db.payments) {
        const b = jobs.find((j) => j.id === p.bookingId);
        if (!b || (kind === "collections" && (p.method !== "CASH" || !p.holderId))) continue;
        const hero = db.heroes.find((h) => h.id === p.holderId);
        push(
          indiaDay(Date.parse(p.paidAt)),
          "TX-" + p.id + " · " + bookingNumber(b.id),
          kind === "payments" ? p.method : hero!.name,
          stage(p),
          b.hubId,
          p.amountPaise,
          p.settled ? p.amountPaise : 0,
        );
      }
      break;
    case "customers":
    case "users":
      for (const c of customers) {
        const history = jobs.filter((b) => b.customerId === c.id && b.status === "COMPLETED");
        push(
          c.joined,
          c.name + " · " + c.phone,
          c.source,
          c.active ? "ACTIVE" : "INACTIVE",
          c.hubId,
          history.reduce((n, j) => n + j.amountPaise, 0),
          history.length,
        );
      }
      break;
    case "heroes":
      for (const b of jobs.filter((b) => b.status === "COMPLETED"))
        for (const id of participants(b)) {
          const hero = db.heroes.find((v) => v.id === id)!;
          push(
            doneDay(b),
            bookingNumber(b.id) + " · " + service(b),
            hero.name,
            b.heroId === id ? "LEAD" : "ASSISTANT",
            b.hubId,
            share(b, id),
            1,
          );
        }
      break;
    case "attendance":
      for (const t of db.attendance) {
        const e = db.employees.find((e) => e.id === t.employeeId)!;
        push(t.date, e.name, e.department, t.status, e.hubId, 0, Number(!!t.checkInAt));
      }
      break;
    case "expenses":
      for (const e of db.expenses) {
        const h = hubs.find((h) => h.cityId === e.cityId);
        if (h)
          push(
            e.date,
            "EX-" + e.id + " · " + db.employees.find((u) => u.id === e.employeeId)!.name,
            e.category,
            e.status,
            h.id,
            e.amountPaise,
            e.payment ? e.amountPaise : 0,
          );
      }
      break;
    case "packages":
      for (const p of packageRows(db, a, new URLSearchParams())) {
        push(
          p.startDate,
          "PK-" + p.id + " · " + p.customer.name,
          p.packageName,
          p.status,
          db.customers.find((c) => c.id === p.customer.id)!.hubId,
          p.pricePaise,
          p.usedVisits,
        );
      }
      break;
    case "offers":
      for (const b of jobs)
        if (b.offer)
          push(
            bookedDay(b),
            bookingNumber(b.id) + " · " + b.customerName,
            b.offer.code,
            b.status,
            b.hubId,
            b.offer.discount,
            b.amountPaise,
          );
      break;
    case "meta":
      break;
    default:
      invalid("kind", "Choose a report.");
  }
  rows.sort((x, y) => y.date.localeCompare(x.date) || y.id - x.id);
  if (local)
    return {
      rows,
      hubs: db.hubs.filter((h) => region(db, a, new URLSearchParams())({ hubId: h.id })),
    } satisfies Sheet;
  const total = rows.reduce((n, v) => n + v.amount, 0) / 100,
    received = rows.reduce((n, v) => n + v.value, 0) / 100;
  const series = [...new Set(rows.map((v) => v.date))].sort().map((bucket) => {
    const hits = rows.filter((v) => v.date === bucket);
    return {
      bucket,
      count: hits.length,
      amount: hits.reduce((s, v) => s + v.amount, 0) / 100,
      paid: hits.reduce((s, v) => s + v.value, 0) / 100,
    };
  });
  const average = rows.length ? total / rows.length : null;
  return {
    series,
    granularity: "day",
    summary:
      kind === "bookings"
        ? { totalBookings: rows.length, bookedValue: total, averageBooking: average }
        : {
            totalInvoices: rows.length,
            totalBilled: total,
            totalPaid: received,
            totalDue: Math.round((total - received) * 100) / 100,
            averageInvoice: average,
          },
  };
}
