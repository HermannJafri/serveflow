import apiClient from "@/services/api/client";

/** One booking behind a day's total. */
export interface DayBooking {
  id: number;
  bookingNo: string;
  customer: string | null;
  hero: string | null;
  city: string | null;
  state: string | null;
  amount: number;
  /** ADVANCE: paid before the job from the customer's advance, put on this booking. */
  method: "CASH" | "ONLINE" | "ADVANCE";
  at: string | null;
}

export interface DailyRow {
  date: string;
  cash: number;
  online: number;
  /** Advance money put towards the day's jobs; cash + online + advance is their full bills. */
  advance?: number;
  cashCount: number;
  onlineCount: number;
  advanceCount?: number;
  /** What the day's numbers are made of. */
  bookings: DayBooking[];
}

export interface DailySummary {
  days: DailyRow[];
  totals: { cash: number; online: number; advance?: number; total: number };
}

export interface CashPendingHero {
  heroId: number;
  name: string | null;
  phone: string | null;
  profilePhotoUrl: string | null;
  totalOwed: number;
  bookingsCount: number;
  /** Where the money was taken. */
  state: { id: number; name: string } | null;
  cities: string[];
  /** When the oldest of it was taken: how long it has been with the hero. */
  oldestAt: string | null;
}

export interface CashPendingState {
  id: number;
  name: string;
  total: number;
  heroesCount: number;
  bookingsCount: number;
}

export interface CashPending {
  heroes: CashPendingHero[];
  /** Every state with cash out, whatever state was asked for. Absent from older servers. */
  states?: CashPendingState[];
  totalPending: number;
  bookingsCount?: number;
}

export interface HeroCashBooking {
  id: number;
  bookingNo: string;
  customerName: string;
  payableTotal: string;
  /** What the hero holds for it: the bill less anything paid before (an advance). */
  owed: number;
  completedAt: string | null;
  city?: { name: string } | null;
  serviceCategory: { name: string } | null;
}

export function listCashStates(): Promise<{ id: number; name: string }[]> {
  return apiClient
    .get<{ data: { id: number; name: string }[] }>("/cash-collection/states")
    .then((r) => r.data.data);
}

export function getDailySummary(params?: { from?: string; to?: string; stateId?: number }): Promise<DailySummary> {
  return apiClient
    .get<{ data: DailySummary }>("/cash-collection/summary", { params })
    .then((r) => r.data.data);
}

export function getCashPending(stateId?: number, range?: { from: string; to: string; hubId?: number }): Promise<CashPending> {
  return apiClient
    .get<{ data: CashPending }>("/cash-collection/pending", { params: range ? { ...range, stateId } : stateId ? { stateId } : undefined })
    .then((r) => r.data.data);
}

export function getHeroCashBookings(heroId: number, stateId?: number): Promise<HeroCashBooking[]> {
  return apiClient
    .get<{ data: HeroCashBooking[] }>(`/cash-collection/pending/${heroId}`, { params: stateId ? { stateId } : undefined })
    .then((r) => r.data.data);
}

export function settleHeroCash(heroId: number, bookingIds?: number[]): Promise<{ settledCount: number }> {
  return apiClient
    .post<{ data: { settledCount: number } }>("/cash-collection/settle", { heroId, bookingIds })
    .then((r) => r.data.data);
}
