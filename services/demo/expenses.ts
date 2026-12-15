import type { AccessMe } from "@/features/access/services/access-service";
import type { ExpenseStatus } from "@/features/expenses/services/expenses-service";
import type { LocalRequest } from "./router";
import type { Stamp } from "./finance";
import { changed, paise, stamp } from "./finance";
import { indiaDay } from "./seed";
import { allowed, authorize, inScope } from "./session";
import {
  conflict,
  required,
  paging,
  between,
  dateKey,
  unavailable,
  unsupported,
  bookingNumber,
} from "./shared";
import { invalid, forbidden } from "./errors";

export const categories = ["Travel", "Supplies", "Repairs", "Meals", "Other"];
export type Claim = {
  id: number;
  date: string;
  amountPaise: number;
  employeeId: number;
  category: string;
  cityId: number;
  status: ExpenseStatus;
  version: number;
  note?: string;
  bookingId?: number;
  createdAt?: string;
  review?: Stamp;
  reviewNote?: string;
  payment?: Stamp;
};
export function expenses(r: LocalRequest, access: AccessMe) {
  authorize(access, "/expenses");
  const { db, params, path, method } = r;
  const body: Record<string, unknown> = r.body instanceof FormData ? Object.fromEntries(r.body) : r.body;
  const review = allowed(access, "expenses.review");
  const own = path.startsWith("/expenses/me");
  const permitted = (e: Claim) =>
    (access.scope.all || access.scope.cityIds.includes(e.cityId)) &&
    (own || (!review && !allowed(access, "expenses.team")) ? e.employeeId === access.userId : true);
  const show = (e: Claim) => {
    const user = db.employees.find((u) => u.id === e.employeeId)!;
    const city = db.cities.find((c) => c.id === e.cityId)!;
    const job = db.bookings.find((b) => b.id === e.bookingId);
    const reviewer = db.employees.find((u) => u.id === e.review?.by);
    return {
      ...e,
      user: { id: user.id, name: user.name, username: user.username },
      city,
      booking: job
        ? {
            id: job.id,
            bookingNo: bookingNumber(job.id),
            customerName: job.customerName,
            scheduledDate: job.scheduledDate,
            status: job.status,
          }
        : null,
      amount: e.amountPaise / 100,
      expenseDate: e.date,
      categoryLabel: e.category,
      receiptUrl: null,
      reviewedBy: reviewer ? { id: reviewer.id, name: reviewer.name } : null,
      reviewedAt: e.review?.at ?? null,
      reviewNote: e.reviewNote ?? null,
      createdAt: e.createdAt ?? e.date,
      paymentStatus: e.payment ? "PAID" : e.status === "APPROVED" ? "UNPAID" : "NOT_DUE",
    };
  };
  if (method === "GET" && path === "/expenses/booking-options") {
    const cityId = Number(params.get("cityId"));
    const search = params.get("search")?.trim().toLowerCase() ?? "";
    return db.bookings
      .filter(
        (b) =>
          inScope(access, b.hubId) &&
          db.hubs.some((h) => h.id === b.hubId && h.cityId === cityId) &&
          (!params.has("date") || b.scheduledDate === params.get("date")) &&
          [bookingNumber(b.id), b.customerName].some((v) => v?.toLowerCase().includes(search)),
      )
      .map((b) => ({
        id: b.id,
        bookingNo: bookingNumber(b.id),
        customerName: b.customerName,
        scheduledDate: b.scheduledDate,
        status: b.status,
        travelClaims: db.expenses.filter(
          (e) =>
            e.bookingId === b.id && e.category === "Travel" && ["PENDING", "APPROVED"].includes(e.status),
        ).length,
      }));
  }
  if (method === "GET" && ["/expenses", "/expenses/me/list", "/expenses/breakdown"].includes(path)) {
    const dates = between(params, "from", "to");
    const search = params.get("search")?.trim().toLowerCase() ?? "";
    const rows = db.expenses
      .filter(permitted)
      .filter((e) => dates(e.date))
      .map(show)
      .filter(
        (e) =>
          (!params.has("userId") || e.employeeId === Number(params.get("userId"))) &&
          (["cityId", "category", "status", "paymentStatus"] as const).every(
            (k) => !params.has(k) || String(e[k]) === params.get(k),
          ) &&
          [e.user.name, e.city.name, e.booking?.bookingNo, e.category, e.note, "EX-" + e.id].some((v) =>
            v?.toLowerCase().includes(search),
          ),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const sum = (list: typeof rows) => list.reduce((s, e) => s + e.amountPaise, 0);
    const spend = (list: typeof rows) => {
      const approved = list.filter((e) => e.status === "APPROVED"),
        pending = list.filter((e) => e.status === "PENDING");
      return {
        approved: sum(approved) / 100,
        pending: sum(pending) / 100,
        count: approved.length + pending.length,
      };
    };
    const byCategory = categories
      .map((category) => ({
        category,
        label: category,
        ...spend(rows.filter((e) => e.category === category)),
      }))
      .filter((c) => c.count)
      .sort((a, b) => b.approved - a.approved);
    if (path === "/expenses/breakdown") {
      const byCity = db.cities
        .map((c) => ({ cityId: c.id, city: c.name, ...spend(rows.filter((e) => e.cityId === c.id)) }))
        .filter((c) => c.count);
      const byCityCategory = byCity
        .flatMap((c) =>
          categories.map((category) => ({
            category,
            cityId: c.cityId,
            ...spend(rows.filter((e) => e.cityId === c.cityId && e.category === category)),
          })),
        )
        .filter((c) => c.count);
      const byPerson = db.employees
        .map((u) => {
          const list = rows.filter((e) => e.employeeId === u.id);
          return {
            userId: u.id,
            name: u.name,
            cities: [...new Set(list.map((e) => e.city.name))],
            ...spend(list),
          };
        })
        .filter((c) => c.count);
      return { total: spend(rows), byCategory, byCity, byCityCategory, byPerson };
    }
    const { items, meta } = paging(rows, params);
    const totals = Object.fromEntries(
      ["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => {
        const list = rows.filter((e) => e.status === s);
        return [s, { count: list.length, amount: sum(list) / 100 }];
      }),
    );
    return {
      ...meta,
      items,
      totals,
      byCategory,
      unpaid: sum(rows.filter((e) => e.paymentStatus === "UNPAID")),
    };
  }
  const edit = path.match(
    /^\/(?:demo\/)?expenses\/(me\/)?(\d+)\/(edit|paid|approve|reject|category|cancel)$/,
  );
  const creating = method === "POST" && path === "/expenses";
  if (!creating && (!edit || method !== "PATCH")) return unsupported();
  const e = creating
    ? undefined
    : (db.expenses.find((e) => e.id === Number(edit![2]) && permitted(e)) ?? unavailable());
  if (e && body.version !== undefined && body.version !== e.version)
    conflict("Claim changed. Reload before saving.");
  const action = edit?.[3];
  const commit = (row: Claim) => {
    row.version++;
    changed(r, row.id);
    return show(row);
  };
  if (!e || action === "edit" || action === "category") {
    if (e && e.status !== "PENDING") conflict("Only pending claims can be edited.");
    if (e && !review && (e.employeeId !== access.userId || action === "category")) forbidden();
    if (body.receipt) return unsupported();
    const category = required(body.category ?? e?.category, "category");
    if (!categories.includes(category)) invalid("category", "Choose a demo category.");
    const cityId = Number(body.cityId ?? e?.cityId);
    if (!db.cities.some((c) => c.id === cityId)) invalid("cityId", "Choose a city.");
    if (!access.scope.all && !access.scope.cityIds.includes(cityId)) forbidden();
    const date = dateKey(body.expenseDate ?? e?.date, "expenseDate");
    if (date > indiaDay()) invalid("expenseDate", "Choose today or an earlier date.");
    const amountPaise = body.amount === undefined && e ? e.amountPaise : paise(body.amount);
    const bookingId =
      body.bookingId === null ? undefined : Number(body.bookingId ?? e?.bookingId) || undefined;
    if (
      bookingId &&
      !db.bookings.some(
        (b) => b.id === bookingId && db.hubs.some((h) => h.id === b.hubId && h.cityId === cityId),
      )
    )
      invalid("bookingId", "Booking must match the expense city.");
    const fields = {
      date,
      cityId,
      category,
      amountPaise,
      bookingId,
      note: String(body.note ?? e?.note ?? "").trim(),
    };
    if (e) return commit(Object.assign(e, fields));
    const claim: Claim = {
      ...fields,
      id: Math.max(0, ...db.expenses.map((e) => e.id)) + 1,
      employeeId: access.userId,
      status: "PENDING",
      createdAt: new Date().toISOString(),
      version: 0,
    };
    db.expenses.push(claim);
    return commit(claim);
  }
  if (action === "cancel") {
    if (e.employeeId !== access.userId) forbidden();
    if (e.status !== "PENDING") conflict("Only pending claims can be cancelled.");
    e.status = "CANCELLED";
  } else {
    if (!review) forbidden();
    if (action === "paid") {
      if (e.status !== "APPROVED" || e.payment) conflict("Only unpaid approved claims can be marked paid.");
      e.payment = stamp(access);
    } else {
      if (e.status !== "PENDING") conflict("Claim already reviewed.");
      e.status = action === "approve" ? "APPROVED" : "REJECTED";
      e.reviewNote = action === "reject" ? required(body.reason, "reason") : String(body.note ?? "");
      e.review = stamp(access);
    }
  }
  return commit(e);
}
