import apiClient from "@/services/api/client";

export interface PenaltyRule {
  id: number;
  ruleKey: string;
  label: string;
  description: string | null;
  enabled: boolean;
  graceMinutes: number | null;
  windowDays: number | null;
  minAssignments: number | null;
  maxRate: number | null; // fraction 0–1
  amount: number;
  updatedAt: string;
}

export type PenaltyRuleUpdate = Partial<{
  enabled: boolean;
  graceMinutes: number;
  windowDays: number;
  minAssignments: number;
  maxRate: number;
  amount: number;
}>;

export const listPenaltyRules = () =>
  apiClient.get<{ data: PenaltyRule[] }>("/penalty-rules").then((r) => r.data.data);

export const updatePenaltyRule = (id: number, payload: PenaltyRuleUpdate) =>
  apiClient.patch<{ data: PenaltyRule }>(`/penalty-rules/${id}`, payload).then((r) => r.data.data);

/** The switch over every automatic penalty rule. */
export const getPenaltiesMaster = () =>
  apiClient.get<{ data: { enabled: boolean } }>("/penalty-rules/master").then((r) => r.data.data);

export const setPenaltiesMaster = (enabled: boolean) =>
  apiClient.put<{ data: { enabled: boolean } }>("/penalty-rules/master", { enabled }).then((r) => r.data.data);

/** A penalty rule for office staff, written by the super admin. */
export interface StaffPenaltyRule {
  id: number;
  label: string;
  description: string | null;
  amount: number;
  enabled: boolean;
  updatedAt: string;
}

export type StaffPenaltyRuleInput = {
  label: string;
  description?: string | null;
  amount: number;
};

export const listStaffPenaltyRules = () =>
  apiClient.get<{ data: StaffPenaltyRule[] }>("/penalty-rules/staff").then((r) => r.data.data);

export const createStaffPenaltyRule = (payload: StaffPenaltyRuleInput) =>
  apiClient.post<{ data: StaffPenaltyRule }>("/penalty-rules/staff", payload).then((r) => r.data.data);

export const updateStaffPenaltyRule = (id: number, payload: Partial<StaffPenaltyRuleInput & { enabled: boolean }>) =>
  apiClient.patch<{ data: StaffPenaltyRule }>(`/penalty-rules/staff/${id}`, payload).then((r) => r.data.data);

export const deleteStaffPenaltyRule = (id: number) =>
  apiClient.delete(`/penalty-rules/staff/${id}`).then(() => undefined);
