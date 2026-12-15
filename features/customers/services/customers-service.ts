import apiClient from "@/services/api/client";
import type {
  Customer, CustomerFormValues, CustomerListResult,
  CustomerStats, AddressFormValues, CustomerAddress, LegacyCustomerAddress,
  LegacyWalletTransaction, CustomerPackage,
} from "../types";

export function listCustomers(params: Record<string, unknown>): Promise<CustomerListResult> {
  return apiClient
    .get<{ data: CustomerListResult }>("/customers", { params })
    .then((r) => r.data.data);
}

/**
 * Downloads the customers the list's filters match as an Excel file. A blob
 * URL, not a plain link, because the request needs the auth header apiClient
 * attaches. Takes the list's own params, minus paging.
 */
export async function downloadCustomersExcel(params: Record<string, unknown>): Promise<void> {
  const response = await apiClient.get<Blob>("/customers/export.xlsx", {
    params,
    responseType: "blob",
    // A city of several thousand customers takes a while to build.
    timeout: 180_000,
  });
  const disposition = String(response.headers["content-disposition"] ?? "");
  const filename = /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? "customers.xlsx";

  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function getCustomer(id: number): Promise<Customer> {
  return apiClient
    .get<{ data: Customer }>(`/customers/${id}`)
    .then((r) => r.data.data);
}

export function getLegacyAddresses(customerId: number): Promise<LegacyCustomerAddress[]> {
  return apiClient
    .get<{ data: LegacyCustomerAddress[] }>(`/customers/${customerId}/legacy-addresses`)
    .then((r) => r.data.data);
}

export function getLegacyWalletTransactions(customerId: number): Promise<LegacyWalletTransaction[]> {
  return apiClient
    .get<{ data: LegacyWalletTransaction[] }>(`/customers/${customerId}/legacy-wallet-transactions`)
    .then((r) => r.data.data);
}

export function getCustomerPackages(customerId: number): Promise<CustomerPackage[]> {
  return apiClient
    .get<{ data: CustomerPackage[] }>(`/customers/${customerId}/packages`)
    .then((r) => r.data.data);
}

export function createCustomer(payload: CustomerFormValues): Promise<Customer> {
  return apiClient
    .post<{ data: Customer }>("/customers", payload)
    .then((r) => r.data.data);
}

export function updateCustomer(id: number, payload: Partial<CustomerFormValues>): Promise<Customer> {
  return apiClient
    .put<{ data: Customer }>(`/customers/${id}`, payload)
    .then((r) => r.data.data);
}

export function toggleCustomer(id: number, version?:number): Promise<Customer> {
  return apiClient
    .patch<{ data: Customer }>(`/customers/${id}/toggle`, version ? {version}:undefined)
    .then((r) => r.data.data);
}

// Delete is two-stage server-side: the first call removes the customer, a
// second on an already-removed one erases them for good. The reply says which
// happened, so the caller can tell the operator rather than guess.
export function deleteCustomer(id: number): Promise<string> {
  return apiClient
    .delete<{ message?: string }>(`/customers/${id}`)
    .then((r) => r.data?.message ?? "Customer deleted");
}

/** `range` (YYYY-MM-DD, both days included) sets the days `registered` covers. */
export function getCustomerStats(range?: { from?: string; to?: string; hubId?: string }): Promise<CustomerStats> {
  return apiClient
    .get<{ data: CustomerStats }>("/customers/stats", { params: range })
    .then((r) => r.data.data);
}

export interface ReferralStatsRow {
  referredCustomer: { id: number; name: string | null; phone: string; joinedAt: string };
  bonusPaid: boolean;
  referrer: { id: number; name: string | null; phone: string; referralCode: string | null } | null;
}

export interface ReferralStats {
  totalReferredSignups: number;
  totalConverted: number;
  byReferrer: Array<{
    referrer: ReferralStatsRow["referrer"];
    totalReferred: number;
    totalConverted: number;
  }>;
  recent: ReferralStatsRow[];
}

export function getReferralStats(): Promise<ReferralStats> {
  return apiClient
    .get<{ data: ReferralStats }>("/customers/referral-stats")
    .then((r) => r.data.data);
}

export function addCustomerAddress(customerId: number, payload: AddressFormValues): Promise<CustomerAddress> {
  return apiClient
    .post<{ data: CustomerAddress }>(`/customers/${customerId}/addresses`, payload)
    .then((r) => r.data.data);
}

export function updateCustomerAddress(
  customerId: number,
  addressId: number,
  payload: Partial<AddressFormValues>,
): Promise<CustomerAddress> {
  return apiClient
    .put<{ data: CustomerAddress }>(`/customers/${customerId}/addresses/${addressId}`, payload)
    .then((r) => r.data.data);
}

export function removeCustomerAddress(customerId: number, addressId: number): Promise<void> {
  return apiClient.delete(`/customers/${customerId}/addresses/${addressId}`).then(() => undefined);
}

/** Super admin only: moves a package's expiry date, with the reason recorded. */
export function changeCustomerPackageValidity(customerId: number, packageId: number, endDate: string, reason: string) {
  return apiClient
    .patch(`/customers/${customerId}/packages/${packageId}/validity`, { endDate, reason })
    .then((r) => r.data);
}

/** Super admin only: takes a package away; the customer no longer sees it. */
export function cancelCustomerPackage(customerId: number, packageId: number) {
  return apiClient
    .post(`/customers/${customerId}/packages/${packageId}/cancel`)
    .then((r) => r.data);
}
