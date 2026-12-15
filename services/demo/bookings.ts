import { sameDay } from "./admin";
import { redeem } from "./offers";
import { reserve, summary } from "./packages";
import { paise, stage } from "./finance";
import type { Booking, BookingStatus, CreateBookingPayload } from "@/features/bookings/types";
import type { AccessMe } from "@/features/access/services/access-service";
import { indiaDay, type Dataset, type Job } from "./seed";
import { authorize, inScope } from "./session";
import { forbidden, invalid } from "./errors";
import type { LocalRequest } from "./router";

import {
  between,
  bookedDay,
  bookingNumber,
  conflict,
  dateKey,
  isOpen,
  money,
  paging,
  paid as paidAmount,
  participants,
  region,
  required,
  unavailable,
  unsupported,
} from "./shared";
import { invoicePdf } from "./invoice";
import { heroDTO } from "./people";
import type { EligibleHero } from "@/features/bookings/types";

export function project(db: Dataset, job: Job): Booking {
  const customer = db.customers.find((c) => c.id === job.customerId)!;
  const city = db.cities.find((c) => c.id === customer.cityId)!;
  const service = db.services.find((s) => s.id === job.serviceId)!;
  const pass = db.packages.find((p) => p.id === job.passId);
  const total = money(job.amountPaise);
  const paid = paidAmount(db, job);
  const payments = db.payments
    .filter((p) => p.bookingId === job.id)
    .map((p) => ({
      id: p.id,
      amount: money(p.amountPaise),
      method: p.method,
      reference: p.reference,
      notes: stage(p),
      paidAt: p.paidAt,
      createdAt: p.paidAt,
      updatedAt: p.paidAt,
      status: "PAID" as const,
    }));
  return {
    id: job.id,
    bookingNo: bookingNumber(job.id),
    bookingType: "SINGLE",
    creationSource: pass ? "PACKAGE_VISIT" : job.channel,
    customerServicePackage: pass ? summary(db, pass) : null,
    status: job.status,
    city,
    cityId: city.id,
    version: job.version,
    customerId: customer.id,
    customerName: job.customerName ?? customer.name,
    customerPhone: job.customerPhone ?? customer.phone,
    serviceAddress: job.serviceAddress ?? customer.address,
    servicePincode: city.pincode,
    scheduledDate: job.scheduledDate,
    scheduledFromTime: job.scheduledFromTime,
    scheduledToTime: job.scheduledToTime,
    completedAt: job.completedAt,
    adminNotes: job.adminNotes,
    customerNotes: job.customerNotes,
    payments,
    paymentMethod: job.paymentMethod ?? payments.at(-1)?.method,
    teamMembers: job.assistants.map((id) => ({
      id,
      hero: db.heroes.find((h) => h.id === id)!,
      status: job.status === "COMPLETED" ? "COMPLETED" : "ACTIVE",
    })),
    subtotal: money(job.offer?.original ?? job.amountPaise),
    taxTotal: "0.00",
    discountTotal: money(job.offer?.discount ?? 0),
    couponCode: job.offer?.code,
    payableTotal: total,
    advancePaid: money(paid),
    finalPaid: "0.00",
    paymentStatus: paid === job.amountPaise ? "PAID" : paid ? "PARTIALLY_PAID" : "UNPAID",
    createdAt: job.createdAt,
    updatedAt: job.history.at(-1)!.createdAt,
    statusHistory: job.history,
    assignedHero: db.heroes.find((h) => h.id === job.heroId),
    assignedHeroId: job.heroId,
    items: [
      {
        id: job.id,
        serviceId: service.id,
        name: service.name,
        service: { id: service.id, name: service.name },
        quantity: 1,
        unitPrice: money(job.offer?.original ?? job.amountPaise),
        taxAmount: "0.00",
        totalAmount: total,
      },
    ],
  };
}

export function available(db: Dataset, job: Job) {
  return db.heroes.filter(
    (h) =>
      h.active &&
      h.hubId === job.hubId &&
      h.serviceIds.includes(job.serviceId) &&
      (job.scheduledDate !== indiaDay() || h.duty.includes(indiaDay())) &&
      !db.bookings.some(
        (b) =>
          b.id !== job.id &&
          participants(b).includes(h.id) &&
          b.status !== "CANCELLED" &&
          b.scheduledDate === job.scheduledDate &&
          b.scheduledFromTime === job.scheduledFromTime,
      ),
  );
}

function schedule(day: unknown, time: unknown) {
  const scheduledDate = dateKey(day, "scheduledDate");
  if (typeof time !== "string" || !/^(0[89]|1[0-8]):00$/.test(time))
    invalid("scheduledFromTime", "Choose an hourly slot from 08:00 to 18:00.");
  if (Date.parse(scheduledDate + "T" + time + ":00+05:30") <= Date.now())
    invalid("scheduledDate", "Choose a future slot in India time.");
  return {
    scheduledDate,
    scheduledFromTime: time,
    scheduledToTime: String(Number(time.slice(0, 2)) + 1).padStart(2, "0") + ":00",
  };
}

function capacity(db: Dataset, job: Job) {
  if (!sameDay(db, job.scheduledDate)) conflict("Same-day booking is closed. Select a future date.");
  const reserved = db.bookings.filter(
    (b) =>
      b.id !== job.id &&
      b.hubId === job.hubId &&
      b.serviceId === job.serviceId &&
      b.status === "PENDING_ASSIGNMENT" &&
      b.scheduledDate === job.scheduledDate &&
      b.scheduledFromTime === job.scheduledFromTime,
  );
  const free = available(db, job);
  if (reserved.length >= free.length || participants(job).some((id) => !free.some((h) => h.id === id)))
    conflict("The selected service or team is unavailable in this slot.");
}

function commit(r: LocalRequest, job: Job, event: string) {
  const dto = project(r.db, job);
  r.changed();
  const payload = {
    bookingId: job.id,
    bookingNo: dto.bookingNo,
    status: job.status,
    customerName: dto.customerName,
    heroId: job.heroId,
  };
  r.notify(event, payload);
  if (event === "booking:reassigned") r.notify("booking:assigned", payload);
  if (job.history.at(-1)?.fromStatus !== job.status) r.notify("booking:status_changed", payload);
  if (event !== "booking:updated") r.notify("booking:updated", payload);
  if (event === "booking:assigned" || event === "booking:reassigned")
    r.notify("booking:dispatch_updated", payload);
  r.notify("notification:new", { type: event, ...payload });
  return dto;
}

function create(r: LocalRequest, access: AccessMe) {
  authorize(access, "bookings.create");
  const { db, key } = r;
  const input = r.body as Partial<CreateBookingPayload>;
  const existing = key && db.requests.find((q) => q.key === key && q.userId === access.userId);
  const body = JSON.stringify(input);
  if (existing) {
    if (existing.body !== body) conflict("This key was already used for another request.");
    return project(
      db,
      db.bookings.find((b) => b.id === existing.bookingId)!,
    );
  }
  const customer = db.customers.find((c) => c.id === input.customerId);
  if (!customer || customer.cityId !== input.cityId)
    invalid("customerId", "Choose a local customer in this city.");
  if (!inScope(access, customer.hubId)) forbidden();
  const item = input.items?.[0];
  const service = db.services.find((s) => s.id === item?.serviceId);
  if (
    !service ||
    input.items?.length !== 1 ||
    (item?.quantity ?? 1) !== 1 ||
    (input.bookingType && input.bookingType !== "SINGLE") ||
    input.discountTotal ||
    input.taxTotal
  ) {
    invalid("items", "The demo supports one fixed-price service.");
  }
  if (!customer.active) invalid("customerId", "Choose an active customer.");
  const slot = schedule(input.scheduledDate, input.scheduledFromTime);
  const online = input.paymentMethod === "ONLINE";
  if (input.walletAmount || input.advanceIds?.length || item?.serviceVariantId || input.timeSlotId)
    invalid("items", "This demo accepts a fixed-price service and an hourly slot.");
  if (input.customerPhone && !/^(000\d{7}|[6-9]\d{9})$/.test(input.customerPhone))
    invalid("customerPhone", "Enter a ten-digit phone number.");
  const status = online ? "PENDING_PAYMENT" : "PENDING_ASSIGNMENT";
  const createdAt = new Date().toISOString();
  const job: Job = {
    id: Math.max(...db.bookings.map((b) => b.id)) + 1,
    customerId: customer.id,
    hubId: customer.hubId,
    serviceId: service.id,
    amountPaise: service.pricePaise,
    ...slot,
    assistants: [],
    customerName: required(input.customerName ?? customer.name, "customerName"),
    customerPhone: required(input.customerPhone ?? customer.phone, "customerPhone"),
    serviceAddress: required(input.serviceAddress ?? customer.address, "serviceAddress"),
    adminNotes: input.adminNotes,
    customerNotes: input.customerNotes,
    paymentMethod: input.paymentMethod,
    status,
    channel: "DASHBOARD",
    createdAt,
    version: 1,
    history: [{ id: 1, toStatus: status, source: "DEMO", actorType: "DASHBOARD", createdAt }],
  };
  if (input.passId !== undefined) {
    if (online) conflict("A package visit needs no online payment.");
    reserve(db, job, input.passId);
  }
  if (input.couponCode) {
    redeem(db, job, input.couponCode);
    if (!job.amountPaise && online) conflict("No online payment is due. Choose cash instead.");
  }
  capacity(db, job);
  db.bookings.push(job);
  if (key) db.requests.push({ key, userId: access.userId, bookingId: job.id, body });
  return commit(r, job, "booking:new");
}

function list(r: LocalRequest, access: AccessMe) {
  const { db, params } = r;
  const scoped = db.bookings.filter(region(db, access, params));
  if (r.path === "/bookings/stats") {
    const count = (...statuses: string[]) => scoped.filter((b) => statuses.includes(b.status)).length;
    return {
      total: scoped.length,
      pending: count("PENDING_ASSIGNMENT"),
      assigned: count("ASSIGNED", "ACCEPTED"),
      inProgress: count("IN_PROGRESS"),
      completed: count("COMPLETED"),
      cancelled: count("CANCELLED"),
      paymentIssues: count("PENDING_PAYMENT"),
    };
  }
  const groups: Record<string, string[]> = {
    PENDING_ANY: ["PENDING_PAYMENT", "PENDING_ASSIGNMENT", "ON_HOLD"],
    PROCESSING_ANY: ["ASSIGNED", "ACCEPTED", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS"],
    CANCELLED_ANY: ["CANCELLED", "REFUNDED"],
  };
  const statuses = params
    .getAll("status")
    .flatMap((s) => s.split(","))
    .flatMap((s) => groups[s] ?? [s]);
  const range = between(params, "dateFrom", "dateTo");
  const search = params.get("search")?.trim().toLowerCase() ?? "";
  const payment = params.get("payment");
  const order = params.get("orderBy") ?? "CREATED_DESC";
  if (!/^(CREATED|SCHEDULED)_(ASC|DESC)$/.test(order)) invalid("orderBy", "Unsupported sort.");
  const sort = (b: Job) =>
    order.startsWith("CREATED")
      ? Date.parse(b.createdAt)
      : Date.parse(b.scheduledDate + "T" + b.scheduledFromTime + ":00+05:30");
  const direction = order.endsWith("ASC") ? 1 : -1;
  const rows = scoped
    .filter((b) => {
      if (params.has("customerId") && b.customerId !== Number(params.get("customerId"))) return false;
      if (params.has("assignedHeroId") && b.heroId !== Number(params.get("assignedHeroId"))) return false;
      if (statuses.length && !statuses.includes(b.status)) return false;
      if (params.has("eligibleHeroId")) {
        const id = Number(params.get("eligibleHeroId"));
        if (!access.isSuperAdmin) forbidden();
        if (participants(b).includes(id) || !available(db, b).some((h) => h.id === id)) return false;
      }
      if (
        params.get("bookingKind") === "PACKAGE" ||
        !range(params.get("dateBasis") === "BOOKED" ? bookedDay(b) : b.scheduledDate)
      )
        return false;
      if (payment) {
        const paid = paidAmount(db, b);
        if (payment === "COMPLETED_UNPAID" && b.status !== "COMPLETED") return false;
        if ((payment === "PAID") !== (paid === b.amountPaise)) return false;
      }
      return [
        bookingNumber(b.id),
        b.customerName,
        b.customerPhone,
        b.serviceAddress,
        db.services.find((s) => s.id === b.serviceId)?.name,
        db.heroes.find((h) => h.id === b.heroId)?.name,
      ].some((v) => v?.toLowerCase().includes(search));
    })
    .sort((a, b) => direction * (sort(a) - sort(b) || a.id - b.id));
  const { items, meta } = paging(rows, params, 500);
  return { bookings: items.map((b) => project(db, b)), ...meta };
}

function eligible(db: Dataset, b: Job) {
  const requiredWorkers = db.services.find((s) => s.id === b.serviceId)!.workerCount;
  const heroes = available(db, b).map((h): EligibleHero => {
    const dto = heroDTO(db, h);
    return {
      ...dto,
      onShiftNow: dto.dutyStatus === "ONLINE",
      blockedReason: null,
      skills: db.services.filter((s) => h.serviceIds.includes(s.id)).map((service) => ({ service })),
      locationConfidence: null,
      distanceMeters: null,
    };
  });
  return { requiredWorkers, availableNow: heroes.filter((h) => h.onShiftNow).length, heroes };
}

function history(
  r: LocalRequest,
  job: Job,
  access: AccessMe,
  status: BookingStatus,
  message: string,
  event = "booking:updated",
) {
  job.history.push({
    id: ++job.version,
    fromStatus: job.status,
    toStatus: status,
    message,
    actorId: access.userId,
    createdAt: new Date().toISOString(),
    actorType: "DASHBOARD",
    source: "DEMO",
  });
  job.status = status;
  return commit(r, job, event);
}

function payment(r: LocalRequest, access: AccessMe, b: Job) {
  const { body, db } = r;
  if (!access.isSuperAdmin) forbidden();
  if (body.customerId && body.customerId !== b.customerId) invalid("customerId", "Customer does not match.");
  if (["CANCELLED", "REFUNDED"].includes(b.status)) conflict("This booking is closed.");
  if (!/^\d+(\.\d{1,2})?$/.test(String(body.amount)) || Number(body.amount) <= 0)
    invalid("amount", "Enter a positive amount in rupees.");
  const amountPaise = paise(body.amount);
  const method = String(body.method);
  if (!["CASH", "UPI", "CARD", "NET_BANKING", "OTHER"].includes(method) || body.status !== "PAID")
    invalid("method", "Select a simulated payment method.");
  const remaining = b.amountPaise - paidAmount(db, b);
  if (amountPaise > remaining) conflict("Payment exceeds the remaining balance.");
  const paidAt = String(body.paidAt ?? new Date().toISOString());
  if (!Number.isFinite(Date.parse(paidAt)) || Date.parse(paidAt) > Date.now())
    invalid("paidAt", "Invalid payment date.");
  const reference = String(body.reference ?? "").trim();
  const key = r.key
    ? "key:" + r.key
    : reference
      ? "ref:" + reference.toLowerCase()
      : body.version != null
        ? "booking:" + b.id + ":" + body.version
        : "legacy:" + [b.id, method, amountPaise, body.paidAt ?? ""].join("/");
  if (
    db.payments.some(
      (p) => p.key === key || (reference && p.reference.toLowerCase() === reference.toLowerCase()),
    )
  )
    conflict("This demo payment has already been recorded.");
  db.payments.push({
    key,
    recordedBy: access.userId,
    holderId: b.heroId ?? null,
    id: Math.max(0, ...db.payments.map((p) => p.id)) + 1,
    bookingId: b.id,
    amountPaise,
    method,
    status: "PAID",
    settled: false,
    paidAt,
    reference,
  });
  b.paymentMethod = method;
  const status =
    b.status === "PENDING_PAYMENT" && remaining === amountPaise ? "PENDING_ASSIGNMENT" : b.status;
  history(r, b, access, status, method + " payment of INR " + money(amountPaise), "payment:updated");
  return db.payments.at(-1);
}

const workSteps = ["ASSIGNED", "ACCEPTED", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "COMPLETED"];
export function bookings(r: LocalRequest, access: AccessMe) {
  const { db, body, path, method } = r;
  authorize(access, "/bookings");
  if (method === "GET" && ["/bookings", "/bookings/stats"].includes(path)) return list(r, access);
  if (method === "POST" && path === "/bookings") return create(r, access);
  const match = path.match(/^\/bookings\/(\d+)(?:\/([\w.-]+))?$/);
  const op = match?.[2];
  const pay = path === "/payments" && method === "POST";
  if (
    !pay &&
    (!match ||
      !(
        (method === "GET" && (!op || op === "eligible-heroes" || op === "invoice.pdf")) ||
        (method === "PUT" && !op) ||
        (method === "POST" && op === "reopen") ||
        (method === "PATCH" && ["assign", "status", "cancel", "work-status", "reschedule"].includes(op ?? ""))
      ))
  )
    unsupported();
  if (pay && !body.bookingId) invalid("bookingId", "Choose a booking.");
  const b =
    db.bookings.find((b) => b.id === Number(pay ? body.bookingId : match?.[1]) && inScope(access, b.hubId)) ??
    unavailable();
  if (method === "GET") {
    if (op === "eligible-heroes") return eligible(db, b);
    if (op === "invoice.pdf") {
      const invoice = db.invoices.find((i) => i.bookingId === b.id) ?? unavailable();
      return invoicePdf(project(db, b), invoice.number);
    }
    return project(db, b);
  }
  if (body.version !== undefined && body.version !== b.version)
    conflict("Booking changed. Reload before saving.");
  if (pay) return payment(r, access, b);
  if (op === "assign" || op === "work-status") {
    if (!access.isSuperAdmin) forbidden();
  } else
    authorize(access, op === "cancel" || body.status === "CANCELLED" ? "bookings.cancel" : "bookings.edit");
  if (method === "PUT") {
    const fields = [
      "customerName",
      "customerPhone",
      "serviceAddress",
      "adminNotes",
      "customerNotes",
    ] as const;
    if (Object.keys(body).some((k) => k !== "version" && !fields.some((f) => f === k)))
      invalid(
        "booking",
        "Use the reschedule action for dates. Only contact, address and note edits are supported.",
      );
    const changed = fields.filter((field) => field in body);
    if (!changed.length) invalid("booking", "Choose a field to edit.");
    for (const field of changed) {
      const value = field.endsWith("Notes") ? String(body[field] ?? "").trim() : required(body[field], field);
      if (field === "customerPhone" && !/^(000\d{7}|[6-9]\d{9})$/.test(value))
        invalid(field, "Enter a ten-digit mobile number.");
      b[field] = value;
    }
    return history(r, b, access, b.status, "Updated " + changed.join(", "));
  }
  if (op === "reopen" || op === "reschedule") {
    const reopen = op === "reopen";
    if (reopen ? b.status !== "CANCELLED" : !isOpen(b))
      conflict("Booking cannot be moved in its current state.");
    const reason = reopen ? required(body.reason, "reason") : String(body.reason ?? "");
    Object.assign(b, schedule(body.scheduledDate, body.scheduledFromTime));
    if (b.passId) reserve(db, b, b.passId);
    if (reopen) {
      delete b.heroId;
      b.assistants = [];
    }
    capacity(db, b);
    return history(
      r,
      b,
      access,
      reopen ? "PENDING_ASSIGNMENT" : b.status,
      (reopen ? "Reopened" : "Rescheduled") +
        " for " +
        b.scheduledDate +
        " " +
        b.scheduledFromTime +
        " · " +
        reason,
    );
  }
  if (op === "cancel" || (op === "status" && body.status === "CANCELLED")) {
    if (!isOpen(b) || b.status === "IN_PROGRESS") conflict("Started or closed work cannot be cancelled.");
    const reason = required(body.reason ?? body.message, "reason");
    return history(r, b, access, "CANCELLED", reason, "booking:cancelled");
  }
  if (op === "status") {
    const message = required(body.message, "message");
    if (message.length < 3 || message.length > 500)
      invalid("message", "Enter a reason of 3 to 500 characters.");
    if (!(
      (b.status === "PENDING_ASSIGNMENT" && body.status === "ON_HOLD") ||
      (b.status === "ON_HOLD" && body.status === "PENDING_ASSIGNMENT")
    ))
      invalid("status", "This status change requires a recorded work step.");
    return history(r, b, access, body.status as BookingStatus, message);
  }
  if (!isOpen(b) || b.status === "PENDING_PAYMENT") conflict("Booking is closed or awaiting payment.");
  const possible = available(db, b);
  if (op === "assign") {
    if (!["PENDING_ASSIGNMENT", "ON_HOLD", "ASSIGNED"].includes(b.status))
      conflict("Cannot reassign after acceptance.");
    const selected = possible.find((h) => h.id === body.heroId);
    if (!selected || selected.id === b.heroId || b.assistants.includes(selected.id))
      invalid("heroId", "Choose a different qualified, available Hero in this hub.");
    const previous = db.heroes.find((h) => h.id === b.heroId);
    b.heroId = selected.id;
    return history(
      r,
      b,
      access,
      "ASSIGNED",
      (previous ? "Reassigned from " + previous.name + " to " : "Assigned to ") + selected.name,
      previous ? "booking:reassigned" : "booking:assigned",
    );
  }
  const status = body.status as BookingStatus;
  const reason = required(body.reason, "reason");
  if (!workSteps.includes(status) || !b.heroId)
    invalid("status", "Assign a lead and choose a valid work step.");
  if (body.assignedHeroId && body.assignedHeroId !== b.heroId)
    invalid("assignedHeroId", "Reassign the lead first.");
  if (body.cashCollected) invalid("cashCollected", "Record the payment separately.");
  let details = reason;
  if (body.teamHeroIds !== undefined) {
    const ids = body.teamHeroIds;
    const count = db.services.find((s) => s.id === b.serviceId)!.workerCount;
    if (
      !Array.isArray(ids) ||
      ids.length >= count ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => id === b.heroId || !possible.some((h) => h.id === id))
    )
      invalid("teamHeroIds", "Check team size, availability and skills.");
    b.assistants = ids;
    details +=
      " · Assistants: " +
      (possible
        .filter((h) => ids.includes(h.id))
        .map((h) => h.name)
        .join(", ") || "none");
  }
  if (status === "COMPLETED") {
    const at = String(body.completedAt ?? new Date().toISOString());
    if (!Number.isFinite(Date.parse(at)) || Date.parse(at) > Date.now())
      invalid("completedAt", "Invalid completion date.");
    b.completedAt = at;
    db.invoices.push({ id: b.id, bookingId: b.id, number: "SF-INV-" + b.id, amountPaise: b.amountPaise });
  }
  return history(r, b, access, status, details);
}
