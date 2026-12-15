import { sameDay } from "./admin";
import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { indiaDay, type Dataset } from "./seed";
import { authorize, inScope } from "./session";
import { invalid, forbidden } from "./errors";
import {
  bookingNumber,
  conflict,
  dateKey,
  participants,
  region,
  required,
  unavailable,
  unsupported,
} from "./shared";
import { commitDesk } from "./packages";
import { customers } from "./people";

export type Activity = {
  at: string;
  by: number;
  action: string;
  note: string;
  follow?: string;
  outcome?: string;
};
export type Prospect = {
  id: number;
  hubId: number;
  name: string;
  phone: string;
  agentId: number;
  customerId?: number;
  converted?: string;
  events: Activity[];
};
export function initialLeads(
  customers: { id: number; hubId: number; phone: string; name: string }[],
  day: string,
): Prospect[] {
  return customers.slice(0, 15).map((c, i) => ({
    id: i + 1,
    customerId: c.id,
    hubId: c.hubId,
    name: c.name,
    phone: c.phone,
    agentId: ({ 2: 7, 4: 14, 1: 21 } as Record<number, number>)[c.hubId] ?? 1,
    events: [{ at: day + "T10:00:00+05:30", by: 1, action: "New", note: "Service enquiry" }],
  }));
}
export function nextFollow(v: unknown) {
  const date = new Date(String(v));
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now())
    invalid("followUpAt", "Select a future follow-up.");
  return date.toISOString();
}
export function agents(db: Dataset, a: AccessMe) {
  return db.employees
    .filter(
      (e) => e.isActive && ["SUPER_ADMIN", "TELE_SALES_EXECUTIVE"].includes(e.role) && inScope(a, e.hubId),
    )
    .map(({ id, name, hubId, role }) => ({ id, name, hubId, role }));
}
export function visibleLead(a: AccessMe, l: Prospect) {
  return inScope(a, l.hubId) && (a.isSuperAdmin || l.agentId === a.userId);
}
export function leadRows(db: Dataset, a: AccessMe, params: URLSearchParams) {
  const visible = region(db, a, params);
  return db.leads
    .filter(
      (l) =>
        visibleLead(a, l) &&
        visible(l) &&
        (!params.has("customerId") || l.customerId === Number(params.get("customerId"))),
    )
    .map((l) => {
      const last = l.events.at(-1)!,
        c = db.customers.find((c) => c.id === l.customerId);
      return {
        ...l,
        name: c?.name ?? l.name,
        phone: c?.phone ?? l.phone,
        agent: db.employees.find((e) => e.id === l.agentId)!.name,
        hub: db.hubs.find((h) => h.id === l.hubId)!.name,
        status: last.action,
        follow: last.follow,
        history: l.events.map((e) => ({ ...e, actor: db.employees.find((u) => u.id === e.by)!.name })),
      };
    })
    .filter(
      (l) =>
        (l.name + " " + l.phone + " " + l.agent)
          .toLowerCase()
          .includes(params.get("search")?.toLowerCase() ?? "") &&
        (!params.has("status") || l.status === params.get("status")),
    )
    .reverse();
}
export function sales(r: LocalRequest, a: AccessMe) {
  const { db, method, path, body, params } = r;
  authorize(a, "/telesales");
  const hubs = db.hubs.filter((h) => inScope(a, h.id)),
    cities = db.cities.filter((c) => hubs.some((h) => h.cityId === c.id));
  if (method === "GET" && path === "/demo/leads")
    return { rows: leadRows(db, a, params), agents: agents(db, a), hubs };
  if (method === "GET" && path.startsWith("/telesales/")) {
    if (path === "/telesales/cities")
      return cities.map((c) => ({
        ...c,
        state: { ...db.states.find((s) => s.id === c.stateId), code: c.name.slice(0, 2).toUpperCase() },
      }));
    const city = cities.find((c) => c.id === Number(params.get("cityId"))) ?? unavailable();
    if (path === "/telesales/services")
      return db.services.map((s) => ({ ...s, price: s.pricePaise / 100, duration: 60, serviceGroup: null }));
    const hub = hubs.find((h) => h.cityId === city.id)!,
      s = db.services.find((s) => s.id === Number(params.get("serviceId"))) ?? unavailable();
    const day = dateKey(params.get("date"), "date"),
      pin = required(params.get("pincode"), "pincode");
    if (!/^\d{6}$/.test(pin)) invalid("pincode", "Use a six-digit pincode.");
    const covered = pin === city.pincode;
    const jobs = db.bookings.filter(
      (b) => b.hubId === hub.id && b.scheduledDate === day && b.status !== "CANCELLED",
    );
    const slots = Array.from({ length: 11 }, (_, i) => {
      const time = String(i + 8).padStart(2, "0") + ":00",
        at = jobs.filter((b) => b.scheduledFromTime === time);
      const free = db.heroes.filter(
        (h) =>
          h.active &&
          h.hubId === hub.id &&
          h.serviceIds.includes(s.id) &&
          (day !== indiaDay() || h.duty.includes(day)) &&
          !at.some((b) => participants(b).includes(h.id)),
      );
      const remainingCapacity = Math.max(
        0,
        free.length - at.filter((b) => b.serviceId === s.id && b.status === "PENDING_ASSIGNMENT").length,
      );
      return {
        time,
        endTime: String(i + 9).padStart(2, "0") + ":00",
        remainingCapacity,
        available:
          sameDay(db, day) &&
          covered &&
          remainingCapacity > 0 &&
          Date.parse(day + "T" + time + ":00+05:30") > Date.now(),
      };
    });
    if (path === "/telesales/availability")
      return {
        coverage: {
          pincode: pin,
          covered,
          reason: covered ? "COVERED" : "PINCODE_UNKNOWN",
          hub: covered ? hub : null,
          location: null,
          distanceMeters: null,
          coveredBy: covered ? "Local pincode" : null,
          knownAddressCount: db.customers.filter((c) => c.cityId === city.id && covered).length,
        },
        availability: covered ? { service: s, hub, slots } : null,
      };
    if (path === "/telesales/slot-bookings") {
      const slot = slots.find((v) => v.time === params.get("time")) ?? unavailable();
      if (!covered) unavailable();
      return {
        slot: { ...slot, durationMinutes: 60 },
        group: null,
        hub,
        bookings: jobs
          .filter((b) => b.scheduledFromTime === slot.time && b.serviceId === s.id)
          .map((b) => ({
            id: b.id,
            bookingNo: bookingNumber(b.id),
            customerName: b.customerName,
            status: b.status,
            fromTime: b.scheduledFromTime,
            toTime: b.scheduledToTime,
            services: s.name,
          })),
      };
    }
  }
  if (path !== "/demo/leads" || method !== "POST") return unsupported();
  const at = new Date().toISOString(),
    by = a.userId,
    note = String(body.note ?? "").trim();
  const agent = (hub: number) => {
    const e = agents(db, a).find((e) => e.id === Number(body.agentId ?? by)) ?? unavailable();
    if (!a.isSuperAdmin && e.id !== by) forbidden();
    if (e.role !== "SUPER_ADMIN" && e.hubId !== hub) invalid("agent", "Choose an agent for this hub.");
    return e.id;
  };
  if (body.action === "create") {
    const name = required(body.name, "name"),
      phone = required(body.phone, "phone"),
      hub = hubs.find((h) => h.id === Number(body.hubId)) ?? unavailable();
    if (!/^(000\d{7}|[6-9]\d{9})$/.test(phone))
      invalid("phone", "Enter ten digits. Use 000 for demo contacts.");
    const customer = db.customers.find((c) => c.phone === phone);
    if (customer && customer.hubId !== hub.id) unavailable();
    if (db.leads.some((l) => l.phone === phone)) conflict("This lead already exists.");
    const lead: Prospect = {
      id: db.leads.length + 1,
      hubId: hub.id,
      name,
      phone,
      agentId: agent(hub.id),
      customerId: customer?.id,
      events: [{ at, by, action: "New", note }],
    };
    db.leads.push(lead);
    commitDesk(r, lead.id);
    return lead;
  }
  const l = db.leads.find((l) => l.id === body.id && visibleLead(a, l)) ?? unavailable();
  if (body.version !== l.events.length) conflict("Lead changed. Refresh and try again.");
  let action = required(body.action, "action");
  if (action === "Assign") {
    if (!a.isSuperAdmin) forbidden();
    l.agentId = agent(l.hubId);
    l.events.push({
      by,
      at,
      action: l.events.at(-1)!.action,
      follow: l.events.at(-1)!.follow,
      note: "Assigned to " + db.employees.find((e) => e.id === l.agentId)!.name,
    });
  } else {
    if (action === "Convert") {
      if (l.customerId || l.converted) conflict("This customer is already linked.");
      const existing = db.customers.find((c) => c.phone === l.phone);
      if (existing && existing.hubId !== l.hubId) unavailable();
      if (existing) {
        l.customerId = existing.id;
        action = "Linked";
      } else {
        const created = customers(
          {
            ...r,
            path: "/customers",
            body: {
              name: l.name,
              phone: l.phone,
              hubId: l.hubId,
              address: required(body.address, "address"),
            },
          },
          a,
        );
        if (!("id" in created)) conflict("Customer creation failed.");
        l.customerId = created.id;
        l.converted = at;
        action = "Converted";
      }
    } else if (!["Interested", "Follow-up", "Not interested"].includes(action))
      invalid("action", "Choose a supported status.");
    l.events.push({
      by,
      at,
      action,
      note,
      follow: action === "Follow-up" ? nextFollow(body.followUpAt) : undefined,
    });
  }
  commitDesk(r, l.id);
  return l;
}
