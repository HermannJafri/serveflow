import apiClient from "@/services/api/client";

export type ExpenseStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface ExpenseCategory {
  key: string;
  label: string;
  bookingRequired: boolean;
  receiptRequired: boolean;
  noteRequired: boolean;
}

/**
 * A person's float: credited − returned − approved is what they hold
 * (`available`, below zero when the company owes them); pending claims are
 * not taken off until approved, and `afterPending` is what is left once they are.
 */
export interface Float {
  credited: number;
  returned: number;
  approved: number;
  pending: number;
  available: number;
  afterPending: number;
}

export interface Expense {
  id: number;
  expenseDate: string;
  category: string;
  categoryLabel: string;
  amount: number;
  note: string | null;
  receiptUrl: string | null;
  status: ExpenseStatus;
  reviewedAt: string | null;
  reviewNote: string | null;
  reviewedBy: { id: number; name: string } | null;
  createdAt: string;
  user: { id: number; name: string; username: string };
  city: { id: number; name: string };
  booking: { id: number; bookingNo: string; customerName: string | null; scheduledDate: string | null; status: string } | null;
  /** The submitter's float, on the admin list. */
  float?: Float | null;
}

export interface ExpenseList {
  items: Expense[];
  total: number;
  page: number;
  limit: number;
  totals: Record<ExpenseStatus, { count: number; amount: number }>;
}

export interface MyExpenseSummary {
  float: Float;
  cities: { id: number; name: string }[];
  defaultCityId: number | null;
  categories: ExpenseCategory[];
  maxAgeDays: number;
  /** Admin or super admin: may approve, reject and move float. */
  canReview: boolean;
}

export interface BookingOption {
  id: number;
  bookingNo: string;
  customerName: string | null;
  scheduledDate: string | null;
  status: string;
  /** Pending or approved travel claims already pointing at this booking. */
  travelClaims: number;
}

export interface FloatRow {
  user: { id: number; name: string; username: string; role: string };
  city: { id: number; name: string } | null;
  float: Float;
}

export interface LedgerEntry {
  type: "CREDIT" | "RETURN" | "EXPENSE";
  id: number;
  amount: number;
  at: string;
  label: string;
  note: string | null;
  by: string | null;
}

export const getMyExpenseSummary = () =>
  apiClient.get<{ data: MyExpenseSummary }>("/expenses/me").then((r) => r.data.data);

export const listMyExpenses = (params: { status?: string; page?: number; limit?: number }) =>
  apiClient.get<{ data: ExpenseList }>("/expenses/me/list", { params }).then((r) => r.data.data);

export const getMyLedger = () =>
  apiClient.get<{ data: { float: Float; entries: LedgerEntry[] } }>("/expenses/me/ledger").then((r) => r.data.data);

export const getBookingOptions = (params: { cityId: number; date?: string; search?: string }) =>
  apiClient.get<{ data: BookingOption[] }>("/expenses/booking-options", { params }).then((r) => r.data.data);

export function createExpense(payload: {
  cityId: number;
  expenseDate: string;
  category: string;
  bookingId?: number | null;
  amount: number;
  note?: string;
  receipt?: File | null;
}): Promise<Expense> {
  const fd = new FormData();
  fd.append("cityId", String(payload.cityId));
  fd.append("expenseDate", payload.expenseDate);
  fd.append("category", payload.category);
  if (payload.bookingId) fd.append("bookingId", String(payload.bookingId));
  fd.append("amount", String(payload.amount));
  if (payload.note) fd.append("note", payload.note);
  if (payload.receipt) fd.append("receipt", payload.receipt);
  return apiClient
    .post<{ data: Expense }>("/expenses", fd, { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data.data);
}

export const cancelMyExpense = (id: number) => cancelExpenseAtVersion(id);

export const cancelExpenseAtVersion = (id: number, version?: number) =>
  apiClient.patch<{ data: Expense }>(`/expenses/me/${id}/cancel`, {version}).then((r) => r.data.data);

export const listExpenses = (params: {
  status?: string;
  cityId?: number;
  userId?: number;
  category?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
}) => apiClient.get<{ data: ExpenseList }>("/expenses", { params }).then((r) => r.data.data);

export const approveExpense = (id: number, note?: string, version?:number) =>
  apiClient.patch<{ data: Expense }>(`/expenses/${id}/approve`, { note, version }).then((r) => r.data.data);

/** Admin: move a claim to the right category; Zoho Books follows on the next sync. */
export const changeExpenseCategory = (id: number, category: string) =>
  apiClient.patch<{ data: Expense }>(`/expenses/${id}/category`, { category }).then((r) => r.data.data);

export const rejectExpense = (id: number, reason: string, version?:number) =>
  apiClient.patch<{ data: Expense }>(`/expenses/${id}/reject`, { reason, version }).then((r) => r.data.data);

export const listFloats = (params: { all?: boolean; search?: string }) =>
  apiClient
    .get<{ data: FloatRow[] }>("/expenses/floats", { params: { ...params, all: params.all ? "true" : undefined } })
    .then((r) => r.data.data);

export const getLedger = (userId: number) =>
  apiClient
    .get<{ data: { float: Float; entries: LedgerEntry[] } }>(`/expenses/floats/${userId}/ledger`)
    .then((r) => r.data.data);

export const addCredit = (payload: { userId: number; kind: "CREDIT" | "RETURN"; method: "CASH" | "ONLINE"; amount: number; note?: string }) =>
  apiClient.post<{ data: { id: number; float: Float } }>("/expenses/credits", payload).then((r) => r.data.data);

/** The server's own message for a refused request, which says what to fix. */
export function expenseErrorMessage(err: unknown, fallback: string): string {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;
}

/** Approved and pending spend; `count` is the claims behind both. */
export interface Spend {
  approved: number;
  pending: number;
  count: number;
}

/** Where the money went, for Expenses → Summary. Each list is largest first. */
export interface ExpenseBreakdown {
  total: Spend;
  byCity: (Spend & { cityId: number; city: string })[];
  byCategory: (Spend & { category: string; label: string })[];
  byCityCategory: (Spend & { cityId: number; category: string })[];
  byPerson: (Spend & { userId: number; name: string; cities: string[] })[];
}

export const getExpenseBreakdown = (params: { cityId?: number; from?: string; to?: string }) =>
  apiClient.get<{ data: ExpenseBreakdown }>("/expenses/breakdown", { params }).then((r) => r.data.data);

// ── Company expenses (admin and super admin) ──────────────────────────────

export interface CompanyExpense {
  id: number;
  expenseDate: string;
  category: string;
  categoryLabel: string;
  vendorName: string;
  vendorGstin: string | null;
  billNumber: string | null;
  amount: number;
  gstRate: number;
  gstAmount: number;
  hsnSac: string | null;
  /** UNPAID: bought on credit, the vendor is still owed. */
  paymentStatus: "PAID" | "UNPAID";
  /** Entered as unpaid at some point: a bill in Zoho, with a payment once paid. */
  onCredit: boolean;
  paidVia: "BANK" | "CASH" | null;
  paidOn: string | null;
  paymentRef: string | null;
  note: string | null;
  receiptUrl: string | null;
  status: "ACTIVE" | "DELETED";
  deleteReason: string | null;
  createdAt: string;
  updatedAt: string;
  city: { id: number; name: string };
  createdBy: { id: number; name: string };
  updatedBy: { id: number; name: string } | null;
  /** Where it stands in Zoho Books. PENDING: not sent yet (or edited since). */
  zoho: { status: "PENDING" | "SYNCED" | "FAILED" | "REVERSED"; error: string | null };
}

export interface CompanyExpenseMeta {
  /** stateCode: the branch's GST state (BR, JH, UP). */
  cities: { id: number; name: string; stateCode: string | null }[];
  defaultCityId: number | null;
  categories: { key: string; label: string; goods: boolean }[];
  gstRates: number[];
}

export interface CompanyExpenseList {
  items: CompanyExpense[];
  total: number;
  page: number;
  limit: number;
  totalAmount: number;
  byCategory: { category: string; label: string; amount: number; count: number }[];
  /** Still owed to vendors in these cities, whatever the dates shown. */
  unpaid: { amount: number; count: number };
}

export interface CompanyExpensePayload {
  expenseDate: string;
  cityId: number;
  category: string;
  vendorName: string;
  vendorGstin?: string;
  billNumber?: string;
  amount: number;
  gstRate: number;
  hsnSac?: string;
  paymentStatus: "PAID" | "UNPAID";
  paidVia?: "BANK" | "CASH";
  paidOn?: string;
  paymentRef?: string;
  note?: string;
  bill?: File | null;
  removeBill?: boolean;
}

export const getCompanyExpenseMeta = () =>
  apiClient.get<{ data: CompanyExpenseMeta }>("/expenses/company/meta").then((r) => r.data.data);

export const listCompanyExpenses = (params: {
  cityId?: number;
  category?: string;
  from?: string;
  to?: string;
  search?: string;
  deleted?: boolean;
  unpaid?: boolean;
  page?: number;
  limit?: number;
}) =>
  apiClient
    .get<{ data: CompanyExpenseList }>("/expenses/company", {
      params: { ...params, deleted: params.deleted ? "true" : undefined, unpaid: params.unpaid ? "true" : undefined },
    })
    .then((r) => r.data.data);

function companyForm(p: CompanyExpensePayload) {
  const fd = new FormData();
  fd.append("expenseDate", p.expenseDate);
  fd.append("cityId", String(p.cityId));
  fd.append("category", p.category);
  fd.append("vendorName", p.vendorName);
  if (p.vendorGstin) fd.append("vendorGstin", p.vendorGstin);
  if (p.billNumber) fd.append("billNumber", p.billNumber);
  fd.append("amount", String(p.amount));
  fd.append("gstRate", String(p.gstRate));
  if (p.hsnSac) fd.append("hsnSac", p.hsnSac);
  fd.append("paymentStatus", p.paymentStatus);
  if (p.paidVia) fd.append("paidVia", p.paidVia);
  if (p.paidOn) fd.append("paidOn", p.paidOn);
  if (p.paymentRef) fd.append("paymentRef", p.paymentRef);
  if (p.note) fd.append("note", p.note);
  if (p.bill) fd.append("bill", p.bill);
  if (p.removeBill) fd.append("removeBill", "true");
  return fd;
}

export const createCompanyExpense = (p: CompanyExpensePayload) =>
  apiClient
    .post<{ data: CompanyExpense }>("/expenses/company", companyForm(p), { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data.data);

export const updateCompanyExpense = (id: number, p: CompanyExpensePayload) =>
  apiClient
    .patch<{ data: CompanyExpense }>(`/expenses/company/${id}`, companyForm(p), { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data.data);

export const deleteCompanyExpense = (id: number, reason: string) =>
  apiClient.post<{ data: CompanyExpense }>(`/expenses/company/${id}/delete`, { reason }).then((r) => r.data.data);

export const markCompanyExpensePaid = (id: number, payload: { paidVia: "BANK" | "CASH"; paidOn: string; paymentRef?: string }) =>
  apiClient.post<{ data: CompanyExpense }>(`/expenses/company/${id}/mark-paid`, payload).then((r) => r.data.data);
