import apiClient from "@/services/api/client";

export interface WalletHolder {
  customerId: number;
  name: string | null;
  phone: string;
  balance: number;
  lastActivityAt: string | null;
}

export interface WalletHoldersResponse {
  data: WalletHolder[];
  page: number;
  limit: number;
  /** How many customers are holding money, and how much in total. */
  holdersWithBalance: number;
  totalOutstanding: number;
}

export type WalletTransactionType =
  | "REFERRAL_BONUS"
  | "ADJUSTMENT"
  | "BOOKING_REWARD"
  | "SIGNUP_BONUS"
  | "REDEMPTION"
  | "REDEMPTION_REVERSAL"
  | "MIGRATED_COINS"
  | "LEGACY_SUBSCRIPTION"
  | "TOPUP"
  | "ADVANCE_EXCESS";

export interface WalletTransaction {
  id: number;
  type: WalletTransactionType;
  amount: number;
  description: string | null;
  referenceId: number | null;
  createdAt: string;
}

export interface CustomerWalletLedger {
  customer: { id: number; name: string | null; phone: string };
  balance: number;
  transactions: WalletTransaction[];
}

export async function getWalletHolders(params: {
  page?: number;
  limit?: number;
  search?: string;
  withBalanceOnly?: boolean;
}): Promise<WalletHoldersResponse> {
  const res = await apiClient.get<{ data: WalletHoldersResponse }>("/customers/wallet", {
    params,
  });
  return res.data.data;
}

export async function getCustomerWallet(customerId: number): Promise<CustomerWalletLedger> {
  const res = await apiClient.get<{ data: CustomerWalletLedger }>(
    `/customers/${customerId}/wallet`,
  );
  return res.data.data;
}

/**
 * Adds money or takes it back. One signed amount, because both write the same
 * ledger row and two calls would be two places to get the sign wrong.
 */
export async function adjustCustomerWallet(
  customerId: number,
  body: { amount: number; reason: string },
): Promise<{ balance: number }> {
  const res = await apiClient.post<{ data: { balance: number } }>(
    `/customers/${customerId}/wallet/adjust`,
    body,
  );
  return res.data.data;
}

/**
 * Shared so the Wallet tab and the customer drawer never drift into calling the
 * same row two different things.
 */
export const WALLET_TX_LABELS: Record<WalletTransactionType, { label: string; colour?: string }> = {
  REFERRAL_BONUS: { label: "Referral", colour: "purple" },
  BOOKING_REWARD: { label: "Booking reward", colour: "green" },
  SIGNUP_BONUS: { label: "Sign-up bonus", colour: "green" },
  ADJUSTMENT: { label: "Adjustment", colour: "blue" },
  REDEMPTION: { label: "Spent", colour: "red" },
  REDEMPTION_REVERSAL: { label: "Returned", colour: "gold" },
  MIGRATED_COINS: { label: "Converted from coins", colour: "default" },
  LEGACY_SUBSCRIPTION: { label: "Old subscription balance", colour: "geekblue" },
  // The customer's own money, not something Jiffit gave them — worth telling
  // apart from a bonus when a balance is being explained back to them.
  TOPUP: { label: "Recharge", colour: "cyan" },
  // What was left of an advance after it paid for a booking.
  ADVANCE_EXCESS: { label: "Advance balance", colour: "cyan" },
};

// ── Recharges and spending ───────────────────────────────────────────────────
//
// Two questions the per-customer statement cannot answer: who has put their own
// money in, and what wallet money has been spent on. Both read the same ledger
// the balances are summed from, so neither can disagree with a statement.

export type WalletTopUpStatus = "PENDING" | "PAID" | "FAILED" | "CANCELLED";

export interface WalletTopUpRow {
  id: number;
  customerId: number;
  customerName: string | null;
  customerPhone: string;
  amount: number;
  status: WalletTopUpStatus;
  paymentMethod: string | null;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
  /** Whether the ledger row was actually written. */
  credited: boolean;
}

export interface WalletTopUpsResponse {
  data: WalletTopUpRow[];
  page: number;
  limit: number;
  total: number;
  paidCount: number;
  paidAmount: number;
}

export interface WalletUsageRow {
  id: number;
  customerId: number;
  customerName: string | null;
  customerPhone: string;
  type: "REDEMPTION" | "REDEMPTION_REVERSAL";
  /** Negative when spent, positive when handed back. */
  amount: number;
  description: string | null;
  bookingId: number | null;
  bookingNo: string | null;
  bookingStatus: string | null;
  scheduledDate: string | null;
  bookingTotal: number | null;
  services: string[];
  createdAt: string;
}

export interface WalletUsageResponse {
  data: WalletUsageRow[];
  page: number;
  limit: number;
  total: number;
  /** Spent minus returned, over whatever range is being looked at. */
  netSpent: number;
}

export async function getWalletTopUps(params: {
  page?: number;
  limit?: number;
  search?: string;
  status?: WalletTopUpStatus;
  from?: string;
  to?: string;
}): Promise<WalletTopUpsResponse> {
  const res = await apiClient.get<{ data: WalletTopUpsResponse }>("/customers/wallet/top-ups", {
    params,
  });
  return res.data.data;
}

export async function getWalletUsage(params: {
  page?: number;
  limit?: number;
  search?: string;
  customerId?: number;
  from?: string;
  to?: string;
}): Promise<WalletUsageResponse> {
  const res = await apiClient.get<{ data: WalletUsageResponse }>("/customers/wallet/usage", {
    params,
  });
  return res.data.data;
}

export const WALLET_TOPUP_STATUS_META: Record<
  WalletTopUpStatus,
  { label: string; colour: string }
> = {
  PENDING: { label: "Awaiting payment", colour: "gold" },
  PAID: { label: "Paid", colour: "green" },
  FAILED: { label: "Failed", colour: "red" },
  CANCELLED: { label: "Cancelled", colour: "default" },
};
