import type { AccessMe } from "@/features/access/services/access-service";
import type { Customer, CustomerStats } from "@/features/customers/types";
import type { Hero } from "@/features/heroes/types";
import type { HeroWorkSummary } from "@/features/heroes/services/heroes-service";
import type { LocalRequest } from "./router";
import { indiaDay, type Dataset } from "./seed";
import { authorize, inScope } from "./session";
import { forbidden, invalid } from "./errors";
import {
  between,
  bookingNumber,
  conflict,
  isOpen,
  paging,
  paid,
  participants,
  region,
  required,
  share,
  unavailable,
  unsupported,
} from "./shared";

type Profile = Dataset["heroes"][number];
type Contact = Dataset["customers"][number];

function validateIdentity(r: LocalRequest, existing?: Profile | Contact) {
  const fields = r.path.startsWith("/customers")
    ? ["name", "phone", "email", "address", "notes"]
    : ["name", "phone", "serviceIds"];
  if (existing && !Object.keys(r.body).some((k) => fields.includes(k)))
    invalid("profile", "Choose fields to update.");
  const name = required(r.body.name ?? existing?.name, "name");
  const phone = required(r.body.phone ?? existing?.phone, "phone");
  // 000 is reserved for non-dialable demo contacts.
  if (!/^(000\d{7}|[6-9]\d{9})$/.test(phone))
    invalid("phone", "Use ten digits, starting with 000 for a fictional contact.");
  if (name.length > 100) invalid("name", "Use at most 100 characters.");
  const rows = r.path.startsWith("/customers") ? r.db.customers : r.db.heroes;
  if (rows.some((c) => c.id !== existing?.id && c.phone === phone)) conflict("That number is already registered.");
  if (existing && r.body.version !== undefined && r.body.version !== existing.version)
    conflict("This profile changed. Reload before saving.");
  return { name, phone };
}

function selectHub(r: LocalRequest, access: AccessMe) {
  const hub = r.db.hubs.find((h) => h.id === r.body.hubId || (!r.body.hubId && h.cityId === r.body.cityId));
  if (!hub) invalid("hubId", "Select a hub.");
  if (!inScope(access, hub.id)) forbidden();
  return hub;
}
function customerDTO(db: Dataset, c: Contact) {
  const city = db.cities.find((row) => row.id === c.cityId)!;
  const createdAt = c.joined + "T00:00:00+05:30";
  const addresses = [
    {
      id: c.id,
      label: "Home",
      isDefault: true,
      isActive: true,
      addressLine1: c.address,
      city: { ...city, state: db.states.find((s) => s.id === city.stateId) },
      pincode: city.pincode,
      latitude: "",
      longitude: "",
      createdAt,
    },
  ];
  const row = {
    ...c,
    isActive: c.active,
    whatsappOptIn: false,
    createdAt,
    updatedAt: createdAt,
    addresses,
    registeredFrom: { source: c.source, derived: false },
    _count: { bookings: db.bookings.filter((b) => b.customerId === c.id).length, addresses: addresses.length },
  };
  return row satisfies Customer;
}

function customerStats(rows: Contact[], params: URLSearchParams): CustomerStats {
  const today = indiaDay(),
    within = between(params, "from", "to");
  const split = (list: Contact[]) => {
    const count = (source: string) => list.filter((c) => c.source === source).length;
    return {
      total: list.length,
      web: count("WEB"),
      android: count("ANDROID"),
      ios: count("IOS"),
      admin: count("ADMIN"),
      notRecorded: 0,
    };
  };
  const active = rows.filter((c) => c.active).length;
  const day = split(rows.filter((c) => c.joined === today));
  return {
    total: rows.length,
    active,
    inactive: rows.length - active,
    newThisMonth: rows.filter((c) => c.joined.startsWith(today.slice(0, 7))).length,
    today: day,
    registered: {
      ...(params.has("from") ? split(rows.filter((c) => within(c.joined))) : day),
      from: params.get("from") ?? today,
      to: params.get("to") ?? today,
    },
  };
}

export function customers(r: LocalRequest, access: AccessMe, id?: number) {
  const { db, method, params, path, body } = r;
  authorize(access, "/customers");
  const visible = region(db, access, params);
  const rows = db.customers.filter(visible);
  const c = rows.find((c) => c.id === id);
  if (method === "GET") {
    if (id) return customerDTO(db, c ?? unavailable());
    if (path === "/customers/stats") return customerStats(rows, params);
    const query = params.get("search")?.trim().toLowerCase() ?? "";
    const joined = between(params, "joinedFrom", "joinedTo");
    const filtered = rows
      .filter(
        (c) =>
          joined(c.joined) &&
          (!params.has("registeredFrom") || params.get("registeredFrom") === c.source) &&
          (!params.has("isActive") || String(c.active) === params.get("isActive")) &&
          [c.name, c.phone, c.email, c.address].some((v) => v.toLowerCase().includes(query)),
      )
      .sort((a, b) => b.id - a.id);
    const { items, meta } = paging(filtered, params);
    return { customers: items.map((c) => customerDTO(db, c)), ...meta };
  }
  authorize(access, "customers.edit");
  if (id && !c) unavailable();
  if (c && method === "PATCH") {
    if (body.version !== undefined && c.version !== body.version)
      conflict("Customer changed. Reload before saving.");
    c.active = !c.active;
    c.version++;
  } else {
    const identity = validateIdentity(r, c);
    const email = String(body.email ?? c?.email ?? "")
      .trim()
      .toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid("email", "Enter a valid email address.");
    if (email && db.customers.some((row) => row.id !== id && row.email.toLowerCase() === email))
      conflict("That email is already registered.");
    const address = required(body.address ?? c?.address, "address");
    const fields = { ...identity, email, address, notes: String(body.notes ?? c?.notes ?? "") };
    if (c) Object.assign(c, fields, { version: c.version + 1 });
    else {
      const hub = selectHub(r, access);
      db.customers.push({
        id: Math.max(...db.customers.map((row) => row.id)) + 1,
        ...fields,
        hubId: hub.id,
        cityId: hub.cityId,
        active: true,
        source: "ADMIN",
        joined: indiaDay(),
        version: 1,
      });
    }
  }
  const result = c ?? db.customers.at(-1)!;
  r.changed();
  r.notify("customer:updated", { customerId: result.id });
  return customerDTO(db, result);
}

export function heroDTO(db: Dataset, h: Profile) {
  const hub = db.hubs.find((row) => row.id === h.hubId)!;
  const city = db.cities.find((c) => c.id === hub.cityId)!;
  const jobs = db.bookings.filter((b) => participants(b).includes(h.id));
  const working = jobs.filter((b) => isOpen(b) && b.scheduledDate === indiaDay());
  const online = h.active && h.duty.includes(indiaDay());
  const dto = {
    id: h.id,
    name: h.name,
    phone: h.phone,
    hubId: h.hubId,
    hub,
    cityId: city.id,
    city,
    isActive: h.active,
    dutyStatus: online ? "ONLINE" : "OFFLINE",
    status: h.active ? "ACTIVE" : "INACTIVE",
    rating: 0,
    totalRatings: 0,
    totalBookings: jobs.length,
    isBlacklisted: false,
    createdAt: h.joined + "T00:00:00+05:30",
    todayJobs: working.length,
    working: working.some((b) => b.status === "IN_PROGRESS"),
    serviceIds: h.serviceIds,
    version: h.version,
  };
  return dto satisfies Hero;
}

function work(db: Dataset, h: Profile, params: URLSearchParams): HeroWorkSummary {
  const dto = heroDTO(db, h);
  const range = between(params, "from", "to");
  const jobs = db.bookings
    .filter((b) => participants(b).includes(h.id) && range(b.scheduledDate))
    .sort((a, b) => b.id - a.id);
  const completed = jobs.filter((b) => b.status === "COMPLETED");
  return {
    hero: {
      id: h.id,
      name: h.name,
      phone: h.phone,
      profilePhotoUrl: null,
      rating: dto.rating,
      totalRatings: dto.totalRatings,
      earningsType: null,
      jobRoles: [],
      cityName: dto.city.name,
      hubName: dto.hub.name,
    },
    stats: {
      totalBookings: jobs.length,
      completed: completed.length,
      cancelled: jobs.filter((b) => b.status === "CANCELLED").length,
      active: jobs.filter(isOpen).length,
      completedRevenue: completed.reduce((s, b) => s + share(b, h.id), 0) / 100,
      workValue: completed.reduce((s, b) => s + b.amountPaise, 0) / 100,
      incentiveEarnings: 0,
      penaltyTotal: 0,
      monthlySalary: 0,
      referralsJoined: 0,
      referralsSuccessful: 0,
      referralEarnings: 0,
    },
    bookings: jobs.map((b) => {
      const amount = paid(db, b);
      return {
        id: b.id,
        bookingNo: bookingNumber(b.id),
        status: b.status,
        customerName: b.customerName!,
        customerPhone: b.customerPhone!,
        serviceAddress: b.serviceAddress!,
        serviceCategory: db.services.find((s) => s.id === b.serviceId)!.name,
        cityName: dto.city.name,
        scheduledDate: b.scheduledDate,
        scheduledFromTime: b.scheduledFromTime,
        scheduledToTime: b.scheduledToTime ?? null,
        payableTotal: b.amountPaise / 100,
        paymentStatus: amount === b.amountPaise ? "PAID" : amount ? "PARTIALLY_PAID" : "UNPAID",
        paymentMethod: b.paymentMethod ?? null,
        completedAt: b.completedAt ?? null,
        createdAt: b.createdAt,
        role: b.heroId === h.id ? "PRIMARY" : "PARTNER",
      };
    }),
  };
}

export function heroes(r: LocalRequest, access: AccessMe, id?: number) {
  const { db, path, params, method, body } = r;
  authorize(access, "/heroes");
  const rows = db.heroes.filter(region(db, access, params));
  const h = rows.find((h) => h.id === id);
  if (id && !h) unavailable();
  if (method === "GET") {
    if (h && path.endsWith("/work")) return work(db, h, params);
    if (h) return heroDTO(db, h);
    const active = rows.filter((h) => h.active).length;
    if (path === "/heroes/stats")
      return {
        total: rows.length,
        onDuty: rows.filter((h) => h.active && h.duty.includes(indiaDay())).length,
        working: rows.filter((h) => heroDTO(db, h).working).length,
        ACTIVE: active,
        INACTIVE: rows.length - active,
        PENDING: 0,
        SUSPENDED: 0,
        REJECTED: 0,
        DELETED: 0,
      };
    const search = params.get("search")?.trim().toLowerCase() ?? "";
    const status = params.get("status") ?? params.get("accountState");
    const filtered = rows
      .filter((h) => h.name.toLowerCase().includes(search) || h.phone.includes(search))
      .map((h) => heroDTO(db, h))
      .filter(
        (h) =>
          (!status || h.status === status) &&
          (!params.has("isActive") || params.get("isActive") === String(h.isActive)) &&
          (!params.has("dutyStatus") || params.get("dutyStatus") === h.dutyStatus) &&
          params.get("isBlacklisted") !== "true",
      )
      .sort((a, b) => b.id - a.id);
    const { items, meta } = paging(filtered, params, 500);
    return { heroes: items, ...meta };
  }
  authorize(access, h ? "heroes.edit" : "heroes.create");
  if (h && body.version !== undefined && h.version !== body.version)
    conflict("Hero changed. Reload before saving.");
  if (h && method === "PATCH") {
    if (path.endsWith("/toggle")) {
      h.active = !h.active;
    } else {
      if (typeof body.online !== "boolean" || !h.active)
        invalid("online", "Select a working status for an active Hero.");
      h.duty = h.duty.filter((day) => day !== indiaDay());
      if (body.online) h.duty.push(indiaDay());
    }
    h.version++;
  } else {
    const identity = validateIdentity(r, h);
    const serviceIds = body.serviceIds ?? h?.serviceIds;
    if (
      !Array.isArray(serviceIds) ||
      !serviceIds.length ||
      serviceIds.some((id) => !db.services.some((s) => s.id === id))
    )
      invalid("serviceIds", "Select at least one service.");
    if (h) {
      if (
        db.bookings.some((b) => isOpen(b) && participants(b).includes(h.id) && !serviceIds.includes(b.serviceId))
      )
        conflict("A scheduled booking still needs this skill.");
      Object.assign(h, identity, { serviceIds: [...new Set(serviceIds)], version: h.version + 1 });
    } else {
      db.heroes.push({
        id: Math.max(...db.heroes.map((item) => item.id)) + 1,
        ...identity,
        active: true,
        joined: indiaDay(),
        duty: [],
        serviceIds: [...new Set(serviceIds)],
        version: 1,
        hubId: selectHub(r, access).id,
      });
    }
  }
  const result = h ?? db.heroes.at(-1)!;
  r.changed();
  r.notify("hero:updated", { heroId: result.id });
  return heroDTO(db, result);
}

export function directory(r: LocalRequest, access: AccessMe) {
  const match = r.path.match(/^\/(customers|heroes)(?:\/(stats|\d+)(?:\/(toggle|work))?)?$/);
  const duty = r.path.match(/^\/demo\/heroes\/(\d+)\/duty$/);
  if (duty && r.method === "PATCH") return heroes(r, access, Number(duty[1]));
  if (!match) return unsupported();
  const [, module, key, op] = match;
  const id = Number(key) || undefined;
  if (!(
    (r.method === "GET" && (!op || (id && module === "heroes" && op === "work"))) ||
    (r.method === "POST" && !key) ||
    (r.method === "PUT" && id && !op) ||
    (r.method === "PATCH" && id && op === "toggle")
  ))
    unsupported();
  return module === "heroes" ? heroes(r, access, id) : customers(r, access, id);
}
