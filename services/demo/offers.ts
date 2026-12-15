import type { CouponPayload } from "@/features/settings/services/coupons-service";
import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { indiaDay, type Dataset, type Job } from "./seed";
import { authorize } from "./session";
import { positive, commitDesk } from "./packages";
import { paise } from "./finance";
import { invalid } from "./errors";
import {
  bookingNumber,
  between,
  conflict,
  dateKey,
  paging,
  region,
  required,
  unavailable,
  unsupported,
} from "./shared";

export type Offer = CouponPayload & { id: number; createdAt: string; version: number };
export function initialOffer(
  id: number,
  code: string,
  percent: number,
  serviceId: number,
  day: string,
): Offer {
  return {
    id,
    code,
    name: percent + "% off",
    discountType: "PERCENTAGE",
    discountValue: percent,
    serviceIds: [serviceId],
    audience: "ALL",
    isActive: true,
    usageLimitPerCustomer: 1,
    createdAt: day,
    version: 1,
  };
}
export function redeem(db: Dataset, b: Job, code: string) {
  const o = db.offers.find((o) => o.code === required(code, "code").toUpperCase()) ?? unavailable();
  const c = db.customers.find((c) => c.id === b.customerId)!,
    city = db.cities.find((v) => v.id === c.cityId)!;
  const completed = db.bookings.filter((j) => j.customerId === c.id && j.status === "COMPLETED").length;
  const used = db.bookings.filter((j) => j.offer?.id === o.id);
  const today = indiaDay(),
    amount = b.amountPaise;
  if (
    !o.isActive ||
    b.passId ||
    (o.startsAt && o.startsAt > today) ||
    (o.endsAt && o.endsAt < today) ||
    (o.serviceIds?.length && !o.serviceIds.includes(b.serviceId)) ||
    ((o.cityIds?.length || o.stateIds?.length) &&
      !o.cityIds?.includes(city.id) &&
      !o.stateIds?.includes(city.stateId)) ||
    (o.audience === "FIRST_TIME" && completed > 0) ||
    (o.audience === "AFTER_N_BOOKINGS" && completed < (o.minCompletedBookings ?? 0)) ||
    (o.minCartAmount && amount < paise(o.minCartAmount)) ||
    (o.maxCartAmount && amount > paise(o.maxCartAmount))
  )
    conflict("Offer is not eligible for this service, customer, date or amount.");
  if (
    (o.usageLimitTotal && used.length >= o.usageLimitTotal) ||
    used.filter((j) => j.customerId === c.id).length >= (o.usageLimitPerCustomer ?? 1)
  )
    conflict("Offer usage limit reached.");
  const discount = Math.min(
    amount,
    o.maxDiscountAmount ? paise(o.maxDiscountAmount) : amount,
    o.discountType === "FLAT"
      ? paise(o.discountValue)
      : Math.round((amount * paise(o.discountValue)) / 10000),
  );
  if (!discount) conflict("This offer would not reduce the price.");
  b.offer = { id: o.id, code: o.code, discount, original: amount };
  b.amountPaise -= discount;
}
export function coupons(r: LocalRequest, a: AccessMe) {
  authorize(a, "/offers");
  const { db, params, path, method, body } = r;
  const sales = db.bookings.filter((b) => b.offer && region(db, a, params)(b));
  function row(o: Offer) {
    return {
      ...o,
      redeemedCount: sales.filter((j) => j.offer!.id === o.id).length,
      services: db.services.filter((s) => o.serviceIds?.includes(s.id)).map((service) => ({ service })),
      cities: db.cities.filter((c) => o.cityIds?.includes(c.id)).map((city) => ({ city })),
      states: db.states.filter((s) => o.stateIds?.includes(s.id)).map((state) => ({ state })),
      createdBy: null,
    };
  }
  if (method === "GET") {
    const q = params.get("search")?.toLowerCase() ?? "",
      dates = between(params, "from", "to");
    if (path === "/coupons/generate-code") {
      const prefix = (params.get("prefix") || "FLOW")
        .replace(/[^a-z0-9]/gi, "")
        .toUpperCase()
        .slice(0, 12);
      let n = db.offers.length + 1;
      while (db.offers.some((o) => o.code === prefix + n)) n++;
      return { code: prefix + n };
    }
    if (path === "/coupons/rich") {
      const rows = db.offers
        .filter(
          (o) =>
            (o.name + " " + o.code).toLowerCase().includes(q) &&
            dates(o.createdAt.slice(0, 10)) &&
            (!params.has("isActive") || String(o.isActive) === params.get("isActive")) &&
            (!params.has("serviceId") ||
              !o.serviceIds?.length ||
              o.serviceIds.includes(Number(params.get("serviceId")))),
        )
        .reverse();
      const { items, meta } = paging(rows, params, 500);
      return { coupons: items.map(row), pagination: meta };
    }
    if (path === "/coupons/redemptions") {
      const rows = sales
        .filter(
          (j) =>
            dates(indiaDay(Date.parse(j.createdAt))) &&
            (!params.has("couponId") || Number(params.get("couponId")) === j.offer!.id) &&
            [j.offer!.code, j.customerName, bookingNumber(j.id)].join(" ").toLowerCase().includes(q),
        )
        .reverse();
      const { items, meta } = paging(rows, params, 10000);
      return {
        pagination: meta,
        totalDiscount: rows.reduce((s, j) => s + j.offer!.discount, 0) / 100,
        redemptions: items.map((j) => {
          const c = db.customers.find((c) => c.id === j.customerId)!;
          return {
            id: j.id,
            createdAt: j.createdAt,
            discountAmount: j.offer!.discount / 100,
            customer: { name: c.name, id: c.id, phone: c.phone },
            coupon: {
              code: j.offer!.code,
              id: j.offer!.id,
              name: db.offers.find((o) => o.id === j.offer!.id)!.name,
            },
            booking: {
              id: j.id,
              bookingNo: bookingNumber(j.id),
              payableTotal: j.amountPaise / 100,
              status: j.status,
              city: null,
            },
          };
        }),
      };
    }
    return unsupported();
  }
  const id = path.match(/^\/coupons\/(?:rich\/(\d+)|(\d+)\/toggle)$/);
  if (id?.[2] && method === "PATCH") {
    const old = db.offers.find((o) => o.id === Number(id[2])) ?? unavailable();
    old.isActive = !old.isActive;
    old.version++;
    commitDesk(r, old.id);
    return row(old);
  }
  if (!((method === "POST" && path === "/coupons/rich") || (method === "PUT" && id?.[1])))
    return unsupported();
  const old = id ? (db.offers.find((o) => o.id === Number(id[1])) ?? unavailable()) : undefined;
  if (old && body.version !== undefined && old.version !== body.version)
    conflict("This offer changed. Reopen it.");
  const v = { ...old, ...body };
  const code = required(v.code, "code").toUpperCase();
  if (!/^[A-Z0-9_-]{2,32}$/.test(code)) invalid("code", "Use 2–32 letters, numbers, underscores or hyphens.");
  if (db.offers.some((o) => o.code === code && o !== old)) conflict("This code already exists.");
  const discountValue = paise(v.discountValue) / 100;
  if (
    (v.discountType !== "FLAT" && v.discountType !== "PERCENTAGE") ||
    (v.discountType === "PERCENTAGE" && discountValue > 100)
  )
    invalid("discount", "Check the discount type and value.");
  const audience = v.audience ?? "ALL";
  if (audience !== "ALL" && audience !== "FIRST_TIME" && audience !== "AFTER_N_BOOKINGS")
    invalid("audience", "Choose a valid audience.");
  function ids(value: unknown, source: { id: number }[]) {
    if (value === undefined) return [];
    if (!Array.isArray(value) || !value.every((id) => source.some((s) => s.id === id)))
      invalid("ids", "Invalid service or region.");
    return value as number[];
  }
  const o: Offer = {
    id: old?.id ?? db.offers.length + 1,
    createdAt: old?.createdAt ?? indiaDay(),
    version: (old?.version ?? 0) + 1,
    code,
    name: required(v.name, "name"),
    discountType: v.discountType,
    discountValue,
    audience,
    isActive: v.isActive !== false,
    isFeatured: v.isFeatured === true,
    title: String(v.title ?? ""),
    description: String(v.description ?? ""),
    serviceIds: ids(v.serviceIds, db.services),
    cityIds: ids(v.cityIds, db.cities),
    stateIds: ids(v.stateIds, db.states),
    startsAt: v.startsAt ? dateKey(String(v.startsAt).slice(0, 10), "from") : null,
    endsAt: v.endsAt ? dateKey(String(v.endsAt).slice(0, 10), "to") : null,
    minCompletedBookings:
      audience === "AFTER_N_BOOKINGS" ? positive(v.minCompletedBookings, "bookings") : null,
    usageLimitTotal: v.usageLimitTotal == null ? null : positive(v.usageLimitTotal, "total"),
    usageLimitPerCustomer: positive(v.usageLimitPerCustomer ?? 1, "limit"),
    minCartAmount: v.minCartAmount ? paise(v.minCartAmount) / 100 : null,
    maxCartAmount: v.maxCartAmount ? paise(v.maxCartAmount) / 100 : null,
    maxDiscountAmount: v.maxDiscountAmount ? paise(v.maxDiscountAmount) / 100 : null,
  };
  if (
    (o.startsAt && o.endsAt && o.startsAt > o.endsAt) ||
    (o.maxCartAmount && o.minCartAmount && o.maxCartAmount < o.minCartAmount)
  )
    invalid("range", "Check the dates and amounts.");
  if (old) Object.assign(old, o);
  else db.offers.push(o);
  commitDesk(r, o.id);
  return row(o);
}
