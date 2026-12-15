import apiClient from "@/services/api/client";
import type { InvoiceRegistryDetail, InvoiceRegistryFilter, InvoiceRegistryPage } from "../types";

export function listInvoiceRegistry(filter: InvoiceRegistryFilter): Promise<InvoiceRegistryPage> {
  return apiClient
    .get<{ data: InvoiceRegistryPage }>("/invoices/registry", { params: filter })
    .then((r) => r.data.data);
}

export function getInvoiceRegistryStatuses(): Promise<string[]> {
  return apiClient
    .get<{ data: string[] }>("/invoices/registry/statuses")
    .then((r) => r.data.data);
}

export function getInvoiceRegistryDetail(id: number): Promise<InvoiceRegistryDetail> {
  return apiClient
    .get<{ data: InvoiceRegistryDetail }>(`/invoices/registry/${id}`)
    .then((r) => r.data.data);
}

/**
 * Downloads the invoice list as an Excel workbook. A blob URL, not a plain
 * link, because the request needs the auth header apiClient attaches.
 */
export async function downloadInvoiceRegistryExcel(
  filter: Omit<InvoiceRegistryFilter, "page" | "limit">,
): Promise<void> {
  const response = await apiClient.get<Blob>("/invoices/registry/export.xlsx", {
    params: filter,
    responseType: "blob",
  });
  const disposition = String(response.headers["content-disposition"] ?? "");
  const filename = /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? "invoices.xlsx";

  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * Opens the printable tax invoice in a new tab — a view, not a download, so
 * it goes through a blob URL rather than the raw API URL (which the browser
 * could never attach an auth header to on its own).
 */
export async function viewLegacyInvoicePdf(id: number): Promise<void> {
  const response = await apiClient.get<Blob>(`/invoices/registry/${id}/pdf`, {
    responseType: "blob",
  });
  const blob = new Blob([response.data], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  // The new tab has already read the blob by the time it loads; freeing it
  // immediately would race that read on a slow machine, so it is left for
  // the browser to reclaim when the tab closes rather than revoked here.
}
