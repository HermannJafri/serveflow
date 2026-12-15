import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { accessFor, authorize, inScope } from "./session";
import { indiaDay, type Dataset } from "./seed";
import { balance } from "./advances";
import { paise } from "./finance";
import { commitDesk } from "./packages";
import { invalid } from "./errors";
import { conflict, required, unavailable, unsupported } from "./shared";
export function sameDay(db: Dataset, day: string, now = Date.now()) {
  return (
    day !== indiaDay(now) ||
    (db.preferences.sameDay &&
      new Date(now + 330 * 60000).toISOString().slice(11, 16) < db.preferences.cutoff)
  );
}
export function configuration(r: LocalRequest, a: AccessMe) {
  const { db, params, body, path, method } = r;
  if (path === "/settings") {
    authorize(a, "/settings");
    const prefs = db.preferences;
    if (method === "PUT") {
      if (!Array.isArray(body.updates) || !body.updates.length) invalid("updates", "Select a setting.");
      for (const change of body.updates) {
        if (!change || typeof change.value !== "string") invalid("value", "Enter a setting value.");
        if (change.key === "booking.sameDayEnabled" && ["true", "false"].includes(change.value))
          prefs.sameDay = change.value === "true";
        else if (change.key === "booking.cutoffTime" && /^([01]\d|2[0-3]):[0-5]\d$/.test(change.value))
          prefs.cutoff = change.value;
        else invalid("setting", "Check the booking cutoff and same-day option.");
      }
      prefs.updatedAt = new Date().toISOString();
      commitDesk(r, a.userId);
    } else if (method !== "GET") return unsupported();
    return [
      {
        key: "booking.sameDayEnabled",
        label: "Allow same-day bookings",
        type: "BOOLEAN",
        parsedValue: prefs.sameDay,
      },
      {
        key: "booking.cutoffTime",
        label: "Same-day cutoff (IST)",
        type: "STRING",
        parsedValue: prefs.cutoff,
      },
    ].map((v) => ({
      ...v,
      isPublic: true,
      category: "booking",
      updatedAt: prefs.updatedAt,
      value: String(v.parsedValue),
    }));
  }
  if (path === "/hra/me/pay" && method === "GET") {
    const e = db.employees.find((e) => e.id === a.userId)!;
    return {
      enabled: true,
      employee: {
        id: e.id,
        name: e.name,
        employeeCode: "SF-E" + String(e.id).padStart(3, "0"),
        designation: e.role,
      },
      monthlySalary: db.payroll.salaries["EMPLOYEE:" + e.id] ?? null,
      payslips: [],
      advance: balance(db, "EMPLOYEE", e.id),
      attendance: db.attendance
        .filter((t) => t.employeeId === e.id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    };
  }
  if (path === "/demo/access" && method === "GET") {
    authorize(a, "/rules");
    return db.employees
      .filter((e) => e.id <= 9)
      .map((e) => ({
        id: e.id,
        name: e.name,
        role: e.role,
        hub: db.hubs.find((h) => h.id === e.hubId)!.name,
        access: accessFor(db, e),
      }));
  }
  if (path === "/demo/geography" && method === "GET") {
    authorize(a, "/master/geography");
    return db.hubs
      .filter((h) => inScope(a, h.id))
      .map((h) => {
        const city = db.cities.find((c) => c.id === h.cityId)!;
        return {
          ...h,
          city: city.name,
          state: db.states.find((s) => s.id === city.stateId)!.name,
          pincode: city.pincode,
          employees: db.employees.filter((e) => e.hubId === h.id).length,
          heroes: db.heroes.filter((e) => e.hubId === h.id).length,
          customers: db.customers.filter((e) => e.hubId === h.id).length,
        };
      });
  }
  const hub = path.match(/^\/geography\/hubs\/(\d+)$/);
  if (hub && method === "PUT") {
    authorize(a, "/master/geography");
    const h = db.hubs.find((h) => h.id === Number(hub[1]) && inScope(a, h.id)) ?? unavailable();
    if (Object.keys(body).some((k) => k !== "name")) return unsupported();
    const name = required(body.name, "name");
    if (db.hubs.some((v) => v !== h && v.name.toLowerCase() === name.toLowerCase()))
      conflict("This hub name is taken.");
    h.name = name;
    commitDesk(r, h.id);
    return h;
  }
  if (path === "/demo/catalog" && method === "GET") {
    authorize(a, "/master/services");
    return db.services
      .filter((s) => s.name.toLowerCase().includes(params.get("search")?.toLowerCase() ?? ""))
      .map((s) => ({
        ...s,
        heroes: db.heroes.filter((h) => h.active && h.serviceIds.includes(s.id)).length,
      }));
  }
  const price = path.match(/^\/demo\/catalog\/(\d+)$/);
  if (price && method === "POST") {
    authorize(a, "/master/services");
    const s = db.services.find((s) => s.id === Number(price[1])) ?? unavailable();
    if (body.previous !== s.pricePaise) conflict("Price changed. Reopen the service.");
    s.pricePaise = paise(body.price);
    commitDesk(r, s.id);
    return s;
  }
  return unsupported();
}
