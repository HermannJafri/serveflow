"use client";
import { useState } from "react";
import Link from "next/link";
import {
  getCustomerPackages,
  cancelCustomerPackage,
  changeCustomerPackageValidity,
} from "@/features/customers/services/customers-service";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import { css, dayLabel, rupees, Heading, Metrics, Panel, ErrorText, useSave } from "../operations/common";
import { Pending, Field, Records, useDesk } from "./common";
import { submit, type Register } from "./api";
export function Passes({ customerId, picker = false }: { customerId: number; picker?: boolean }) {
  const q = useQuery({
    queryKey: ["desk", "passes", customerId],
    queryFn: () => getCustomerPackages(customerId),
  });
  if (!q.data) return <Pending query={q} />;
  const available = q.data.filter((p) => p.status === "ACTIVE" && p.left);
  if (picker)
    return available.length ? (
      <label>
        Visit package
        <select
          name="pass"
          onChange={(e) => {
            const selected = available.find((p) => p.id === Number(e.target.value));
            const service = e.currentTarget.form?.elements.namedItem("service");
            if (selected?.serviceId && service instanceof HTMLSelectElement)
              service.value = String(selected.serviceId);
          }}
        >
          <option value="">No package</option>
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.packageName} · PK-{p.id} · {p.left} left
            </option>
          ))}
        </select>
      </label>
    ) : null;
  return (
    <section>
      <Link className={css.link} href="/bookings?view=packages">
        Packages and visits
      </Link>
      {q.data.map((p) => (
        <p key={p.id}>
          {p.packageName} · {p.status} · {p.usedVisits}/{p.totalVisits} used · {p.left} available
        </p>
      ))}
    </section>
  );
}
export function Packages() {
  const q = useDesk<Register>("demo/packages");
  const { isSuperAdmin: admin } = useAccess();
  const [view, set] = useState("Purchases"),
    [id, open] = useState(-1),
    [key, fresh] = useState("");
  const close = () => open(-1);
  const save = useSave<unknown>(close);
  function show(i: number) {
    save.reset();
    fresh(crypto.randomUUID());
    open(i);
  }
  if (!q.data) return <Pending query={q} />;
  const { plans, rows, customers, services } = q.data;
  const p = plans.find((v) => v.id === id),
    r = rows.find((v) => v.id === id),
    catalog = view === "Plans";
  const tabs = (
    <select aria-label="Package view" value={view} onChange={(e) => set(e.target.value)}>
      <option>Purchases</option>
      <option>Plans</option>
    </select>
  );
  return (
    <div className={css.space}>
      <Link href="/bookings">← Booking desk</Link>
      <Heading
        title="Service packages"
        sub="Reserve visits at booking. Completed visits count toward usage."
        add={catalog ? "New plan" : "Record purchase"}
        onAdd={admin ? () => show(0) : undefined}
      />
      <Metrics
        values={[
          ["Active plans", plans.filter((v) => v.active).length],
          ["Purchases", rows.length],
          ["Reserved visits", rows.reduce((s, v) => s + v.reserved, 0)],
          ["Visits used", rows.reduce((s, v) => s + v.usedVisits, 0)],
        ]}
      />
      {catalog ? (
        <Records
          tools={tabs}
          rows={plans}
          hint="Search plans"
          match={(v) => v.name}
          cols={[
            [
              "Plan",
              (v) => (
                <button className={css.link} onClick={() => show(v.id)}>
                  {v.name}
                </button>
              ),
            ],
            ["Visits", (v) => v.visits],
            ["Validity", (v) => v.days + " days"],
            ["Price", (v) => rupees(v.pricePaise / 100)],
            ["Status", (v) => (v.active ? "Active" : "Inactive")],
          ]}
        />
      ) : (
        <Records
          tools={tabs}
          rows={rows}
          hint="Customer, package or phone"
          match={(v) => v.customer.name + v.customer.phone + v.packageName + "PK-" + v.id}
          cols={[
            [
              "Purchase",
              (v) => (
                <button className={css.link} onClick={() => show(v.id)}>
                  PK-{v.id} · {v.packageName}
                </button>
              ),
            ],
            ["Customer", (v) => <Link href={"/customers?id=" + v.customer.id}>{v.customer.name}</Link>],
            ["Used", (v) => v.usedVisits + " / " + v.totalVisits],
            ["Reserved", (v) => v.reserved],
            ["Available", (v) => v.left],
            ["Expires", (v) => dayLabel(v.endDate)],
            ["Status", (v) => v.status],
          ]}
        />
      )}
      {id >= 0 && (
        <Panel
          title={catalog ? (p?.name ?? "New plan") : (r?.packageName ?? "Record purchase")}
          close={close}
        >
          {catalog ? (
            <form
              className={css.form}
              onSubmit={(e) => {
                e.preventDefault();
                const d = Object.fromEntries(new FormData(e.currentTarget));
                save.mutate(() =>
                  submit("demo/packages", {
                    ...d,
                    id: p?.id,
                    version: p?.version,
                    active: d.active === "yes",
                  }),
                );
              }}
            >
              <Field label="Plan name" name="name" value={p?.name} />
              <label>
                Service
                <select name="serviceId" defaultValue={p?.serviceId}>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <Field label="Price (₹)" name="price" type="number" value={p && p.pricePaise / 100} />
              <Field label="Visits" name="visits" type="number" value={p?.visits} />
              <Field label="Validity in days" name="days" type="number" value={p?.days} />
              <label>
                Availability
                <select name="active" defaultValue={p?.active === false ? "no" : "yes"}>
                  <option value="yes">Active</option>
                  <option value="no">Inactive</option>
                </select>
              </label>
              {admin && (
                <button className={css.primary} disabled={save.isPending}>
                  Save plan
                </button>
              )}
            </form>
          ) : !r ? (
            <form
              className={css.form}
              onSubmit={(e) => {
                e.preventDefault();
                const d = new FormData(e.currentTarget);
                const plan = plans.find((v) => v.id === Number(d.get("planId")));
                save.mutate(() =>
                  submit("demo/packages/purchase", { ...Object.fromEntries(d), version: plan?.version }, key),
                );
              }}
            >
              <p>Record an existing demo entitlement from today. No payment is taken.</p>
              <label>
                Plan
                <select name="planId" required>
                  {plans
                    .filter((v) => v.active)
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} · {rupees(v.pricePaise / 100)}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Customer
                <select required name="customerId">
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.phone}
                    </option>
                  ))}
                </select>
              </label>
              <button className={css.primary} disabled={save.isPending}>
                Confirm purchase
              </button>
            </form>
          ) : (
            <div className={css.space}>
              <strong>
                {r.customer.name} · {rupees(r.pricePaise / 100)}
              </strong>
              <p>
                {r.service.name} · {r.status}
              </p>
              <p>
                {dayLabel(r.startDate)} – {dayLabel(r.endDate)} · {r.left} available
              </p>
              {r.status === "ACTIVE" && r.left > 0 && (
                <Link href={"/bookings?customerId=" + r.customer.id}>Book a visit</Link>
              )}
              {r.visitBookings.map((b) => (
                <Link key={b.id} href={"/bookings?id=" + b.id}>
                  {b.bookingNo} · {dayLabel(b.scheduledDate)} · {b.status}
                </Link>
              ))}
              {r.validityChanges.map((c) => (
                <p key={c.id}>
                  {c.newEndDate} · {c.reason} · {c.changedBy}
                </p>
              ))}
              {admin && !r.cancelledAt && (
                <form
                  className={css.form}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const d = new FormData(e.currentTarget);
                    save.mutate(() =>
                      changeCustomerPackageValidity(
                        r.customer.id,
                        r.id,
                        String(d.get("end")),
                        String(d.get("reason")),
                      ),
                    );
                  }}
                >
                  <Field name="end" label="New expiry" type="date" value={r.endDate} />
                  <Field name="reason" label="Reason" />
                  <button className={css.action}>Change expiry</button>
                  <button
                    className={css.action}
                    type="button"
                    onClick={() => {
                      if (confirm("Cancel this package without an automatic refund?"))
                        save.mutate(() => cancelCustomerPackage(r.customer.id, r.id));
                    }}
                  >
                    Cancel package
                  </button>
                </form>
              )}
            </div>
          )}
          <ErrorText error={save.error} />
        </Panel>
      )}
    </div>
  );
}
