import type { AuthUser, Role } from "@/types/auth";
import type { BookingStatus, StatusHistoryEntry } from "@/features/bookings/types";

import type { Receipt } from "./finance";
import { contentSeed } from "./content";
import { shopSeed } from "./shop";
import { initialLeads } from "./sales";
import { initialOffer } from "./offers";
import { plansFor, type Pass } from "./packages";
export const SCHEMA = 6;
export const departments = ["Operations", "Customer care", "Human resources", "Finance", "Management"];
export function payrollSeed() {
  return {
    salaries: {
      "EMPLOYEE:1": 54000,
      "EMPLOYEE:2": 43500,
      "EMPLOYEE:3": 39000,
      "EMPLOYEE:4": 42000,
      "HERO:1": 24000,
      "HERO:2": 22500,
    } as Record<string, number>,
    components: [] as import("@/features/payroll/services/payroll-service").PayrollComponent[],
    nextComponent: 1,
  };
}
export interface Punch {
  leaveId?: number;
  id: number;
  employeeId: number;
  date: string;
  status: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  originalStatus?: string;
  dayOverride?: string | null;
  dayOverrideNote?: string;
  dayOverrideAt?: string;
}
export type Staff = AuthUser & {
  hubId: number;
  department: string;
  isActive: boolean;
  joiningDate: string;
  version: number;
};
export function staffFields(e: Pick<AuthUser, "id" | "role">, anchor: string) {
  return {
    department:
      e.role === "HR"
        ? departments[2]
        : e.role === "TELE_SALES_EXECUTIVE"
          ? departments[1]
          : e.role.includes("ADMIN")
            ? departments[4]
            : departments[0],
    isActive: true,
    joiningDate: shift(anchor, -365 - e.id),
    version: 1,
  };
}
export const SEED_VERSION = 1;
export const roles: Role[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "OPERATIONS",
  "HR",
  "AREA_MANAGER",
  "SUPERVISOR",
  "TELE_SALES_EXECUTIVE",
];

export function indiaDay(now = Date.now()) {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10);
}

export function shift(day: string, offset: number) {
  return new Date(Date.parse(day) + offset * 86_400_000).toISOString().slice(0, 10);
}

const firstNames = [
  "Aditi",
  "Rohan",
  "Isha",
  "Sameer",
  "Kavya",
  "Neha",
  "Aarav",
  "Meera",
  "Vihaan",
  "Tara",
  "Arjun",
  "Deepa",
  "Nikhil",
  "Zoya",
  "Ananya",
  "Akash",
  "Simran",
  "Ravi",
  "Ritu",
  "Kabir",
  "Asha",
  "Harsh",
  "Priya",
];
const surnames = [
  "Shah",
  "Iyer",
  "Singh",
  "Joshi",
  "Malik",
  "Rao",
  "Das",
  "Jain",
  "Kapoor",
  "Verma",
  "Menon",
  "Khan",
  "Nair",
];
const catalog: [string, number][] = [
  ["Kitchen deep cleaning", 1499],
  ["Bathroom cleaning", 599],
  ["Sofa cleaning", 899],
  ["Whole home cleaning", 3699],
  ["Balcony cleaning", 499],
  ["AC service", 699],
  ["AC installation", 1599],
  ["Refrigerator inspection", 349],
  ["Washing machine service", 749],
  ["Water purifier service", 599],
  ["Tap installation", 299],
  ["Leak repair", 449],
  ["Drain cleaning", 799],
  ["Ceiling fan installation", 399],
  ["Switchboard repair", 349],
  ["Light fitting", 249],
  ["Door repair", 499],
  ["Shelf installation", 649],
  ["Furniture assembly", 999],
  ["Pest control", 1299],
  ["Water tank cleaning", 1699],
  ["Window cleaning", 549],
  ["Floor polishing", 2199],
  ["Mattress cleaning", 799],
  ["Car interior cleaning", 1199],
];
const locations = [
  ["Bihar", "Patna", "Gulmohar", "800001"],
  ["Rajasthan", "Jaipur", "Amber", "302001"],
  ["Maharashtra", "Pune", "Banyan", "411001"],
  ["Karnataka", "Bengaluru", "Lake", "560001"],
  ["Telangana", "Hyderabad", "Lotus", "500001"],
];
const rows = <T>(n: number, fn: (id: number) => T) => Array.from({ length: n }, (_, i) => fn(i + 1));

export interface Job {
  passId?: number;
  offer?: { id: number; code: string; discount: number; original: number };
  id: number;
  customerId: number;
  serviceId: number;
  hubId: number;
  heroId?: number;
  assistants: number[];
  completedAt?: string;
  customerName?: string;
  customerPhone?: string;
  serviceAddress?: string;
  adminNotes?: string;
  customerNotes?: string;
  paymentMethod?: string;
  scheduledToTime?: string;
  amountPaise: number;
  scheduledDate: string;
  scheduledFromTime: string;
  createdAt: string;
  status: BookingStatus;
  version: number;
  history: StatusHistoryEntry[];
  channel: "WEB" | "ANDROID" | "IOS" | "DASHBOARD";
}

export function initialDuty(id: number, anchor: string, bookings: Job[]) {
  const days = new Set(
    bookings.filter((b) => b.heroId === id && b.status !== "CANCELLED").map((b) => b.scheduledDate),
  );
  for (let d = 0; d <= 89; d++) if ((id + d) % 7 !== 0) days.add(shift(anchor, -d));
  return [...days].sort();
}

export function createSeed(anchor: string, seed = 7143) {
  if (!/^\d{4}-\d\d-\d\d$/.test(anchor) || shift(anchor, 0) !== anchor) throw new Error("Invalid seed day");
  let state = seed >>> 0;
  const pick = (count: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * count);
  };
  // The 000 prefix deliberately keeps every fictional contact non-dialable.
  function person(id: number, offset: number) {
    const n = offset + id;
    return {
      id,
      name: firstNames[n % firstNames.length] + " " + surnames[n % surnames.length],
      phone: "000" + String(n).padStart(7, "0"),
    };
  }
  const states = locations.map(([name], i) => ({ id: i + 1, name }));
  const cities = locations.map(([, name, , pincode], i) => ({ id: i + 1, stateId: i + 1, name, pincode }));
  const hubs = locations.map(([, city, area], i) => ({
    id: i + 1,
    cityId: i + 1,
    name: city + " · " + area,
  }));
  const services = catalog.map(([name, price], i) => ({
    id: i + 1,
    name,
    pricePaise: price * 100,
    workerCount: [4, 21].includes(i + 1) ? 3 : 1,
  }));
  const customers = rows(200, (id) => {
    const hubId = ((id - 1) % hubs.length) + 1;
    const city = cities[hubId - 1];
    return {
      ...person(id, 0),
      hubId,
      active: true,
      version: 1,
      notes: "",
      source: (["WEB", "IOS", "ANDROID", "ADMIN"] as const)[id % 4],
      cityId: city.id,
      email: `customer${id}@example.invalid`,
      address: `${id + 10}, ${locations[hubId - 1][2]} Enclave, ${city.name} ${city.pincode}`,
      joined: shift(anchor, id <= 160 ? -120 - pick(120) : -pick(30)),
    };
  });
  const heroes = rows(50, (id) => ({
    ...person(id, 200),
    active: true,
    version: 1,
    joined: shift(anchor, -365),
    duty: [] as string[],
    hubId: ((id - 1) % hubs.length) + 1,
    serviceIds: services.filter((s) => (s.id + id) % 3 !== 0).map((s) => s.id),
  }));
  const employees = rows<Staff>(21, (id) => ({
    ...staffFields({ id, role: roles[(id - 1) % roles.length] }, anchor),
    id,
    name: person(id, 250).name,
    role: roles[(id - 1) % roles.length],
    username: `demo-${id}`,
    hubId: ((id - 1) % hubs.length) + 1,
    mustResetPassword: id === 8,
    verificationStatus: id === 9 ? "PENDING_APPROVAL" : "VERIFIED",
  }));
  const attendance = employees
    .flatMap((employee) =>
      rows<Punch>(30, (day) => {
        const date = shift(anchor, 1 - day);
        const absent = day > 1 && (day + employee.id) % 19 === 0;
        const late = day > 1 && (day + employee.id) % 8 === 0;
        const half = day > 1 && (day + employee.id) % 13 === 0;
        return {
          id: (employee.id - 1) * 30 + day,
          employeeId: employee.id,
          date,
          status:
            day % 7 === 0 ? "WEEKLY_OFF" : absent ? "ABSENT" : half ? "HALF_DAY" : late ? "LATE" : "PRESENT",
          checkInAt: day % 7 === 0 || absent ? null : date + (late ? "T09:45:00+05:30" : "T09:00:00+05:30"),
          checkOutAt:
            day % 7 === 0 || day === 1 || absent
              ? null
              : date + (half ? "T13:00:00+05:30" : "T17:00:00+05:30"),
        };
      }),
    )
    .filter((a) => a.employeeId > 9 || a.date !== anchor);
  const today: BookingStatus[] = [
    "PENDING_ASSIGNMENT",
    "ASSIGNED",
    "ACCEPTED",
    "ON_THE_WAY",
    "ARRIVED",
    "IN_PROGRESS",
    "COMPLETED",
    "COMPLETED",
    "PENDING_PAYMENT",
    "CANCELLED",
    "ON_HOLD",
  ];
  const busy = new Set<string>();
  const bookings = rows<Job>(500, (id) => {
    const age = id <= 33 ? 0 : id <= 50 ? -1 - pick(5) : 1 + pick(88);
    const status =
      age === 0
        ? today[(id - 1) % today.length]
        : age < 0
          ? "PENDING_ASSIGNMENT"
          : pick(8)
            ? "COMPLETED"
            : "CANCELLED";
    const customer = customers[id <= 40 ? id + 159 : pick(160)];
    const service = services[pick(services.length)];
    const scheduledDate = shift(anchor, -age);
    const scheduledFromTime = String(8 + (id % 11)).padStart(2, "0") + ":00";
    const createdDay = shift(anchor, -Math.max(0, age) - (age === 0 ? 0 : pick(5)));
    const createdAt = (createdDay < customer.joined ? customer.joined : createdDay) + "T07:30:00+05:30";
    const slot = scheduledDate + scheduledFromTime + "/";
    const eligible = heroes.filter(
      (h) => h.hubId === customer.hubId && h.serviceIds.includes(service.id) && !busy.has(slot + h.id),
    );
    const heroId = ["CANCELLED", "PENDING_ASSIGNMENT", "ON_HOLD", "PENDING_PAYMENT"].includes(status)
      ? undefined
      : eligible[pick(eligible.length)].id;
    if (heroId) busy.add(slot + heroId);
    return {
      id,
      customerId: customer.id,
      hubId: customer.hubId,
      heroId,
      serviceId: service.id,
      assistants: [],
      customerName: customer.name,
      customerPhone: customer.phone,
      serviceAddress: customer.address,
      completedAt: status === "COMPLETED" ? scheduledDate + "T" + scheduledFromTime + ":00+05:30" : undefined,
      amountPaise: service.pricePaise,
      version: 1,
      createdAt,
      status,
      scheduledDate,
      scheduledFromTime,
      history: [{ id: 1, toStatus: status, source: "DEMO", actorType: "SYSTEM", createdAt }],
      channel: (["WEB", "ANDROID", "IOS", "DASHBOARD"] as const)[pick(4)],
    };
  });
  for (const h of heroes) h.duty = initialDuty(h.id, anchor, bookings);
  const payments: Receipt[] = bookings
    .filter((b) => b.status === "COMPLETED" || b.status === "ACCEPTED")
    .map((b) => ({
      id: b.id,
      bookingId: b.id,
      paidAt: b.completedAt ?? b.createdAt,
      reference: "",
      amountPaise: b.status === "ACCEPTED" ? Math.floor(b.amountPaise / 2) : b.amountPaise,
      holderId: b.heroId ?? null,
      settled: b.scheduledDate < shift(anchor, -5),
      method: pick(2) ? "ONLINE" : "CASH",
      status: "PAID",
    }));
  const invoices = bookings
    .filter((b) => b.status === "COMPLETED")
    .map((b) => ({
      id: b.id,
      bookingId: b.id,
      amountPaise: b.amountPaise,
      number: `SF-INV-${b.id}`,
    }));
  const expenses = rows<import("./expenses").Claim>(45, (id) => {
    const employeeId = 1 + pick(employees.length);
    return {
      id,
      employeeId,
      cityId: hubs[employees[employeeId - 1].hubId - 1].cityId,
      version: 1,
      status: "PENDING",
      date: shift(anchor, -pick(30)),
      category: ["Travel", "Supplies", "Repairs"][id % 3],
      amountPaise: (100 + pick(2000)) * 100,
    };
  });
  const original = rows(15, (id) => ({
    id,
    serviceId: 1 + pick(services.length),
    customerId: id,
    visits: 4,
    validUntil: shift(anchor, 30),
  }));
  const plans = plansFor(original, services);
  const packages: Pass[] = original.map((p) => ({
    ...p,
    planId: p.id,
    name: plans[p.id - 1].name,
    pricePaise: plans[p.id - 1].pricePaise,
    start: anchor,
    changes: [],
  }));
  const offers = rows(5, (id) => initialOffer(id, "FLOW" + id * 5, id * 5, id, anchor));
  return {
    schema: SCHEMA,
    ...contentSeed(anchor, customers),
    ...shopSeed(anchor, hubs),
    preferences: { sameDay: true, cutoff: "23:59", updatedAt: anchor },
    seedVersion: SEED_VERSION,
    anchor,
    seed,
    revision: 0,
    states,
    cities,
    hubs,
    customers,
    heroes,
    employees,
    attendance,
    services,
    bookings,
    payroll: payrollSeed(),
    incentivesEnabled: true,
    leaves: [] as (import("@/features/hra/services/hra-service").Leave & { reviewerId?: number })[],
    payments,
    invoices,
    expenses,
    staffAdvances: rows<import("./advances").StaffAdvance>(12, (id) => ({
      id,
      subjectType: id % 2 ? "EMPLOYEE" : "HERO",
      subjectId: id + 1,
      amountPaise: [125000, 150000, 200000, 250000][id % 4],
      key: "fixture-" + id,
      reason: ["Travel support", "Equipment", "Field visit"][id % 3],
      events: [
        { by: 4, at: shift(anchor, id - 13) + "T10:00:00+05:30", status: "REQUESTED", note: "Demo request" },
        ...(id % 3 === 0
          ? []
          : [
              {
                by: 2,
                at: shift(anchor, id - 13) + "T11:00:00+05:30",
                status: id % 4 === 0 ? ("REJECTED" as const) : ("APPROVED" as const),
                note: "Demo review",
              },
            ]),
        ...(id % 3 !== 0 && id % 4 === 1
          ? [
              {
                by: 1,
                at: shift(anchor, id - 13) + "T12:00:00+05:30",
                status: "DISBURSED" as const,
                note: "Simulation",
              },
            ]
          : []),
      ],
    })),
    leads: initialLeads(customers, anchor),
    plans,
    packages,
    offers,
    requests: [] as { key: string; userId: number; bookingId: number; body: string }[],
  };
}

export type Dataset = ReturnType<typeof createSeed>;
