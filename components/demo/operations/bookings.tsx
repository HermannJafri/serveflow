"use client";

import { read } from "../desk/api";
import { Packages, Passes } from "../desk/packages";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Spin } from "antd";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import * as api from "@/features/bookings/services/bookings-service";
import type { Booking, BookingStatus } from "@/features/bookings/types";
import {
  STATUS_LABEL,
  BookingStatusBadge,
  PaymentStatusBadge,
} from "@/features/bookings/components/booking-status-badge";
import { getCustomer, listCustomers } from "@/features/customers/services/customers-service";
import { indiaDay, shift } from "@/services/demo/seed";
import {
  css,
  useHubs,
  useCatalog,
  useFilters,
  useSave,
  ErrorText,
  Panel,
  Heading,
  Grid,
  Search,
  dayLabel,
  rupees,
  size,
} from "./common";

const groups = {
  PENDING_ANY: "All pending",
  PROCESSING_ANY: "All processing",
  CANCELLED_ANY: "All cancelled",
  ...STATUS_LABEL,
};
const steps: BookingStatus[] = ["ASSIGNED", "ACCEPTED", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS", "COMPLETED"];

export function BookingDesk() {
  const params = useSearchParams();
  if (params.get("view") === "packages") return <Packages />;
  return <Queue key={params.toString()} />;
}

function Queue() {
  const params = useSearchParams();
  const initial = Object.fromEntries(
    [
      ["dateFrom", "from"],
      ["dateTo", "to"],
      ["dateBasis", "basis"],
      ["status", "status"],
      ["hubId", "hubId"],
      ["stateId", "stateId"],
    ]
      .filter(([, k]) => params.has(k))
      .map(([field, k]) => [field, params.get(k)!]),
  );
  const { filters, page, change, bind, reset, update } = useFilters(initial);
  const { can } = useAccess();
  const hubs = useHubs();
  const [id, open] = useState(Number(params.get("id")) || 0);
  const [creating, create] = useState(params.has("customerId") && can("bookings.create"));
  const list = useQuery({
    queryKey: ["bookings", filters, page],
    queryFn: () => api.listBookings({ ...filters, page, limit: size }),
  });
  const stats = useQuery({ queryKey: ["bookings", "stats"], queryFn: api.getBookingStats });
  return (
    <div className={css.space}>
      <Heading
        title="Booking desk"
        sub={
          stats.data
            ? stats.data.pending +
              " awaiting assignment · " +
              stats.data.inProgress +
              " in progress across your region"
            : "Schedule, assign and track service visits."
        }
        add="New booking"
        onAdd={can("bookings.create") ? () => create(true) : undefined}
      />
      <Link className={css.link} href="/bookings?view=packages">
        Packages and visits →
      </Link>
      <ErrorText error={stats.error ?? hubs.error} />
      <div className={css.box}>
        <div className={css.tools}>
          <Search
            placeholder="Booking, customer, service or Hero"
            value={filters.search ?? ""}
            onChange={(v) => update("search", v)}
          />
          <select aria-label="Booking status" {...bind("status")}>
            <option value="">All statuses</option>
            {Object.entries(groups)
              .filter(([s]) => !["DRAFT", "LEGACY_ARCHIVED", "REFUNDED"].includes(s))
              .map(([s, label]) => (
                <option key={s} value={s}>
                  {label}
                </option>
              ))}
          </select>
          <select aria-label="Hub" {...bind("hubId")}>
            <option value="">All hubs</option>
            {hubs.data?.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
          <select aria-label="Payment" {...bind("payment")}>
            <option value="">All payments</option>
            <option value="PAID">Paid</option>
            <option value="UNPAID">Balance due</option>
            <option value="COMPLETED_UNPAID">Completed with balance</option>
          </select>
          <select aria-label="Sort" {...bind("orderBy")}>
            <option value="">Newest first</option>
            <option value="CREATED_ASC">Oldest first</option>
            <option value="SCHEDULED_ASC">Earliest visit</option>
            <option value="SCHEDULED_DESC">Latest visit</option>
          </select>
          <select aria-label="Date basis" {...bind("dateBasis")}>
            <option value="JOB">Service date</option>
            <option value="BOOKED">Booking date</option>
          </select>
          <label>
            From
            <input type="date" {...bind("dateFrom")} />
          </label>
          <label>
            To
            <input type="date" {...bind("dateTo")} />
          </label>
          {filters.stateId && <button onClick={() => update("stateId", "")}>State filter ×</button>}
          <button onClick={reset}>Clear filters</button>
        </div>
        <Grid
          loading={list.isPending}
          error={list.error}
          retry={list.refetch}
          page={page}
          change={change}
          total={list.data?.total ?? 0}
          rows={list.data?.bookings ?? []}
          cols={[
            [
              "Booking",
              (b) => (
                <>
                  <button className={css.link} onClick={() => open(b.id)}>
                    {b.bookingNo}
                  </button>
                  <small>{b.items?.[0]?.name}</small>
                </>
              ),
            ],
            [
              "Customer",
              (b) => (
                <>
                  {b.customerName}
                  <small>{b.city.name}</small>
                </>
              ),
            ],
            [
              "Visit",
              (b) => (
                <>
                  {dayLabel(b.scheduledDate)}
                  <small>{b.scheduledFromTime} IST</small>
                </>
              ),
            ],
            ["Status", (b) => <BookingStatusBadge status={b.status} />],
            ["Hero", (b) => b.assignedHero?.name ?? "Unassigned"],
            [
              "Total",
              (b) => (
                <>
                  {rupees(b.payableTotal)}
                  <small>{b.paymentStatus.replaceAll("_", " ").toLowerCase()}</small>
                </>
              ),
            ],
          ]}
        />
      </div>
      {creating && (
        <Panel title="New booking" close={() => create(false)}>
          <CreateVisit
            initial={Number(params.get("customerId"))}
            done={(b) => {
              create(false);
              reset();
              open(b.id);
            }}
          />
        </Panel>
      )}
      {id > 0 && !creating && <BookingPanel key={id} id={id} close={() => open(0)} />}
    </div>
  );
}

function Slot() {
  const settings = useQuery({
    queryKey: ["settings", "public", "desk"],
    refetchInterval: 60000,
    queryFn: () => read<{ booking: { sameDayAvailable: boolean } }>("settings/public"),
  }).data?.booking;
  const tomorrow = shift(indiaDay(), 1);
  const closed = settings?.sameDayAvailable === false;
  return (
    <fieldset>
      <label>
        Service date
        <input name="day" type="date" required min={closed ? tomorrow : indiaDay()} defaultValue={tomorrow} />
        {closed && <small>Same-day booking is closed.</small>}
      </label>
      <label>
        Start time (IST)
        <select name="time" defaultValue="10:00">
          {Array.from({ length: 11 }, (_, i) => String(i + 8).padStart(2, "0") + ":00").map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
    </fieldset>
  );
}

function CreateVisit({ initial, done }: { initial: number; done: (b: Booking) => void }) {
  const [key] = useState(() => crypto.randomUUID());
  const [search, setSearch] = useState("");
  const [id, pick] = useState(initial);
  const catalog = useCatalog();
  const customers = useQuery({
    queryKey: ["customers", "picker", search],
    queryFn: () => listCustomers({ isActive: true, search, limit: 100 }),
  });
  const profile = useQuery({ queryKey: ["customers", id], queryFn: () => getCustomer(id), enabled: !!id });
  const c = profile.data;
  const save = useSave(done);
  return (
    <form
      className={css.form}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const service = catalog.data?.find((s) => s.id === Number(data.get("service")));
        if (!service || !c) return;
        save.mutate(() =>
          api.createBooking({
            idempotencyKey: key,
            couponCode: String(data.get("coupon") || "").trim() || undefined,
            passId: Number(data.get("pass")) || undefined,
            customerId: c.id,
            customerPhone: c.phone,
            customerName: c.name!,
            cityId: c.addresses[0].city.id,
            serviceAddress: String(data.get("address")),
            adminNotes: String(data.get("notes")),
            paymentMethod: String(data.get("method")),
            scheduledDate: String(data.get("day")),
            scheduledFromTime: String(data.get("time")),
            items: [
              {
                serviceId: service.id,
                name: service.name,
                quantity: 1,
                unitPrice: Number(service.price),
                totalAmount: Number(service.price),
              },
            ],
          }),
        );
      }}
    >
      <p className={css.muted}>
        Use fictional customer details only. Visits and payments stay in this browser.
      </p>
      {c ? (
        <div className={css.line}>
          <div>
            <strong>{c.name}</strong>
            <small>
              {c.phone} · {c.addresses[0].city.name}
            </small>
          </div>
          <button type="button" onClick={() => pick(0)}>
            Change customer
          </button>
        </div>
      ) : (
        <>
          <Search placeholder="Find a customer by name or phone" value={search} onChange={setSearch} />
          <label>
            Customer
            <select value={id || ""} onChange={(e) => pick(Number(e.target.value))} required>
              <option value="">Choose a customer</option>
              {customers.data?.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.phone}
                </option>
              ))}
            </select>
          </label>
          <Link href="/customers?new=1">Create a customer</Link>
        </>
      )}
      {c && (
        <label>
          Service address
          <input name="address" defaultValue={c.addresses[0]?.addressLine1} required />
        </label>
      )}
      <label>
        Service
        <select name="service" required defaultValue="">
          <option value="">Choose a service</option>
          {catalog.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {rupees(s.price!)}
              {Number(s.workerCount) > 1 ? " · Team of " + s.workerCount : ""}
            </option>
          ))}
        </select>
      </label>
      {c && <Passes customerId={c.id} picker />}
      <label>
        Offer code (optional)
        <input name="coupon" placeholder="Enter a promotion code" />
      </label>
      <Slot />
      <label>
        Payment method
        <select name="method">
          <option value="CASH">Pay on service</option>
          <option value="ONLINE">Online · hold until paid</option>
        </select>
      </label>
      <label>
        Office notes
        <textarea name="notes" rows={2} />
      </label>
      <ErrorText error={save.error ?? catalog.error ?? customers.error ?? profile.error} />
      <button className={css.primary} disabled={!c || save.isPending}>
        Create booking
      </button>
    </form>
  );
}

type Action =
  | "Edit booking"
  | "Assign Hero"
  | "Reassign Hero"
  | "Edit assistants"
  | "Record work"
  | "Record payment"
  | "Reschedule"
  | "Cancel booking"
  | "Reopen booking"
  | "Put on hold"
  | "Release hold";

export function BookingPanel({ id, close }: { id: number; close: () => void }) {
  const query = useQuery({ queryKey: ["bookings", "detail", id], queryFn: () => api.getBooking(id) });
  const [edit, setEdit] = useState<{ action: Action; booking: Booking }>();
  const { isSuperAdmin, can, canView } = useAccess();
  const invoice = useMutation({ mutationFn: () => api.downloadBookingInvoicePdf(id) });
  const b = query.data;
  if (!b || query.error)
    return (
      <Panel title="Booking details" close={close}>
        {query.isPending ? <Spin /> : <ErrorText error={query.error} retry={query.refetch} />}
      </Panel>
    );
  const open = !["CANCELLED", "COMPLETED", "REFUNDED"].includes(b.status);
  const balance = Number(b.payableTotal) - Number(b.advancePaid);
  const act = (action: Action, primary = false) => (
    <button
      className={primary ? css.primary : action === "Cancel booking" ? css.danger : ""}
      onClick={() => setEdit({ action, booking: b })}
    >
      {action}
    </button>
  );
  return (
    <Panel title={edit?.action ?? b.bookingNo} close={() => (edit ? setEdit(undefined) : close())}>
      <div className={css.line}>
        <h3>{b.items?.[0]?.name}</h3>
        <BookingStatusBadge status={b.status} />
      </div>
      {edit ? (
        <ChangeVisit {...edit} done={() => setEdit(undefined)} />
      ) : (
        <>
          <section className={css.section}>
            <div>
              {canView("/customers") ? (
                <Link href={"/customers?id=" + b.customerId}>{b.customerName}</Link>
              ) : (
                b.customerName
              )}
              <small>{b.customerPhone}</small>
            </div>
            <p>{b.serviceAddress}</p>
            <strong>
              {dayLabel(b.scheduledDate)} · {b.scheduledFromTime} IST
            </strong>
            {b.adminNotes && <p>{b.adminNotes}</p>}
            <div className={css.actions}>
              {can("bookings.edit") && act("Edit booking")}
              {open && can("bookings.edit") && act("Reschedule")}
              {can("bookings.edit") && b.status === "CANCELLED" && act("Reopen booking", true)}
            </div>
          </section>
          <section className={css.section}>
            <h3>Service team</h3>
            <div>
              {b.assignedHero ? (
                <Link href={"/heroes?id=" + b.assignedHero.id}>{b.assignedHero.name}</Link>
              ) : (
                "No Hero assigned"
              )}
              {b.teamMembers?.map((m) => (
                <small key={m.id}>Assistant · {m.hero.name}</small>
              ))}
            </div>
            {open && (
              <div className={css.actions}>
                {isSuperAdmin &&
                  ["ASSIGNED", "ON_HOLD", "PENDING_ASSIGNMENT"].includes(b.status) &&
                  act(b.assignedHero ? "Reassign Hero" : "Assign Hero", !b.assignedHero)}
                {isSuperAdmin && b.assignedHero && (
                  <>
                    {act("Record work", true)}
                    {act("Edit assistants")}
                  </>
                )}
                {can("bookings.edit") && b.status === "PENDING_ASSIGNMENT" && act("Put on hold")}
                {can("bookings.edit") && b.status === "ON_HOLD" && act("Release hold")}
                {can("bookings.cancel") && b.status !== "IN_PROGRESS" && act("Cancel booking")}
              </div>
            )}
          </section>
          <section className={css.section}>
            <div className={css.line}>
              <h3>{rupees(b.payableTotal)}</h3>
              {b.customerServicePackage && (
                <Link href="/bookings?view=packages">PK-{b.customerServicePackage.id} · Package visit</Link>
              )}
              {Number(b.discountTotal) > 0 && (
                <p>
                  {b.couponCode} · Saved {rupees(b.discountTotal)}
                </p>
              )}
              <PaymentStatusBadge status={b.paymentStatus} />
            </div>
            {b.payments?.map((p) => (
              <div key={p.id} className={css.line}>
                <span>
                  Demo · {dayLabel(p.paidAt)} · {p.method}
                  <small>{p.notes?.replaceAll("_", " ")}</small>
                </span>
                <strong>{rupees(p.amount)}</strong>
              </div>
            ))}
            <div className={css.line}>
              <span>Balance due</span>
              <strong>{rupees(balance)}</strong>
            </div>
            {isSuperAdmin && balance > 0 && b.status !== "CANCELLED" && act("Record payment")}
            {b.status === "COMPLETED" && (
              <>
                <div className={css.line}>
                  <strong>Invoice SF-INV-{id}</strong>
                  <button disabled={invoice.isPending} onClick={() => invoice.mutate()}>
                    Download PDF
                  </button>
                </div>
                <ErrorText error={invoice.error} />
              </>
            )}
          </section>
          <h3>Booking history</h3>
          <section className={css.section}>
            {b.statusHistory
              ?.slice()
              .reverse()
              .map((h) => (
                <div key={h.id} className={css.line}>
                  <div>
                    <strong>{STATUS_LABEL[h.toStatus]}</strong>
                    <p>{h.message}</p>
                    <small>
                      {dayLabel(h.createdAt)} · {h.actorType.toLowerCase()}
                    </small>
                  </div>
                </div>
              ))}
          </section>
        </>
      )}
    </Panel>
  );
}

function ChangeVisit({ booking: b, action, done }: { booking: Booking; action: Action; done: () => void }) {
  const { version, id } = b;
  const team = action === "Edit assistants";
  const assign = action === "Assign Hero" || action === "Reassign Hero";
  const candidates = useQuery({
    queryKey: ["bookings", "eligible", id, version],
    queryFn: () => api.getEligibleHeroes(id),
    enabled: assign || team,
  });
  const people =
    candidates.data?.heroes.filter(
      (h) => h.id !== b.assignedHeroId && (team || !b.teamMembers?.some((m) => m.id === h.id)),
    ) ?? [];
  const save = useSave<unknown>(done);
  const move = action === "Reopen booking" || action === "Reschedule";
  const next = steps[steps.indexOf(b.status) + 1];
  const due = (Number(b.payableTotal) - Number(b.advancePaid)).toFixed(2);
  return (
    <form
      className={css.form}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const value = (key: string) => String(data.get(key) ?? "");
        const reason = value("reason");
        const slot = { version, reason, scheduledDate: value("day"), scheduledFromTime: value("time") };
        save.mutate(async () => {
          switch (action) {
            case "Edit booking":
              return api.updateBooking(id, {
                version,
                customerName: value("name"),
                customerPhone: value("phone"),
                serviceAddress: value("address"),
                adminNotes: value("notes"),
              });
            case "Assign Hero":
            case "Reassign Hero":
              return api.assignHeroToBooking(id, Number(value("hero")), true, version);
            case "Record payment":
              return api.recordBookingPayment({
                version,
                bookingId: id,
                customerId: b.customerId,
                method: value("method"),
                amount: Number(value("amount")),
              });
            case "Record work":
              return api.recordWorkStatus(id, { version, reason, status: value("status") as BookingStatus });
            case "Edit assistants":
              return api.recordWorkStatus(id, {
                version,
                reason,
                status: b.status,
                teamHeroIds: data.getAll("team").map(Number),
              });
            case "Reopen booking":
              return api.reopenBooking(id, slot);
            case "Reschedule":
              return api.rescheduleBooking(id, slot);
            case "Cancel booking":
              return api.cancelBooking(id, reason, version);
            case "Put on hold":
            case "Release hold":
              return api.patchBookingStatus(
                id,
                action === "Put on hold" ? "ON_HOLD" : "PENDING_ASSIGNMENT",
                reason,
                version,
              );
          }
        });
      }}
    >
      {action === "Edit booking" && (
        <>
          <label>
            Customer name
            <input name="name" defaultValue={b.customerName} required />
          </label>
          <label>
            Phone
            <input name="phone" defaultValue={b.customerPhone} required />
          </label>
          <label>
            Service address
            <input name="address" defaultValue={b.serviceAddress} required />
          </label>
          <label>
            Office notes
            <textarea name="notes" defaultValue={b.adminNotes} />
          </label>
        </>
      )}
      {move && <Slot />}
      {action === "Record payment" && (
        <>
          <p>Simulated payment · {rupees(due)} outstanding</p>
          <label>
            Amount (₹)
            <input type="number" name="amount" min="0.01" step="0.01" max={due} defaultValue={due} required />
          </label>
          <label>
            Method
            <select name="method">
              {["CASH", "UPI", "CARD", "NET_BANKING", "OTHER"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {action === "Record work" && (
        <label>
          Work status
          <select name="status" defaultValue={next}>
            {steps
              .filter((s) => s !== b.status)
              .map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
          </select>
        </label>
      )}
      {assign && (
        <label>
          Available Hero
          <select name="hero" required defaultValue="">
            <option value="">Choose a Hero</option>
            {people.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name} · {h.hub?.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {team && candidates.data && (
        <>
          <p>This service allows {candidates.data.requiredWorkers - 1} assistants.</p>
          {candidates.data.requiredWorkers > 1 &&
            people.map((h) => (
              <label key={h.id} className={css.check}>
                <input
                  name="team"
                  type="checkbox"
                  value={h.id}
                  defaultChecked={b.teamMembers?.some((m) => m.id === h.id)}
                />
                {h.name}
              </label>
            ))}
        </>
      )}
      {(assign || team) &&
        (candidates.isLoading ? (
          <Spin />
        ) : (
          !people.length && <p>No other qualified Heroes available for this slot.</p>
        ))}
      {!assign && action !== "Record payment" && action !== "Edit booking" && (
        <label>
          Reason
          <textarea name="reason" required minLength={3} maxLength={500} />
        </label>
      )}
      <ErrorText error={save.error ?? candidates.error} />
      <div className={css.actions}>
        <button type="button" onClick={done}>
          Back
        </button>
        <button
          className={css.primary}
          disabled={
            save.isPending ||
            ((assign || team) && !candidates.data) ||
            (team && candidates.data?.requiredWorkers === 1)
          }
        >
          Save changes
        </button>
      </div>
    </form>
  );
}
