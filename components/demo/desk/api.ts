import apiClient from "@/services/api/client";
import type { Plan, packageRows } from "@/services/demo/packages";
export type Person = { id: number; name: string; phone: string };
export type Service = { id: number; name: string; pricePaise: number };
export type Register = {
  rows: ReturnType<typeof packageRows>;
  plans: Plan[];
  customers: Person[];
  services: Service[];
};
export async function read<T>(url: string, params?: object): Promise<T> {
  return (await apiClient.get("/" + url, { params })).data.data;
}
export async function renameHub(id: number, name: string) {
  return apiClient.put("/geography/hubs/" + id, { name });
}
export async function submit(url: string, data: object, key?: string) {
  return (await apiClient.post("/" + url, data, { headers: key ? { "Idempotency-Key": key } : {} })).data
    .data as unknown;
}
