import apiClient from "@/services/api/client";

export type LeaveType = "CASUAL" | "SICK" | "PAID" | "UNPAID" | "COMP_OFF";
export type LeaveQuotaScope = "DASHBOARD_ROLE" | "ALL_HEROES";
/** A dashboard role's name: the four built in, or any made under Access control. */
export type DashboardRoleKey = string;

export interface LeaveQuota {
  id: number;
  scope: LeaveQuotaScope;
  roleKey: DashboardRoleKey | null;
  type: LeaveType;
  daysPerYear: number;
  isActive: boolean;
}

export interface LeaveBalance {
  id: number;
  subjectType: "EMPLOYEE" | "HERO";
  subjectId: number;
  year: number;
  type: LeaveType;
  allotted: number;
  used: number;
}

export const listQuotas = () =>
  apiClient.get<{ data: LeaveQuota[] }>("/leave-balance/quotas").then((r) => r.data.data);

export const upsertQuota = (payload: { scope: LeaveQuotaScope; roleKey?: string | null; type: LeaveType; daysPerYear: number }) =>
  apiClient.put<{ data: LeaveQuota }>("/leave-balance/quotas", payload).then((r) => r.data.data);

export const deleteQuota = (id: number) =>
  apiClient.delete(`/leave-balance/quotas/${id}`).then(() => undefined);

export const listBalances = (subjectType: "EMPLOYEE" | "HERO", subjectId: number, year?: number) =>
  apiClient
    .get<{ data: LeaveBalance[] }>(`/leave-balance/balances/${subjectType}/${subjectId}`, { params: { year } })
    .then((r) => r.data.data);
