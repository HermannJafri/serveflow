import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { indiaDay, type Dataset } from "./seed";
import { authorize, inScope } from "./session";
import { between, bookingNumber, conflict, paid, region, unavailable, unsupported } from "./shared";
import { invalid, forbidden } from "./errors";

export type Stamp = { at: string; by: number };
export type Receipt = {
  id: number;
  bookingId: number;
  amountPaise: number;
  method: string;
  status: string;
  paidAt: string;
  reference: string;
  settled: boolean;
  holderId: number | null;
  key?: string;
  recordedBy?: number;
  collection?: Stamp;
  verification?: Stamp;
  settlement?: Stamp;
};
export function paise(amount: unknown) {
  if (typeof amount !== "string" && typeof amount !== "number")
    invalid("amount", "Enter an amount in rupees.");
  const match = String(amount).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) invalid("amount", "Use at most two decimal places.");
  const value = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(value) || value <= 0 || value > Number.MAX_SAFE_INTEGER / 1000)
    invalid("amount", "Enter a positive amount within the supported range.");
  return value;
}
export const stamp = (access: AccessMe): Stamp => ({ at: new Date().toISOString(), by: access.userId });
export function changed(r: LocalRequest, id: number) {
  r.changed();
  r.notify("finance:updated", { id });
}
export function stage(p: Receipt) {
  return p.settled
    ? "SETTLED"
    : p.verification
      ? "VERIFIED"
      : p.collection
        ? "COLLECTED"
        : p.method === "CASH" && p.holderId
          ? "WITH_HERO"
          : "PENDING";
}
export function paymentRows(db: Dataset, access: AccessMe, params: URLSearchParams) {
  const jobs = new Map(db.bookings.filter(region(db, access, params)).map((b) => [b.id, b]));
  const dates = between(params, "from", "to");
  const search = params.get("search")?.trim().toLowerCase() ?? "";
  return db.payments
    .flatMap((p) => {
      const job = jobs.get(p.bookingId);
      if (!job || !dates(indiaDay(Date.parse(p.paidAt)))) return [];
      const hero = db.heroes.find((h) => h.id === p.holderId);
      const name = hero?.name ?? (p.method === "CASH" ? "Office" : "Online");
      const no = bookingNumber(job.id);
      const status = stage(p);
      if (
        (params.has("heroId") && Number(params.get("heroId")) !== p.holderId) ||
        (params.has("bookingId") && Number(params.get("bookingId")) !== job.id) ||
        (params.has("method") && params.get("method") !== p.method) ||
        (params.has("stage") &&
          (params.get("stage") === "OPEN" ? p.settled : params.get("stage") !== status)) ||
        ![no, job.customerName, name, p.reference, "TX-" + p.id].some((v) =>
          v?.toLowerCase().includes(search),
        )
      )
        return [];
      const received = paid(db, job);
      const events = [
        ["Payment recorded", p.paidAt, p.recordedBy],
        ["Cash collected", p.collection?.at, p.collection?.by],
        ["Cash verified", p.verification?.at, p.verification?.by],
        ["Settled", p.settlement?.at, p.settlement?.by],
      ] as const;
      return [
        {
          ...p,
          stage: status,
          no,
          holder: name,
          customer: job.customerName,
          customerId: job.customerId,
          total: job.amountPaise,
          received,
          balance: job.amountPaise - received,
          bookingStatus: job.status,
          version: job.version,
          timeline: events
            .filter(([, at]) => at)
            .map(([action, at, id]) => ({
              action,
              at,
              name: db.employees.find((e) => e.id === id)?.name ?? "Demo data",
            })),
        },
      ];
    })
    .sort((a, b) => Date.parse(b.paidAt) - Date.parse(a.paidAt) || b.id - a.id);
}
export function findPayment(r: LocalRequest, access: AccessMe, id: number) {
  const p = r.db.payments.find((p) => p.id === id);
  if (!p || !r.db.bookings.some((b) => b.id === p.bookingId && inScope(access, b.hubId)))
    return unavailable();
  if (p.settled) conflict("Already settled.");
  return p;
}
export function transactions(r: LocalRequest, access: AccessMe) {
  authorize(access, "/cash-collection");
  if (r.method === "GET" && r.path === "/demo/payments") return paymentRows(r.db, access, r.params);
  const op = r.path.match(/^\/demo\/payments\/(\d+)\/settle$/);
  if (r.method !== "POST" || !op) return unsupported();
  const p = findPayment(r, access, Number(op[1]));
  if (p.method === "CASH" && p.holderId) authorize(access, "cash.verify");
  else if (!access.isSuperAdmin) forbidden();
  if (p.method === "CASH" && p.holderId && !p.verification) conflict("Verify the cash handover first.");
  p.settled = true;
  p.settlement = stamp(access);
  changed(r, p.id);
  return p;
}
