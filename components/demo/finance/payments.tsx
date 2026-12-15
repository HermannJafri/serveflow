"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import {
  getBooking,
  listBookings,
  recordBookingPayment,
} from "@/features/bookings/services/bookings-service";
import {
  Heading,
  css,
  dayLabel,
  useFilters,
  useSave,
  Grid,
  size,
  Panel,
  Metrics,
  ErrorText,
  Search,
} from "../operations/common";
import { Options, label } from "../workforce/shared";
import { listReceipts, settle, handover } from "./api";
import { Balance, Find, Dates, currency, demoLabel } from "./common";

export function CashCollectionView() {
  const [entry, open] = useState(false),
    [cash, view] = useState(true);
  const { isSuperAdmin } = useAccess();
  return (
    <div className={css.space}>
      <Heading
        title="Cash collection"
        sub={demoLabel}
        add="Record payment"
        onAdd={isSuperAdmin ? () => open(true) : undefined}
      />
      <div className={css.actions}>
        <button className={cash ? css.primary : ""} aria-pressed={cash} onClick={() => view(true)}>
          Hero collections
        </button>
        <button className={!cash ? css.primary : ""} aria-pressed={!cash} onClick={() => view(false)}>
          Payments & settlements
        </button>
      </div>
      <Receipts cash={cash} key={String(cash)} />
      {entry && (
        <Panel title="Record demo payment" close={() => open(false)}>
          <PaymentForm close={() => open(false)} />
        </Panel>
      )}
    </div>
  );
}
function PaymentForm({ close }: { close: () => void }) {
  const [search, find] = useState(""),
    [id, choose] = useState(0);
  const bookings = useQuery({
    queryKey: ["finance", "unpaid", search],
    queryFn: () => listBookings({ payment: "UNPAID", search, limit: 500 }),
  });
  const options = bookings.data?.bookings.filter((b) => !["CANCELLED", "REFUNDED"].includes(b.status)) ?? [];
  const details = useQuery({
    queryKey: ["finance", "booking", id],
    queryFn: () => getBooking(id),
    enabled: id > 0,
  });
  const job = details.data;
  const save = useSave(close);
  const total = Math.round(Number(job?.payableTotal) * 100),
    received = Math.round(Number(job?.advancePaid) * 100);
  return (
    <form
      className={css.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (!job) return;
        const f = new FormData(e.currentTarget);
        save.mutate(() =>
          recordBookingPayment({
            bookingId: job.id,
            customerId: job.customerId,
            version: job.version,
            amount: Number(f.get("amount")),
            method: String(f.get("method")),
            reference: String(f.get("reference")).trim(),
          }),
        );
      }}
    >
      <p>{demoLabel}</p>
      <Search
        placeholder="Find unpaid bookings"
        value={search}
        onChange={(v) => {
          find(v);
          choose(0);
        }}
      />
      <label>
        Booking
        <select required name="booking" value={id || ""} onChange={(e) => choose(Number(e.target.value))}>
          <option value="">
            {bookings.isLoading ? "Loading…" : options.length ? "Choose a booking" : "No unpaid bookings"}
          </option>
          {options.map((b) => (
            <option key={b.id} value={b.id}>
              {b.bookingNo} · {b.customerName}
            </option>
          ))}
        </select>
      </label>
      {job && (
        <>
          <Balance total={total} received={received} />
          <label>
            Amount (₹)
            <input
              key={job.id}
              name="amount"
              type="number"
              min=".01"
              step=".01"
              max={(total - received) / 100}
              required
              defaultValue={(total - received) / 100}
            />
          </label>
          <label>
            Method
            <select name="method">
              <Options values={["CASH", "UPI", "CARD", "NET_BANKING"]} />
            </select>
          </label>
          <small>Cash holder · {job.assignedHero?.name ?? "Office"}</small>
          <label>
            Demo reference (optional)
            <input name="reference" maxLength={80} />
          </label>
          <button className={css.primary} disabled={save.isPending}>
            Save payment
          </button>
        </>
      )}
      <ErrorText error={save.error || bookings.error || details.error} />
    </form>
  );
}
function Receipts({ cash }: { cash: boolean }) {
  const f = useFilters(),
    { page, filters, bind, change } = f;
  const { isSuperAdmin, can } = useAccess();
  const [id, select] = useState(0);
  const results = useQuery({
    queryKey: ["finance", "transactions", cash, filters],
    queryFn: () => listReceipts(cash ? { ...filters, method: "CASH" } : filters),
  });
  const payments = (results.data ?? []).filter((p) => !cash || p.holderId);
  const holders = [...new Map(payments.map((p) => [p.holderId, p.holder])).entries()];
  const all = payments.filter((p) => !filters.holder || p.holderId === Number(filters.holder)),
    p = all.find((p) => p.id === id);
  const subtotal = (stage: string) =>
    currency(all.reduce((s, p) => s + (p.stage === stage ? p.amountPaise : 0), 0));
  const save = useSave(() => select(0));
  const sum = (settled: boolean) => all.reduce((s, p) => s + (p.settled === settled ? p.amountPaise : 0), 0);
  return (
    <>
      {cash && results.data && (
        <Metrics
          values={[
            ["With Heroes", subtotal("WITH_HERO")],
            ["To verify", subtotal("COLLECTED")],
            ["Verified", subtotal("VERIFIED")],
            ["Settled", subtotal("SETTLED")],
          ]}
        />
      )}
      {cash && (
        <small>
          Cash stays with the Hero recorded at payment. Filter by Hero for individual totals. Dates refer to
          the payment day.
        </small>
      )}
      {cash && holders.length > 0 && (
        <details className={css.section}>
          <summary style={{ cursor: "pointer" }}>Collections by Hero · {holders.length}</summary>
          {holders.map(([id, name]) => {
            const rows = payments.filter((p) => p.holderId === id);
            const pending = rows
              .filter((p) => p.stage === "WITH_HERO")
              .reduce((s, p) => s + p.amountPaise, 0);
            return (
              <div key={id} className={css.line}>
                <button className={css.link} onClick={() => f.update("holder", String(id))}>
                  {name}
                </button>
                <small>{rows.length} receipts</small>
                <span>{currency(pending)} pending</span>
              </div>
            );
          })}
        </details>
      )}
      {!cash && results.data && (
        <Metrics
          values={[
            ["Payments", all.length],
            ["Received", currency(sum(false) + sum(true))],
            ["Unsettled", currency(sum(false))],
            ["Settled", currency(sum(true))],
          ]}
        />
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <Find f={f} hint="Booking, customer or reference" />
          <select aria-label="Settlement" {...bind("stage")}>
            <option value="">All settlements</option>
            <option value="OPEN">Pending settlement</option>
            <Options values={["SETTLED", "WITH_HERO", "COLLECTED", "VERIFIED"]} />
          </select>
          {cash ? (
            <select aria-label="Hero" {...bind("holder")}>
              <option value="">All Heroes</option>
              {holders.map(([id, name]) => (
                <option value={id ?? ""} key={id}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <select aria-label="Method" {...bind("method")}>
              <option value="">All methods</option>
              <Options values={["CASH", "ONLINE", "UPI", "CARD", "NET_BANKING", "OTHER"]} />
            </select>
          )}
          <Dates f={f} />
          <button onClick={f.reset}>Clear filters</button>
        </div>
        <Grid
          rows={all.slice((page - 1) * size, page * size)}
          total={all.length}
          page={page}
          change={change}
          loading={results.isPending}
          error={results.error}
          retry={results.refetch}
          cols={[
            [
              "Transaction",
              (p) => (
                <>
                  <button
                    className={css.link}
                    onClick={() => {
                      save.reset();
                      select(p.id);
                    }}
                  >
                    TX-{p.id}
                  </button>
                  <small>{dayLabel(p.paidAt)}</small>
                </>
              ),
            ],
            [
              "Booking",
              (p) => (
                <>
                  <Link href={"/bookings?id=" + p.bookingId}>{p.no}</Link>
                  <small>{p.customer}</small>
                </>
              ),
            ],
            [
              cash ? "Held by" : "Method",
              (p) => (cash ? <Link href={"/heroes?id=" + p.holderId}>{p.holder}</Link> : p.method),
            ],
            ["Amount", (p) => currency(p.amountPaise)],
            ["Booking due", (p) => currency(p.balance)],
            ["Settlement", (p) => label(p.stage)],
          ]}
        />
      </div>
      {p && (
        <Panel title={"Demo transaction TX-" + p.id} close={() => select(0)}>
          <div className={css.line}>
            <Link href={"/bookings?id=" + p.bookingId}>{p.no}</Link>
            <Link href={"/customers?id=" + p.customerId}>{p.customer}</Link>
          </div>
          <Balance total={p.total} received={p.received} />
          <h3>
            {p.method} · {currency(p.amountPaise)}
          </h3>
          <p>
            {label(p.stage)} · {p.reference || "No reference"}
          </p>
          {p.timeline.map((event) => (
            <div key={event.action} className={css.line}>
              <span>
                {event.action}
                <small>{event.name}</small>
              </span>
              <span>{dayLabel(event.at)}</span>
            </div>
          ))}
          {p.settled && !p.settlement && (
            <small>Previously reconciled · Historical timestamp unavailable</small>
          )}
          {p.holderId && p.method === "CASH" && <p>Cash holder · {p.holder}</p>}
          {can("cash.verify") && p.stage === "WITH_HERO" && (
            <button
              className={css.primary}
              disabled={save.isPending}
              onClick={() => save.mutate(() => handover(p.id, "collect"))}
            >
              Record collection
            </button>
          )}
          {can("cash.verify") && p.stage === "COLLECTED" && (
            <button
              className={css.primary}
              disabled={save.isPending}
              onClick={() => save.mutate(() => handover(p.id, "verify"))}
            >
              Verify collection
            </button>
          )}
          {!p.settled &&
            (isSuperAdmin || (can("cash.verify") && p.stage === "VERIFIED")) &&
            (["VERIFIED", "PENDING"].includes(p.stage) ? (
              <button
                disabled={save.isPending}
                className={css.primary}
                onClick={() => save.mutate(() => settle(p.id))}
              >
                Mark settled
              </button>
            ) : (
              <small>Settlement requires a verified handover.</small>
            ))}
          <ErrorText error={save.error} />
          <small>{demoLabel}</small>
        </Panel>
      )}
    </>
  );
}
