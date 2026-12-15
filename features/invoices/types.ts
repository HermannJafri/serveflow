/** legacy: imported from the old Jiffit. live: issued by the new system, numbered on from the old series. */
export type InvoiceSource = "legacy" | "live";

export interface InvoiceRegistryRow {
  id: number;
  source: InvoiceSource;
  invoiceNumber: string | null;
  billedTo: string | null;
  bookingId: number;
  bookingNo: string;
  legacyOrderRef: number | null;
  isSubscription: boolean;
  service: string | null;
  cityId: number | null;
  cityName: string | null;
  amount: number;
  totalPaid: number;
  invoiceDate: string | null;
  status: string | null;
  /** How it was paid: CASH, UPI, RAZORPAY, … or several joined ("CASH + UPI"). Null when nothing was paid. */
  paymentMode: string | null;
  importedAt: string;
}

export interface InvoiceRegistryPage {
  invoices: InvoiceRegistryRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface InvoiceLineItem {
  name: string;
  description: string | null;
  qty: number;
  rate: number;
  total: number;
}

export interface InvoiceTransaction {
  id: number;
  amount: number;
  method: string | null;
  reference: string | null;
  paidAt: string;
}

export interface InvoiceRegistryDetail extends InvoiceRegistryRow {
  gstAmount: number;
  subTotal: number;
  discountTotal: number;
  discountedTotal: number;
  customerPhone: string | null;
  customerAltPhone: string | null;
  billingAddress: string | null;
  fulfilledBy: string | null;
  items: InvoiceLineItem[];
  transactions: InvoiceTransaction[];
}

export interface InvoiceRegistryFilter {
  page?: number;
  limit?: number;
  invoiceId?: number;
  bookingId?: number;
  cityId?: number;
  type?: "SUB" | "ST";
  status?: string;
  search?: string;
  /** Invoice dates, YYYY-MM-DD, both included. */
  dateFrom?: string;
  dateTo?: string;
}
