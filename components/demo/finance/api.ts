import apiClient from "@/services/api/client";
import type { paymentRows } from "@/services/demo/finance";
export const listReceipts = (params: Record<string, string>) =>
  apiClient
    .get<{ data: ReturnType<typeof paymentRows> }>("/demo/payments", { params })
    .then((r) => r.data.data);
export const settle = (id: number) => apiClient.post("/demo/payments/" + id + "/settle");
export const handover = (id: number, action: "collect" | "verify") =>
  apiClient.post("/demo/cash/" + id + "/" + action);
export const changeClaim = (id: number, action: "edit" | "paid", data: object) =>
  apiClient.patch("/demo/expenses/" + id + "/" + action, data);
import type { advanceRegister } from "@/services/demo/advances";
export const listAdvances = (params: Record<string, string>) =>
  apiClient
    .get<{ data: ReturnType<typeof advanceRegister> }>("/demo/staff-advances", { params })
    .then((r) => r.data.data);
export const requestAdvance = (data: object, key: string) =>
  apiClient.post("/demo/staff-advances", data, { headers: { "Idempotency-Key": key } });
export const decideAdvance = (id: number, status: string, note: string) =>
  apiClient.patch("/demo/staff-advances/" + id, { status, note });
