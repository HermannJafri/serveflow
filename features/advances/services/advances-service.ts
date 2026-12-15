import apiClient from "@/services/api/client";

export type AdvanceStatus = "PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED";

export interface AdvanceAllocation {
  id: number;
  /** BOOKING: paid part of a booking. WALLET: what was left, moved to the wallet. */
  kind: "BOOKING" | "WALLET";
  amount: number;
  /** REVERSED: the booking was cancelled and the money went back to the advance. */
  status: "ACTIVE" | "REVERSED";
  booking: { id: number; bookingNo: string; status: string } | null;
  paymentId: number | null;
  walletTransactionId: number | null;
  /** Who used it: an office user's name, "Customer (app)" or "System". */
  by: string;
  createdAt: string;
  reversedAt: string | null;
  reversedReason: string | null;
}

export interface Advance {
  id: number;
  customer: { id: number; name: string | null; phone: string };
  amount: number;
  status: AdvanceStatus;
  note: string | null;
  paymentMethod: string | null;
  providerPaymentId: string | null;
  paymentId: number | null;
  paidAt: string | null;
  failureReason: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelledBy: { id: number; name: string } | null;
  createdBy: { id: number; name: string } | null;
  createdAt: string;
  usedOnBookings: number;
  movedToWallet: number;
  /** Still unused. Always 0 unless the advance is paid. */
  remaining: number;
  allocations: AdvanceAllocation[];
  /** Only on a single advance (detail, create, renew, refresh). */
  paymentUrl?: string | null;
  linkExpiresAt?: string | null;
  linkStatus?: string | null;
  providerReference?: string | null;
}

export interface AdvanceTotals {
  paidCount: number;
  received: number;
  usedOnBookings: number;
  movedToWallet: number;
  unused: number;
}

export interface AdvanceListResponse {
  advances: Advance[];
  total: number;
  page: number;
  limit: number;
  totals: AdvanceTotals;
}

export interface AdvanceListFilter {
  status?: AdvanceStatus;
  unusedOnly?: boolean;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export const ADVANCE_STATUS_META: Record<AdvanceStatus, { label: string; colour: string }> = {
  PENDING: { label: "Link sent · not paid", colour: "gold" },
  PAID: { label: "Paid", colour: "green" },
  FAILED: { label: "Failed", colour: "red" },
  EXPIRED: { label: "Link expired", colour: "default" },
  CANCELLED: { label: "Cancelled", colour: "default" },
};

export async function listAdvances(filter: AdvanceListFilter): Promise<AdvanceListResponse> {
  const res = await apiClient.get<{ data: AdvanceListResponse }>("/advances", {
    params: { ...filter, unusedOnly: filter.unusedOnly ? "true" : undefined },
  });
  return res.data.data;
}

export async function getAdvance(id: number): Promise<Advance> {
  const res = await apiClient.get<{ data: Advance }>(`/advances/${id}`);
  return res.data.data;
}

export interface UsableAdvances {
  /** Paid advances with money left, oldest first — the order they are used in. */
  advances: Advance[];
  /** Whether what a booking leaves of an advance moves to the wallet (else it stays on the advance). */
  walletEnabled: boolean;
}

export async function getUsableAdvances(customerId: number): Promise<UsableAdvances> {
  const res = await apiClient.get<{ data: UsableAdvances }>(`/advances/customer/${customerId}/usable`);
  return res.data.data;
}

export async function createAdvance(body: {
  customerId?: number;
  phone?: string;
  name?: string;
  amount: number;
  note?: string;
}): Promise<Advance> {
  const res = await apiClient.post<{ data: Advance }>("/advances", body);
  return res.data.data;
}

export async function renewAdvanceLink(id: number): Promise<Advance> {
  const res = await apiClient.post<{ data: Advance }>(`/advances/${id}/renew`);
  return res.data.data;
}

/** Asks Zoho how the link stands now, and records it. */
export async function refreshAdvance(id: number): Promise<Advance> {
  const res = await apiClient.post<{ data: Advance }>(`/advances/${id}/refresh`);
  return res.data.data;
}

export async function cancelAdvance(id: number, reason: string): Promise<Advance> {
  const res = await apiClient.post<{ data: Advance }>(`/advances/${id}/cancel`, { reason });
  return res.data.data;
}

/** The server's own sentence, not the error code it carries beside it. */
export function advanceErrorMessage(err: unknown, fallback: string): string {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;
}
