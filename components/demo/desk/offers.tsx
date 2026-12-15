"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  listCoupons,
  listRedemptions,
  toggleCoupon,
  createCoupon,
  updateCoupon,
  type CouponPayload,
} from "@/features/settings/services/coupons-service";
import {
  css,
  dayLabel,
  rupees,
  Heading,
  Metrics,
  Panel,
  ErrorText,
  useSave,
  useCatalog,
} from "../operations/common";
import { Pending, Field, Records } from "./common";
export function Offers() {
  const [id, open] = useState(-1),
    [status, filter] = useState("");
  const q = useQuery({ queryKey: ["desk", "coupons"], queryFn: () => listCoupons({ limit: 500 }) });
  const h = useQuery({ queryKey: ["desk", "redemptions"], queryFn: () => listRedemptions({ limit: 10000 }) });
  const services = useCatalog(),
    close = () => open(-1),
    save = useSave(close);
  if (!q.data) return <Pending query={q} />;
  const rows = q.data.coupons,
    o = rows.find((v) => v.id === id);
  function show(n: number) {
    save.reset();
    open(n);
  }
  return (
    <div className={css.space}>
      <Heading
        title="Offers and promotions"
        sub="Apply a code when creating a booking. Eligibility uses completed visits."
        add="New offer"
        onAdd={() => show(0)}
      />
      <Metrics
        values={[
          ["Offers", rows.length],
          ["Active", rows.filter((v) => v.isActive).length],
          ["Redemptions", h.data?.pagination.total ?? 0],
          ["Discounts", rupees(h.data?.totalDiscount ?? 0)],
        ]}
      />
      <Records
        hint="Code or offer name"
        rows={rows.filter((v) => !status || String(v.isActive) === status)}
        match={(v) => v.code + v.name}
        tools={
          <select aria-label="Offer status" value={status} onChange={(e) => filter(e.target.value)}>
            <option value="">All offers</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        }
        cols={[
          [
            "Code",
            (v) => (
              <button className={css.link} onClick={() => show(v.id)}>
                {v.code}
              </button>
            ),
          ],
          ["Offer", (v) => v.name],
          ["Discount", (v) => (v.discountType === "FLAT" ? rupees(v.discountValue) : v.discountValue + "%")],
          ["Applies to", (v) => v.services.map((s) => s.service.name).join(", ") || "All services"],
          ["Expires", (v) => (v.endsAt ? dayLabel(v.endsAt) : "No expiry")],
          ["Used", (v) => v.redeemedCount],
          ["Status", (v) => (v.isActive ? "Active" : "Inactive")],
        ]}
      />
      <h3>Redemption history</h3>
      {h.data ? (
        <Records
          hint="Customer or code"
          match={(r) => r.customer.name + r.coupon.code}
          rows={h.data.redemptions}
          cols={[
            ["Code", (v) => v.coupon.code],
            ["Booking", (v) => <Link href={"/bookings?id=" + v.id}>{v.booking?.bookingNo}</Link>],
            ["Customer", (v) => v.customer.name],
            ["Date", (v) => dayLabel(v.createdAt)],
            ["Saved", (v) => rupees(v.discountAmount)],
          ]}
        />
      ) : (
        <Pending query={h} />
      )}
      {id >= 0 && (
        <Panel title={o?.code ?? "New offer"} close={close}>
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                d = Object.fromEntries(f);
              const payload = {
                ...d,
                discountValue: Number(d.discountValue),
                serviceIds: f.getAll("serviceIds").map(Number),
                minCartAmount: Number(d.minCartAmount) || null,
                maxDiscountAmount: Number(d.maxDiscountAmount) || null,
                usageLimitTotal: Number(d.usageLimitTotal) || null,
                usageLimitPerCustomer: Number(d.usageLimitPerCustomer),
                minCompletedBookings: Number(d.minCompletedBookings),
                startsAt: d.startsAt || null,
                endsAt: d.endsAt || null,
                version: o && "version" in o ? o.version : undefined,
              } as unknown as CouponPayload;
              save.mutate(() => (o ? updateCoupon(o.id, payload) : createCoupon(payload)));
            }}
          >
            <Field name="code" label="Code" value={o?.code} />
            <Field name="name" label="Name" value={o?.name} />
            <label>
              Discount type
              <select name="discountType" defaultValue={o?.discountType}>
                <option value="PERCENTAGE">Percentage</option>
                <option value="FLAT">Flat amount (₹)</option>
              </select>
            </label>
            <Field name="discountValue" label="Discount value" type="number" value={o?.discountValue} />
            <Field
              name="minCartAmount"
              label="Minimum spend (₹)"
              type="number"
              value={o?.minCartAmount ?? ""}
              optional
            />
            <Field
              name="maxDiscountAmount"
              label="Maximum savings (₹)"
              type="number"
              value={o?.maxDiscountAmount ?? ""}
              optional
            />
            <label>
              Eligible customers
              <select name="audience" defaultValue={o?.audience}>
                <option value="ALL">All customers</option>
                <option value="FIRST_TIME">First visit</option>
                <option value="AFTER_N_BOOKINGS">After completed bookings</option>
              </select>
            </label>
            <Field
              name="minCompletedBookings"
              label="Required completed bookings"
              type="number"
              value={o?.minCompletedBookings ?? ""}
              optional
            />
            <label>
              Services · leave empty for all
              <select multiple name="serviceIds" defaultValue={o?.services.map((s) => String(s.service.id))}>
                {services.data?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <Field name="startsAt" label="Starts" type="date" value={o?.startsAt ?? ""} optional />
            <Field name="endsAt" label="Ends" type="date" value={o?.endsAt ?? ""} optional />
            <Field
              name="usageLimitTotal"
              label="Total uses"
              type="number"
              value={o?.usageLimitTotal ?? ""}
              optional
            />
            <Field
              name="usageLimitPerCustomer"
              label="Uses per customer"
              type="number"
              value={o?.usageLimitPerCustomer ?? 1}
            />
            <ErrorText error={save.error ?? services.error} />
            <button disabled={save.isPending || !services.data} className={css.primary}>
              Save offer
            </button>
            {o && (
              <button
                disabled={save.isPending}
                type="button"
                className={css.action}
                onClick={() => save.mutate(() => toggleCoupon(o.id))}
              >
                {o.isActive ? "Deactivate" : "Activate"}
              </button>
            )}
          </form>
        </Panel>
      )}
    </div>
  );
}
