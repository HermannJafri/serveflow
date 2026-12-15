import apiClient from "@/services/api/client";

export type ReferralStatus = "PENDING" | "REWARDED";

export interface ReferralParty {
  id: number;
  name: string | null;
  phone: string;
}

export interface ReferralRow {
  id: number;
  referralCode: string;
  status: ReferralStatus;
  referrer: ReferralParty;
  referredCustomer: ReferralParty;
  referrerAmount: number;
  referredAmount: number;
  qualifyingBooking: { id: number; bookingNo: string; completedAt: string | null } | null;
  rewardedAt: string | null;
  createdAt: string;
}

export interface ReferralListResponse {
  data: ReferralRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface ReferralOverview {
  summary: {
    totalReferrals: number;
    pendingReferrals: number;
    rewardedReferrals: number;
    rupeesPaidOut: number;
  };
  topReferrers: Array<{
    customer: { id: number; name: string | null; phone: string; referralCode: string | null } | null;
    totalReferrals: number;
    rewardedReferrals: number;
    rupeesEarned: number;
  }>;
  config: {
    enabled: boolean;
    referralEnabled: boolean;
    referrerAmount: number;
    referredAmount: number;
  };
}

export interface ReferralListParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: ReferralStatus;
}

export function getReferrals(params: ReferralListParams): Promise<ReferralListResponse> {
  return apiClient
    .get<ReferralListResponse>("/referrals", { params })
    .then((r) => r.data);
}

export function getReferralOverview(): Promise<ReferralOverview> {
  return apiClient
    .get<{ data: ReferralOverview }>("/referrals/overview")
    .then((r) => r.data.data);
}
