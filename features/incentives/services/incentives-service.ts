import apiClient from "@/services/api/client";

export interface IncentiveTier {
  id?: number;
  targetRevenue: number;
  bonusAmount: number;
  label?: string;
  sortOrder?: number;
}

export interface IncentivePlan {
  id: number;
  planType: "GENERAL" | "OVERTIME";
  scope: "STATE" | "HUB";
  stateId: number | null;
  hubId: number | null;
  name: string;
  overtimeRatePerHour: number;
  isActive: boolean;
  createdAt: string;
  tiers: IncentiveTier[];
  state: { id: number; name: string; code: string } | null;
  hub: { id: number; name: string; city: { id: number; name: string; state: { id: number; name: string; code: string } } } | null;
  overriddenBy: string[]; // hub names that override this state plan
}

export interface IncentivePlanListResponse {
  plans: IncentivePlan[];
  states: { id: number; name: string; code: string }[];
  hubs: {
    id: number;
    name: string;
    hasGeneralStatePlan: boolean;
    hasOvertimeStatePlan: boolean;
    city: { id: number; name: string; state: { id: number; name: string; code: string } };
  }[];
}

export interface IncentivePlanInput {
  planType: "GENERAL" | "OVERTIME";
  scope: "STATE" | "HUB";
  stateId?: number;
  hubId?: number;
  name: string;
  overtimeRatePerHour: number;
  tiers: Omit<IncentiveTier, "id" | "sortOrder">[];
}

export function listIncentivePlans(): Promise<IncentivePlanListResponse> {
  return apiClient
    .get<{ data: IncentivePlanListResponse }>("/incentives")
    .then((r) => r.data.data);
}

export function createIncentivePlan(payload: IncentivePlanInput): Promise<IncentivePlanListResponse> {
  return apiClient
    .post<{ data: IncentivePlanListResponse }>("/incentives", payload)
    .then((r) => r.data.data);
}

export function updateIncentivePlan(id: number, payload: IncentivePlanInput): Promise<IncentivePlanListResponse> {
  return apiClient
    .put<{ data: IncentivePlanListResponse }>(`/incentives/${id}`, payload)
    .then((r) => r.data.data);
}

export function deleteIncentivePlan(id: number): Promise<IncentivePlanListResponse> {
  return apiClient
    .delete<{ data: IncentivePlanListResponse }>(`/incentives/${id}`)
    .then((r) => r.data.data);
}
