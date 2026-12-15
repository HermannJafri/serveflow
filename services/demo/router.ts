import { packages } from "./packages";
import { coupons } from "./offers";
import { sales } from "./sales";
import { calling } from "./calling";
import { reports } from "./reports";
import { indiaDay } from "./seed";
import { configuration, sameDay } from "./admin";
import { shop } from "./shop";
import { content, support } from "./content";

import { advances } from "./advances";
import { expenses } from "./expenses";
import { registry } from "./registry";
import { cash } from "./cash";
import { transactions } from "./finance";
import { payroll } from "./payroll";
import { performanceReport } from "./performance";
import { capacity } from "./capacity";
import { accessFor, authorize, currentUser, inScope, sessionFor } from "./session";
import { forbidden, invalid } from "./errors";
import type { Dataset } from "./seed";
import { leaves } from "./leaves";
import { attendance } from "./attendance";
import { employees } from "./employees";
import { directory } from "./people";
import { money, paging, unsupported } from "./shared";
import { bookings } from "./bookings";
import { home } from "./home";

export interface LocalRequest {
  db: Dataset;
  generation: string;
  token: string | null;
  path: string;
  method: string;
  params: URLSearchParams;
  body: Record<string, unknown>;
  key: string;
  changed: () => void;
  notify: (name: string, payload: unknown) => void;
}

export function route(r: LocalRequest) {
  const { db, path, method, generation, token, body, params } = r;
  const get = method === "GET";
  if (get && path === "/public/cities") return db.cities;
  if (get && path === "/settings/public")
    return {
      booking: {
        sameDayEnabled: db.preferences.sameDay,
        sameDayAvailable: sameDay(db, indiaDay()),
        cutoffTime: db.preferences.cutoff,
      },
    };
  if (method === "POST" && path === "/auth/dashboard/login") {
    const user = db.employees.find((e) => e.id === body.profileId && e.id <= 9);
    if (!user?.isActive || Object.keys(body).length !== 1) invalid("profileId", "Select a demo profile.");
    return sessionFor(user, generation);
  }
  const user = currentUser(db, generation, token);
  if (method === "POST" && path === "/demo/complete-setup") {
    if (!user.mustResetPassword && user.verificationStatus === "VERIFIED") forbidden();
    user.mustResetPassword = false;
    user.verificationStatus = "VERIFIED";
    r.changed();
    r.notify("profile:updated", { id: user.id });
    return sessionFor(user, generation);
  }
  if (user.mustResetPassword || user.verificationStatus !== "VERIFIED") forbidden();
  const access = accessFor(db, user);
  if (path.startsWith("/support/")) return support(r, access);
  if (/^\/(faqs|social)(\/|$)/.test(path)) return content(r, access);
  if (path.startsWith("/shop/")) return shop(r, access);
  if (
    ["/settings", "/hra/me/pay", "/demo/access", "/demo/geography", "/demo/catalog"].includes(path) ||
    /^\/(demo\/catalog|geography\/hubs)\/\d+$/.test(path)
  )
    return configuration(r, access);
  if (["/demo/reports", "/reports/bookings", "/reports/sales"].includes(path)) return reports(r, access);
  if (
    path.startsWith("/telecalling/") ||
    path === "/demo/calls" ||
    /^\/demo\/customers\/\d+\/calls$/.test(path)
  )
    return calling(r, access);
  if (path.startsWith("/telesales/") || path === "/demo/leads") return sales(r, access);
  if (path.startsWith("/coupons/")) return coupons(r, access);
  if (/^\/(bookings\/packages|customers\/\d+\/packages|demo\/packages)(\/|$)/.test(path))
    return packages(r, access);
  if (/^\/(demo\/)?expenses(\/|$)/.test(path)) return expenses(r, access);
  if (path.startsWith("/demo/staff-advances")) return advances(r, access);
  if (path.startsWith("/invoices/registry")) return registry(r, access);
  if (
    path.startsWith("/demo/cash/") ||
    (path.startsWith("/cash-collection/") && path !== "/cash-collection/pending")
  )
    return cash(r, access);
  if (path.startsWith("/demo/payments")) return transactions(r, access);
  if (path.startsWith("/payroll/") || path === "/incentive-rules/master") return payroll(r, access);
  if (get && path === "/hero-performance/admin") return performanceReport(r, access);
  if (path.startsWith("/capacity-groups")) return capacity(r, access);
  if (/^\/employees(?:\/|$)/.test(path) || path === "/roles") return employees(r, access);
  if (path.startsWith("/hra/attendance") || path === "/hra/me/attendance") return attendance(r, access);
  if (
    /^\/hra\/(me\/)?leaves(\/|$)/.test(path) ||
    ["/hra/me/leave-balances", "/hra/me/leave-eligibility"].includes(path)
  )
    return leaves(r, access);
  if (get) {
    if (path === "/access/me") return access;

    if (path === "/hra/holidays" || path === "/hra/celebrations") return [];
    if (path === "/geography/states")
      return db.states.filter((s) => access.scope.all || access.scope.stateIds.includes(s.id));
    if (path === "/geography/cities")
      return db.cities.filter(
        (c) =>
          (access.scope.all || access.scope.cityIds.includes(c.id)) &&
          (!params.has("stateId") || c.stateId === Number(params.get("stateId"))),
      );
    if (path === "/geography/hubs")
      return db.hubs.filter(
        (h) => inScope(access, h.id) && (!params.has("cityId") || h.cityId === Number(params.get("cityId"))),
      );
    if (
      /^\/stats\/home\/(bookings|scheduled|sources|heroes|hero-leaderboard)$/.test(path) ||
      path === "/reports/users" ||
      path === "/cash-collection/pending"
    )
      return home(r, access);
  }
  if (get && path === "/catalog/services") {
    authorize(access, "/bookings");
    const { items, meta } = paging(db.services, params, 500);
    return {
      ...meta,
      services: items.map((s) => ({
        id: s.id,
        name: s.name,
        slug: "service-" + s.id,
        price: money(s.pricePaise),
        workerCount: s.workerCount,
        duration: 60,
        sortOrder: s.id,
        isActive: true,
        isFeatured: false,
        serviceGroup: null,
        tags: [],
        description: null,
        mrp: null,
        taxMode: "NONE",
        taxValue: null,
        imageUrl: null,
        detailImageUrl: null,
        detailContent: null,
      })),
    };
  }
  if (/^\/(customers|heroes|demo\/heroes)(\/|$)/.test(path)) return directory(r, access);
  if (path === "/payments" || /^\/bookings(\/|$)/.test(path)) return bookings(r, access);
  return unsupported();
}
