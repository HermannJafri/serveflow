import apiClient from "@/services/api/client";

export interface HeroPerformanceCategory {
  key: string;
  label: string;
  score: number;
  valueText: string;
  good: number;
  bad: number;
  description: string;
}

export interface HeroPerformanceIssue {
  type: "LATE_ARRIVAL" | "OVERTIME" | "REJECTED" | "NO_RESPONSE" | "PENALTY";
  label: string;
  bookingId?: number;
  bookingNo?: string;
  minutes?: number;
  amount?: number;
  occurredAt: string;
  description: string;
}

export interface HeroPerformanceRecord {
  range: { fromDate: string; toDate: string };
  hero: {
    id: number;
    name: string | null;
    phone: string;
    profilePhotoUrl: string | null;
    referralCode: string | null;
    city: { id: number; name: string; stateId: number } | null;
    hub: { id: number; name: string } | null;
  };
  overallScore: number;
  grade: string;
  booking: {
    assignedCount: number;
    acceptedCount: number;
    rejectedCount: number;
    noResponseCount: number;
    cancelledAfterAcceptCount: number;
    completedCount: number;
    acceptanceRate: number;
    completionRate: number;
    fastAcceptCount: number;
  };
  timing: {
    lateArrivalCount: number;
    avgArrivalDelayMinutes: number;
    overtimeCount: number;
    avgOvertimeMinutes: number;
    earlyArrivalCount: number;
    earlyCompletionCount: number;
  };
  attendance: {
    elapsedDays: number;
    fullDays: number;
    halfDays: number;
    absentDays: number;
    lopDays: number;
    paidDays: number;
    workedMinutes: number;
    scheduledMinutes: number;
  };
  money: {
    penaltiesTotal: number;
    /** Everything credited, commission included. */
    incentivesTotal: number;
    /** Commission earned (inside incentivesTotal). */
    commissionTotal?: number;
    /** Incentives without the commission. */
    bonusTotal?: number;
    /** Everything credited less the penalties. */
    netTotal?: number;
    penaltyCount: number;
    incentiveCount: number;
  };
  categories: HeroPerformanceCategory[];
  recentIssues: HeroPerformanceIssue[];
}

export interface HeroPerformanceList {
  range: { fromDate: string; toDate: string };
  summary: {
    heroes: number;
    avgScore: number;
    assigned: number;
    accepted: number;
    completed: number;
    lateArrivals: number;
    overtime: number;
    penalties: number;
    incentives: number;
    fullDays: number;
    halfDays: number;
    absentDays: number;
  };
  records: HeroPerformanceRecord[];
}

export interface HeroMoneyEntry {
  id: number;
  kind: "COMMISSION" | "INCENTIVE" | "REFERRAL" | "ADJUSTMENT" | "PENALTY";
  amount: number;
  signedAmount: number;
  reason: string;
  bookingId: number | null;
  bookingNo: string | null;
  createdAt: string;
}

export interface HeroMoneyLedger {
  range: { fromDate: string; toDate: string };
  totals: { commission: number; incentives: number; penalties: number; net: number };
  entries: HeroMoneyEntry[];
}

/** Every credit and penalty on one hero's wallet in a date range, with the reason for each. */
export function getHeroMoneyLedger(heroId: number, fromDate: string, toDate: string) {
  return apiClient
    .get<{ data: HeroMoneyLedger }>(`/hero-performance/admin/${heroId}/ledger`, { params: { fromDate, toDate } })
    .then((r) => r.data.data);
}

export function listHeroPerformance(params: {
  fromDate?: string;
  toDate?: string;
  year?: number;
  month?: number;
  heroId?: number;
  hubId?: number;
  limit?: number;
} = {}) {
  return apiClient
    .get<{ data: HeroPerformanceList }>("/hero-performance/admin", { params })
    .then((r) => r.data.data);
}
