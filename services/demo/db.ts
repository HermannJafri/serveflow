import { contentSeed } from "./content";
import { shopSeed } from "./shop";
import { initialOffer } from "./offers";
import { plansFor, visits } from "./packages";
import { requireDemo } from "@/lib/app-mode";
import { payrollSeed, staffFields, createSeed, indiaDay, initialDuty, SCHEMA, type Dataset } from "./seed";
import { DemoError } from "./errors";

const DATABASE = "serveflow-demo";
const STORE = "workspace";
const KEY = "current";

function corrupt(): never {
  throw new DemoError(503, "Saved demo data is damaged. Export a copy or reset the demo.", "CORRUPT");
}

function ids(rows: { id: number }[]) {
  const set = new Set(rows.map((row) => row.id));
  if (set.size !== rows.length || rows.some((r) => !Number.isSafeInteger(r.id) || r.id < 1)) corrupt();
  return set;
}

export function validate(data: Dataset) {
  if (
    !Number.isSafeInteger(data.revision) ||
    data.revision < 0 ||
    !Number.isInteger(data.seedVersion) ||
    !Number.isInteger(data.seed) ||
    !/^\d{4}-\d\d-\d\d$/.test(data.anchor) ||
    !Array.isArray(data.requests)
  )
    corrupt();
  const states = ids(data.states),
    cities = ids(data.cities),
    hubs = ids(data.hubs);
  const customers = ids(data.customers),
    services = ids(data.services),
    heroes = ids(data.heroes);
  const staff = ids(data.employees),
    jobs = ids(data.bookings);
  for (const group of [
    data.payments,
    data.invoices,
    data.attendance,
    data.expenses,
    data.staffAdvances,
    data.products,
    data.movements,
    data.threads,
    data.faqs,
    data.posts,
    data.leads,
    data.plans,
    data.packages,
    data.offers,
  ])
    ids(group);
  if (staff.size < 9 || !hubs.size || !services.size || !customers.size || !heroes.size || !jobs.size)
    corrupt();
  if (
    data.seedVersion === 1 &&
    (customers.size < 200 || heroes.size < 50 || services.size < 25 || jobs.size < 500)
  )
    corrupt();
  for (const city of data.cities) if (!states.has(city.stateId)) corrupt();
  for (const hub of data.hubs) if (!cities.has(hub.cityId)) corrupt();
  for (const c of data.customers) if (data.hubs.find((h) => h.id === c.hubId)?.cityId !== c.cityId) corrupt();
  for (const h of data.heroes)
    if (!hubs.has(h.hubId) || !Array.isArray(h.duty) || h.serviceIds.some((id) => !services.has(id)))
      corrupt();
  for (const e of data.employees)
    if (
      !e.hubId ||
      !hubs.has(e.hubId) ||
      typeof e.isActive !== "boolean" ||
      !e.department ||
      !e.joiningDate ||
      !Number.isSafeInteger(e.version)
    )
      corrupt();
  for (const a of [...data.attendance, ...data.expenses]) if (!staff.has(a.employeeId)) corrupt();
  if (
    typeof data.preferences.sameDay !== "boolean" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(data.preferences.cutoff)
  )
    corrupt();
  for (const t of data.threads)
    if (
      !customers.has(t.customerId) ||
      !t.messages.length ||
      t.messages.some(
        (m) => m.threadId !== t.id || !m.text || (m.senderAdminId !== null && !staff.has(m.senderAdminId)),
      )
    )
      corrupt();
  const stock = new Map<string, number>();
  for (const m of data.movements) {
    const key = m.hubId + "/" + m.productId,
      total = (stock.get(key) ?? 0) + m.delta;
    if (
      !hubs.has(m.hubId) ||
      !staff.has(m.by) ||
      !data.products.some((p) => p.id === m.productId) ||
      !Number.isSafeInteger(total) ||
      total < 0
    )
      corrupt();
    stock.set(key, total);
  }
  for (const s of data.services) if (!Number.isSafeInteger(s.pricePaise) || s.pricePaise <= 0) corrupt();
  const keys = new Set<string>();
  for (const plan of data.plans)
    if (
      !services.has(plan.serviceId) ||
      !Number.isSafeInteger(plan.pricePaise) ||
      plan.pricePaise <= 0 ||
      !Number.isSafeInteger(plan.visits) ||
      plan.visits < 1 ||
      !Number.isSafeInteger(plan.days) ||
      plan.days < 1
    )
      corrupt();
  for (const p of data.packages) {
    if (
      (p.key && keys.has(p.key)) ||
      !Number.isSafeInteger(p.pricePaise) ||
      p.pricePaise < 1 ||
      p.start > p.validUntil
    )
      corrupt();
    if (p.key) keys.add(p.key);
  }
  for (const l of data.leads)
    if (
      !hubs.has(l.hubId) ||
      !staff.has(l.agentId) ||
      !l.events.length ||
      l.events.some((e) => !staff.has(e.by) || !Number.isFinite(Date.parse(e.at))) ||
      (l.customerId !== undefined &&
        !data.customers.some((c) => c.id === l.customerId && c.hubId === l.hubId)) ||
      (l.converted && !l.customerId)
    )
      corrupt();
  for (const p of data.packages)
    if (
      !customers.has(p.customerId) ||
      !services.has(p.serviceId) ||
      !data.plans.some((v) => v.id === p.planId) ||
      !Number.isSafeInteger(p.visits) ||
      p.visits < 1 ||
      visits(data, p).left < 0
    )
      corrupt();
  for (const b of data.bookings)
    if (
      b.passId !== undefined &&
      (!data.packages.some(
        (p) => p.id === b.passId && p.customerId === b.customerId && p.serviceId === b.serviceId,
      ) ||
        b.amountPaise !== 0)
    )
      corrupt();
  for (const o of data.offers)
    if (!o.code || !o.discountValue || o.serviceIds?.some((id) => !services.has(id))) corrupt();
  for (const b of data.bookings)
    if (
      b.offer &&
      (b.passId ||
        !data.offers.some((o) => o.id === b.offer!.id) ||
        b.offer.original - b.offer.discount !== b.amountPaise ||
        b.offer.discount <= 0)
    )
      corrupt();
  if (typeof data.incentivesEnabled !== "boolean" || !Number.isSafeInteger(data.payroll.nextComponent))
    corrupt();
  ids(data.payroll.components);
  const known = (kind: string, id: number) =>
    kind === "HERO" ? heroes.has(id) : kind === "EMPLOYEE" && staff.has(id);
  for (const c of data.payroll.components)
    if (!known(c.subjectType, c.subjectId) || c.amount <= 0 || !Number.isFinite(c.amount)) corrupt();
  for (const [key, value] of Object.entries(data.payroll.salaries)) {
    const [kind, id] = key.split(":");
    if (!known(kind, Number(id)) || !Number.isFinite(value) || value < 0) corrupt();
  }
  const leaveIds = ids(data.leaves);
  for (const l of data.leaves)
    if (!staff.has(l.userId) || l.fromDate > l.toDate || (l.reviewerId && !staff.has(l.reviewerId)))
      corrupt();
  const attendanceKeys = new Set<string>();
  for (const a of data.attendance) {
    const key = a.employeeId + "/" + a.date;
    if (attendanceKeys.has(key) || (a.leaveId && !leaveIds.has(a.leaveId))) corrupt();
    attendanceKeys.add(key);
  }
  const occupied = new Set<string>();
  for (const b of data.bookings) {
    if (
      !customers.has(b.customerId) ||
      !services.has(b.serviceId) ||
      !hubs.has(b.hubId) ||
      data.customers.find((c) => c.id === b.customerId)?.hubId !== b.hubId ||
      !Number.isSafeInteger(b.amountPaise) ||
      b.amountPaise < 0 ||
      b.history.at(-1)?.toStatus !== b.status ||
      b.history.length !== b.version
    )
      corrupt();
    if (
      !Array.isArray(b.assistants) ||
      (!b.heroId && b.assistants.length) ||
      b.assistants.length >= data.services.find((s) => s.id === b.serviceId)!.workerCount
    )
      corrupt();
    for (const heroId of b.heroId ? [b.heroId, ...b.assistants] : []) {
      const slot = [heroId, b.scheduledDate, b.scheduledFromTime].join("/");
      if (b.status !== "CANCELLED") {
        if (occupied.has(slot)) corrupt();
        occupied.add(slot);
      }
      const h = data.heroes.find((h) => h.id === heroId);
      if (
        !heroes.has(heroId) ||
        h?.hubId !== b.hubId ||
        (!["CANCELLED", "COMPLETED"].includes(b.status) && !h.serviceIds.includes(b.serviceId))
      )
        corrupt();
    }
  }
  for (const e of data.expenses) {
    if (
      !cities.has(e.cityId) ||
      !Number.isSafeInteger(e.amountPaise) ||
      e.amountPaise <= 0 ||
      !Number.isSafeInteger(e.version) ||
      !["PENDING", "APPROVED", "REJECTED", "CANCELLED"].includes(e.status) ||
      (e.payment && e.status !== "APPROVED") ||
      (e.bookingId &&
        !data.bookings.some(
          (b) => b.id === e.bookingId && data.hubs.some((h) => h.id === b.hubId && h.cityId === e.cityId),
        ))
    )
      corrupt();
  }
  if (new Set(data.staffAdvances.map((a) => a.key)).size !== data.staffAdvances.length) corrupt();
  for (const a of data.staffAdvances) {
    if (
      !known(a.subjectType, a.subjectId) ||
      !Number.isSafeInteger(a.amountPaise) ||
      a.amountPaise <= 0 ||
      !a.key ||
      a.events.some((e) => !staff.has(e.by) || !Number.isFinite(Date.parse(e.at))) ||
      !["REQUESTED", "REQUESTED/APPROVED", "REQUESTED/REJECTED", "REQUESTED/APPROVED/DISBURSED"].includes(
        a.events.map((e) => e.status).join("/"),
      )
    )
      corrupt();
  }
  const paymentKeys = new Set<string>();
  const totals = new Map<number, number>();
  for (const p of data.payments) {
    if (p.key) {
      if (paymentKeys.has(p.key)) corrupt();
      paymentKeys.add(p.key);
    }
    if (
      p.status !== "PAID" ||
      typeof p.settled !== "boolean" ||
      !Number.isFinite(Date.parse(p.paidAt)) ||
      (p.holderId !== null &&
        !data.heroes.some(
          (h) => h.id === p.holderId && h.hubId === data.bookings.find((b) => b.id === p.bookingId)?.hubId,
        )) ||
      (p.recordedBy !== undefined && !staff.has(p.recordedBy)) ||
      (p.key && p.settled && !p.settlement) ||
      (p.settlement && p.method === "CASH" && p.holderId && !p.verification) ||
      (p.verification && !p.collection) ||
      (p.collection && (p.method !== "CASH" || !p.holderId)) ||
      (p.settlement && !p.settled) ||
      (p.settled && p.collection && !p.verification) ||
      [p.collection, p.verification, p.settlement].some(
        (s) => s && (!staff.has(s.by) || !Number.isFinite(Date.parse(s.at))),
      )
    )
      corrupt();
    const total = (totals.get(p.bookingId) ?? 0) + p.amountPaise;
    if (
      !jobs.has(p.bookingId) ||
      !Number.isSafeInteger(p.amountPaise) ||
      p.amountPaise <= 0 ||
      total > data.bookings.find((b) => b.id === p.bookingId)!.amountPaise
    )
      corrupt();
    totals.set(p.bookingId, total);
  }
  const invoiced = new Set(data.invoices.map((i) => i.bookingId));
  if (
    new Set(data.invoices.map((i) => i.number)).size !== data.invoices.length ||
    invoiced.size !== data.invoices.length ||
    data.bookings.some((b) => b.status === "COMPLETED" && !invoiced.has(b.id))
  )
    corrupt();
  for (const inv of data.invoices) {
    const job = data.bookings.find((b) => b.id === inv.bookingId);
    if (job?.status !== "COMPLETED" || job.amountPaise !== inv.amountPaise) corrupt();
  }
  for (const req of data.requests) if (!jobs.has(req.bookingId) || !staff.has(req.userId)) corrupt();
}

// Detect accidental damage. This is not an authentication mechanism.
function checksum(json: string) {
  let hash = 2166136261;
  for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619);
  return hash >>> 0;
}

function encode(data: Dataset, generation: string) {
  validate(data);
  const json = JSON.stringify(data);
  return { generation, json, checksum: checksum(json) };
}

function decode(record: ReturnType<typeof encode>) {
  try {
    if (!record?.generation || typeof record.json !== "string" || checksum(record.json) !== record.checksum)
      corrupt();
    const data = JSON.parse(record.json) as Dataset;
    if (data.schema > SCHEMA)
      throw new DemoError(503, "A newer ServeFlow version is required.", "NEWER_SCHEMA");
    const migrated =
      data.schema === 1 || data.schema === 2 || data.schema === 3 || data.schema === 4 || data.schema === 5;
    if (migrated) {
      // v1 had no idempotency log. Never rebuild existing entities on upgrade.
      data.requests ??= [];
      data.staffAdvances ??= [];
      data.leaves ??= [];
      data.incentivesEnabled ??= true;
      data.payroll ??= payrollSeed();
      for (const e of data.employees) Object.assign(e, { ...staffFields(e, data.anchor), ...e });
      for (const s of data.services) s.workerCount ??= [4, 21].includes(s.id) ? 3 : 1;
      for (const c of data.customers) {
        c.version ??= 1;
        c.notes ??= "";
        c.active ??= true;
        c.source ??= (["WEB", "IOS", "ANDROID", "ADMIN"] as const)[c.id % 4];
      }
      for (const b of data.bookings) {
        const c = data.customers.find((c) => c.id === b.customerId)!;
        b.assistants ??= [];
        b.customerName ??= c.name;
        b.customerPhone ??= c.phone;
        b.serviceAddress ??= c.address;
      }
      for (const h of data.heroes) {
        h.duty ??= initialDuty(h.id, data.anchor, data.bookings);
        h.active ??= true;
        h.version ??= 1;
        h.joined ??= data.anchor;
      }
      for (const p of data.payments) {
        p.paidAt ??= data.bookings.find((b) => b.id === p.bookingId)!.scheduledDate + "T12:00:00+05:30";
        p.reference ??= "";
        if (data.schema < 5) p.holderId ??= data.bookings.find((b) => b.id === p.bookingId)?.heroId ?? null;
      }
      for (const e of data.expenses) {
        const employee = data.employees.find((u) => u.id === e.employeeId)!;
        e.cityId ??= data.hubs.find((h) => h.id === employee.hubId)!.cityId;
        e.status ??= "PENDING";
        e.version ??= 1;
      }
      data.offers = data.offers.map((o) => {
        const old = o as unknown as { serviceId: number; percent: number };
        return o.discountType ? o : initialOffer(o.id, o.code, old.percent, old.serviceId, data.anchor);
      });
      data.leads ??= [];
      data.preferences ??= { sameDay: true, cutoff: "23:59", updatedAt: data.anchor };
      if (!data.threads) Object.assign(data, contentSeed(data.anchor, data.customers));
      if (!data.products) Object.assign(data, shopSeed(data.anchor, data.hubs));
      data.plans ??= plansFor(data.packages, data.services);
      for (const p of data.packages) {
        const plan = data.plans.find((v) => v.id === p.id)!;
        p.planId ??= p.id;
        p.pricePaise ??= plan.pricePaise;
        p.name ??= plan.name;
        p.start ??= data.anchor;
        p.changes ??= [];
      }
      data.schema = SCHEMA;
    }
    if (data.schema !== SCHEMA) corrupt();
    validate(data);
    return { data, migrated };
  } catch (error) {
    if (error instanceof DemoError) throw error;
    corrupt();
  }
}

function openDatabase(): Promise<IDBDatabase> {
  requireDemo();
  if (typeof window === "undefined" || !window.indexedDB) {
    throw new DemoError(503, "Browser storage is unavailable.", "STORAGE");
  }
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.createObjectStore(STORE);
      // Only the creation of a new database seeds automatically.
      store.add(encode(createSeed(indiaDay()), crypto.randomUUID()), KEY);
    };
    request.onblocked = () => {
      blocked = true;
      reject(new DemoError(503, "Close other demo tabs and retry.", "BLOCKED"));
    };
    request.onerror = () => reject(new DemoError(503, "Cannot open the local demo database.", "STORAGE"));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      if (blocked) db.close();
      else resolve(db);
    };
  });
}

// One aggregate keeps this small dataset, the mutation revision and the deduplication
// log atomic. Never await external work inside a native IndexedDB transaction.
async function transaction<T>(
  fn: (record: ReturnType<typeof encode>, store: IDBObjectStore) => T,
): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      let result: T;
      let failure: unknown;
      const request = store.get(KEY);
      request.onsuccess = () => {
        try {
          result = fn(request.result, store);
        } catch (error) {
          failure =
            error instanceof DOMException && error.name === "QuotaExceededError"
              ? new DemoError(503, "Insufficient local storage. The last saved version was kept.", "QUOTA")
              : error;
          tx.abort();
        }
      };
      tx.onabort = () =>
        reject(
          failure ?? new DemoError(503, "Storage transaction failed. Check available space.", "STORAGE"),
        );
      tx.oncomplete = () => resolve(result);
    });
  } finally {
    db.close();
  }
}

export function withDataset<T>(action: (data: Dataset, generation: string, changed: () => void) => T) {
  return transaction((record, store) => {
    const { data, migrated } = decode(record);
    let dirty = false;
    const result = action(data, record.generation, () => {
      dirty = true;
    });
    if (result instanceof Promise)
      throw new DemoError(500, "Database actions must be synchronous.", "ASYNC_TRANSACTION");
    if (dirty) data.revision++;
    if (dirty || migrated) store.put(encode(data, record.generation), KEY);
    return result;
  });
}

export function exportSnapshot() {
  return transaction((record) => JSON.stringify(record ?? null));
}

export function resetDataset() {
  return transaction((record, store) => {
    if (record) {
      try {
        decode(record);
      } catch (error) {
        if (!(error instanceof DemoError && error.code === "CORRUPT")) throw error;
      }
    }
    const generation = crypto.randomUUID();
    store.put(encode(createSeed(indiaDay()), generation), KEY);
    return generation;
  });
}
