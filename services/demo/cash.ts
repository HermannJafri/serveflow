import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { authorize, inScope } from "./session";
import { changed, findPayment, paymentRows, stamp } from "./finance";
import { invalid } from "./errors";
import { conflict, unavailable, unsupported, money } from "./shared";
import { indiaDay } from "./seed";

export function cash(r: LocalRequest, access: AccessMe) {
  const { db, path, method, params, body } = r;
  authorize(access, "/cash-collection");
  const get = method === "GET";
  if (get && path === "/cash-collection/states")
    return db.states.filter((s) => access.scope.all || access.scope.stateIds.includes(s.id));
  const pending = path.match(/^\/cash-collection\/pending\/(\d+)$/);
  if (get && pending) {
    const heroId = Number(pending[1]);
    if (!db.heroes.some((h) => h.id === heroId && inScope(access, h.hubId))) return unavailable();
    const rows = paymentRows(db, access, params).filter(
      (p) => p.stage === "WITH_HERO" && p.holderId === heroId,
    );
    return [...new Set(rows.map((p) => p.bookingId))].map((id) => {
      const b = db.bookings.find((b) => b.id === id)!;
      const cityId = db.hubs.find((h) => h.id === b.hubId)!.cityId;
      const group = rows.filter((p) => p.bookingId === id);
      return {
        id,
        bookingNo: group[0].no,
        customerName: b.customerName,
        payableTotal: money(b.amountPaise),
        owed: group.reduce((s, p) => s + p.amountPaise, 0) / 100,
        completedAt: b.completedAt ?? null,
        city: db.cities.find((c) => c.id === cityId),
        serviceCategory: null,
      };
    });
  }
  if (get && path === "/cash-collection/summary") {
    const rows = paymentRows(db, access, params);
    const days = [...new Set(rows.map((p) => indiaDay(Date.parse(p.paidAt))))].map((date) => {
      const daily = rows.filter((p) => indiaDay(Date.parse(p.paidAt)) === date);
      const cash = daily.filter((p) => p.method === "CASH"),
        online = daily.filter((p) => p.method !== "CASH");
      return {
        date,
        cashCount: cash.length,
        onlineCount: online.length,
        cash: cash.reduce((s, p) => s + p.amountPaise, 0) / 100,
        online: online.reduce((s, p) => s + p.amountPaise, 0) / 100,
        bookings: daily.map((p) => {
          const b = db.bookings.find((b) => b.id === p.bookingId)!;
          const city = db.cities.find((c) => c.id === db.hubs.find((h) => h.id === b.hubId)!.cityId)!;
          return {
            id: b.id,
            bookingNo: p.no,
            customer: p.customer,
            hero: p.holderId ? p.holder : null,
            city: city.name,
            state: db.states.find((s) => s.id === city.stateId)?.name,
            amount: p.amountPaise / 100,
            method: p.method === "CASH" ? "CASH" : "ONLINE",
            at: p.paidAt,
          };
        }),
      };
    });
    const total = rows.reduce((s, p) => s + p.amountPaise, 0),
      cash = rows.reduce((s, p) => s + (p.method === "CASH" ? p.amountPaise : 0), 0);
    return { days, totals: { cash: cash / 100, online: (total - cash) / 100, total: total / 100 } };
  }
  const action = path.match(/^\/demo\/cash\/(\d+)\/(collect|verify)$/);
  if (method === "POST" && action) {
    authorize(access, "cash.verify");
    const p = findPayment(r, access, Number(action[1]));
    if (p.method !== "CASH" || !p.holderId) conflict("Only cash held by a Hero can be collected.");
    if (action[2] === "collect") {
      if (p.collection) conflict("Cash already collected.");
      p.collection = stamp(access);
    } else {
      if (!p.collection || p.verification) conflict("Choose a collected, unverified receipt.");
      p.verification = stamp(access);
    }
    changed(r, p.id);
    return p;
  }
  if (path === "/cash-collection/settle" && method === "POST") {
    authorize(access, "cash.verify");
    if (!Number.isSafeInteger(body.heroId)) invalid("heroId", "Choose a Hero.");
    const hero = db.heroes.find((h) => h.id === body.heroId && inScope(access, h.hubId));
    if (!hero) return unavailable();
    const ids = body.bookingIds;
    if (ids !== undefined && (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length))
      invalid("bookingIds", "Select unique bookings.");
    const group = db.payments.filter(
      (p) =>
        !p.settled &&
        p.method === "CASH" &&
        p.holderId === hero.id &&
        (!Array.isArray(ids) || ids.includes(p.bookingId)),
    );
    const count = new Set(group.map((p) => p.bookingId)).size;
    if (!count || (Array.isArray(ids) && count !== ids.length) || group.some((p) => !p.verification))
      conflict("All selected cash payments must be verified and unsettled.");
    for (const p of group) {
      p.settlement = stamp(access);
      p.settled = true;
      changed(r, p.id);
    }
    return { settledCount: count };
  }
  return unsupported();
}
