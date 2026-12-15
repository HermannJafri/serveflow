import type { AccessMe } from "@/features/access/services/access-service";
import type { InvoiceRegistryDetail } from "@/features/invoices/types";
import type { LocalRequest } from "./router";
import { authorize } from "./session";
import { project } from "./bookings";
import { invoicePdf } from "./invoice";
import { between, region, doneDay, bookingNumber, paging, paid, unavailable, unsupported } from "./shared";

export function registry(r: LocalRequest, access: AccessMe) {
  authorize(access, "/invoices");
  const { db, path, params } = r;
  if (r.method !== "GET") return unsupported();
  if (path === "/invoices/registry/statuses") return ["UNPAID", "PARTIALLY_PAID", "PAID"];
  const match = path.match(/^\/invoices\/registry(?:\/(\d+)(\/pdf)?)?$/);
  if (!match) return unsupported();
  const jobs = new Map(db.bookings.filter(region(db, access, params)).map((b) => [b.id, b]));
  const dates = between(params, "dateFrom", "dateTo");
  const query = params.get("search")?.toLowerCase().trim() ?? "";
  const rows = db.invoices
    .flatMap((i) => {
      const b = jobs.get(i.bookingId);
      if (
        !b ||
        (match[1] && Number(match[1]) !== i.id) ||
        !dates(doneDay(b)) ||
        params.get("type") === "SUB" ||
        (params.has("bookingId") && Number(params.get("bookingId")) !== b.id) ||
        (params.has("invoiceId") && Number(params.get("invoiceId")) !== i.id)
      )
        return [];
      const service = db.services.find((s) => s.id === b.serviceId)!.name;
      const no = bookingNumber(b.id);
      if (
        ![i.number, b.customerName, b.customerPhone, no, service].some((v) =>
          v?.toLowerCase().includes(query),
        )
      )
        return [];
      const totalPaid = paid(db, b);
      const status = totalPaid === i.amountPaise ? "PAID" : totalPaid ? "PARTIALLY_PAID" : "UNPAID";
      if (params.has("status") && params.get("status") !== status) return [];
      const city = db.cities.find((c) => c.id === db.hubs.find((h) => h.id === b.hubId)!.cityId)!;
      const tx = db.payments.filter((p) => p.bookingId === b.id);
      return [
        {
          id: i.id,
          source: "live" as const,
          invoiceNumber: i.number,
          billedTo: b.customerName ?? null,
          customerId: b.customerId,
          bookingId: b.id,
          bookingNo: no,
          legacyOrderRef: null,
          isSubscription: false,
          service,
          cityId: city.id,
          cityName: city.name,
          amount: i.amountPaise / 100,
          totalPaid: totalPaid / 100,
          invoiceDate: doneDay(b),
          status,
          paymentMode: [...new Set(tx.map((p) => p.method))].join(" + ") || null,
          importedAt: b.completedAt ?? b.createdAt,
        },
      ];
    })
    .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate) || b.id - a.id);
  if (match[1]) {
    const row = rows[0] ?? unavailable(),
      b = jobs.get(row.bookingId)!;
    if (match[2]) return invoicePdf(project(db, b), row.invoiceNumber);
    const detail: InvoiceRegistryDetail & { customerId: number } = {
      ...row,
      gstAmount: 0,
      subTotal: (b.offer?.original ?? b.amountPaise) / 100,
      discountTotal: (b.offer?.discount ?? 0) / 100,
      discountedTotal: row.amount,
      customerPhone: b.customerPhone ?? null,
      customerAltPhone: null,
      billingAddress: b.serviceAddress ?? null,
      fulfilledBy: db.heroes.find((h) => h.id === b.heroId)?.name ?? null,
      items: [
        {
          name: row.service,
          description: null,
          qty: 1,
          rate: (b.offer?.original ?? b.amountPaise) / 100,
          total: (b.offer?.original ?? b.amountPaise) / 100,
        },
      ],
      transactions: db.payments
        .filter((p) => p.bookingId === b.id)
        .map((p) => ({
          id: p.id,
          method: p.method,
          amount: p.amountPaise / 100,
          reference: p.reference,
          paidAt: p.paidAt,
        })),
    };
    return detail;
  }
  const { items, meta } = paging(rows, params, 500);
  const summary = rows.reduce(
    (s, row) => ({
      total: s.total + Math.round(row.amount * 100),
      paid: s.paid + Math.round(row.totalPaid * 100),
    }),
    { total: 0, paid: 0 },
  );
  return { ...meta, invoices: items, summary };
}
