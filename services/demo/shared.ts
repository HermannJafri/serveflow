import type { AccessMe } from "@/features/access/services/access-service";
import { DemoError, invalid } from "./errors";
import { inScope } from "./session";
import { indiaDay, shift, type Dataset, type Job } from "./seed";

export function unavailable(): never {
  throw new DemoError(404, "Record unavailable in your region.", "NOT_FOUND");
}
export function conflict(message: string): never {
  throw new DemoError(409, message, "CONFLICT");
}
export function unsupported(): never {
  throw new DemoError(501, "This operation is not connected to demo data yet.", "DEMO_UNSUPPORTED");
}
export function required(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) invalid(field, "Enter a value for " + field + ".");
  return value.trim();
}
export function dateKey(value: unknown, field: string) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    shift(value, 0) !== value
  )
    invalid(field, "Choose a valid date.");
  return value;
}
export function between(params: URLSearchParams, start: string, end: string) {
  const from = params.has(start) ? dateKey(params.get(start), start) : "";
  const to = params.has(end) ? dateKey(params.get(end), end) : "9999-12-31";
  if (from > to) invalid(start, "The start date must precede the end date.");
  return (day: string) => day >= from && day <= to;
}
export function paging<T>(rows: T[], params: URLSearchParams, max = 100) {
  const page = Number(params.get("page") ?? 1),
    limit = Number(params.get("limit") ?? 20);
  if (![page, limit].every((n) => n > 0 && Number.isSafeInteger(n)) || limit > max)
    invalid("page", "Invalid page or limit.");
  return {
    items: rows.slice((page - 1) * limit, page * limit),
    meta: { total: rows.length, page, limit, totalPages: Math.ceil(rows.length / limit) },
  };
}
export function region(db: Dataset, access: AccessMe, params: URLSearchParams) {
  const hubs = new Set(
    db.hubs
      .filter(
        (h) =>
          inScope(access, h.id) &&
          (!params.has("stateId") ||
            db.cities.find((c) => c.id === h.cityId)?.stateId === Number(params.get("stateId"))) &&
          (!params.has("cityId") || h.cityId === Number(params.get("cityId"))) &&
          (!params.has("hubId") || h.id === Number(params.get("hubId"))) &&
          (!params.has("nearHubId") || h.id === Number(params.get("nearHubId"))),
      )
      .map((h) => h.id),
  );
  return (row: { hubId: number }) => hubs.has(row.hubId);
}
export const participants = (b: Job) => (b.heroId ? [b.heroId, ...b.assistants] : []);
export const bookedDay = (b: Job) => indiaDay(Date.parse(b.createdAt));
export const doneDay = (b: Job) => (b.completedAt ? indiaDay(Date.parse(b.completedAt)) : b.scheduledDate);
export const money = (n: number) => (n / 100).toFixed(2);
export function share(b: Job, id: number) {
  const team = participants(b);
  const index = team.indexOf(id);
  if (index < 0) return 0;
  return Math.floor(b.amountPaise / team.length) + Number(index < b.amountPaise % team.length);
}
export function paid(db: Dataset, b: Job) {
  return db.payments
    .filter((p) => p.bookingId === b.id && p.status === "PAID")
    .reduce((sum, p) => sum + p.amountPaise, 0);
}
export const isOpen = (b: Job) => !["COMPLETED", "CANCELLED", "REFUNDED"].includes(b.status);
export const bookingNumber = (id: number) => "SF-" + (10000 + id);
