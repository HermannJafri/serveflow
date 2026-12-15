"use client";
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { listInvoiceRegistry, getInvoiceRegistryDetail } from "@/features/invoices/services/invoices-service";
import { downloadBookingInvoicePdf } from "@/features/bookings/services/bookings-service";
import {
  css,
  Heading,
  Metrics,
  Panel,
  Grid,
  ErrorText,
  dayLabel,
  size,
  useFilters,
} from "../operations/common";
import { label, Options } from "../workforce/shared";
import { rupees, Dates, Find, currency, Balance } from "./common";

export function InvoicesView() {
  const f = useFilters(),
    { page, filters, change, bind } = f;
  const [id, open] = useState(0);
  const list = useQuery({
    queryKey: ["finance", "registry", filters, page],
    queryFn: () => listInvoiceRegistry({ ...filters, page, limit: size }),
  });
  const details = useQuery({
    queryKey: ["finance", "invoice", id],
    queryFn: () => getInvoiceRegistryDetail(id),
    enabled: id > 0,
  });
  const download = useMutation({ mutationFn: downloadBookingInvoicePdf });
  const d = details.data as (typeof details.data & { customerId: number }) | undefined;
  const summary = (list.data as (typeof list.data & { summary: { total: number; paid: number } }) | undefined)
    ?.summary;
  return (
    <div className={css.space}>
      <Heading
        title="Invoices"
        sub="Demo invoices are issued automatically when a booking is completed. PDF files are generated locally."
      />
      {summary && (
        <Metrics
          values={[
            ["Invoices", list.data?.total],
            ["Billed", currency(summary.total)],
            ["Paid", currency(summary.paid)],
            ["Outstanding", currency(summary.total - summary.paid)],
          ]}
        />
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <Find f={f} hint="Invoice, booking or customer" />
          <select aria-label="Status" {...bind("status")}>
            <option value="">All statuses</option>
            <Options values={["PAID", "PARTIALLY_PAID", "UNPAID"]} />
          </select>
          <Dates f={f} start="dateFrom" end="dateTo" />
          <button onClick={f.reset}>Clear filters</button>
        </div>
        <Grid
          rows={list.data?.invoices ?? []}
          total={list.data?.total ?? 0}
          page={page}
          change={change}
          loading={list.isPending}
          error={list.error}
          retry={list.refetch}
          cols={[
            [
              "Invoice",
              (i) => (
                <>
                  <button
                    className={css.link}
                    onClick={() => {
                      download.reset();
                      open(i.id);
                    }}
                  >
                    {i.invoiceNumber}
                  </button>
                  <small>{dayLabel(i.invoiceDate)}</small>
                </>
              ),
            ],
            [
              "Customer",
              (i) => (
                <>
                  {i.billedTo}
                  <small>{i.cityName}</small>
                </>
              ),
            ],
            ["Booking", (i) => <Link href={"/bookings?id=" + i.bookingId}>{i.bookingNo}</Link>],
            ["Total", (i) => rupees(i.amount), "numeric"],
            ["Paid", (i) => rupees(i.totalPaid), "numeric"],
            ["Status", (i) => label(i.status ?? "")],
          ]}
        />
      </div>
      {id > 0 && (
        <Panel title={d?.invoiceNumber ?? "Invoice"} close={() => open(0)}>
          <ErrorText error={details.error || download.error} />
          {details.isPending && <p>Loading invoice…</p>}
          {d && (
            <>
              <h2 className={css.printTitle}>ServeFlow · Demo invoice {d.invoiceNumber}</h2>
              <div className={css.line}>
                <Link href={"/customers?id=" + d.customerId}>{d.billedTo}</Link>
                <Link href={"/bookings?id=" + d.bookingId}>{d.bookingNo}</Link>
              </div>
              <p>
                {d.billingAddress}
                <small>
                  {dayLabel(d.invoiceDate)} · {d.fulfilledBy}
                </small>
              </p>
              <section className={css.section}>
                <h3>Services</h3>
                {d.items.map((line) => (
                  <div key={line.name} className={css.line}>
                    <span>
                      {line.name}
                      <small>
                        {line.qty} × {rupees(line.rate)}
                      </small>
                    </span>
                    <strong>{rupees(line.total)}</strong>
                  </div>
                ))}
                <small>
                  {d.discountTotal > 0 && <>Offer discount −{rupees(d.discountTotal)} · </>}No separate tax
                  applied. Demo invoice.
                </small>
              </section>
              <Balance total={Math.round(d.amount * 100)} received={Math.round(d.totalPaid * 100)} />
              <h3>Demo transactions · {label(d.status ?? "")}</h3>
              {d.transactions.map((t) => (
                <div key={t.id} className={css.line}>
                  <span>
                    TX-{t.id} · {t.method}
                    <small>{dayLabel(t.paidAt)}</small>
                  </span>
                  <strong>{rupees(t.amount)}</strong>
                </div>
              ))}
              <button
                className={css.primary}
                disabled={download.isPending}
                onClick={() => download.mutate(d.bookingId)}
              >
                Download PDF
              </button>
              <button onClick={() => window.print()}>Print invoice</button>
            </>
          )}
        </Panel>
      )}
    </div>
  );
}
