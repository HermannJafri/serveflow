import apiClient from "@/services/api/client";
import type { GeographyOption, Hero, HeroDocument, HeroListResult, HeroSkill, ServiceOption, LegacyWalletTransaction } from "../types";

export interface HeroStats {
  onDuty?:number;
  working?:number;
  total: number;
  ACTIVE: number;
  INACTIVE: number;
  PENDING: number;
  SUSPENDED: number;
  REJECTED: number;
  DELETED: number;
}

export function getHeroStats(params: { cityId?: number; hubId?:string } = {}): Promise<HeroStats> {
  return apiClient.get<{ data: HeroStats }>("/heroes/stats", { params }).then((r) => r.data.data);
}

export function listHeroes(params: Record<string, unknown> & { isActive?: string }): Promise<HeroListResult> {
  return apiClient.get<{ data: HeroListResult }>("/heroes", { params }).then((response) => response.data.data);
}

export interface HeroConnectivityLog {
  id: number;
  heroId: number;
  status: "ONLINE" | "OFFLINE";
  occurredAt: string;
  hero?: { id: number; name: string | null; phone: string };
}

export function listConnectivityLog(params: { heroId?: number; limit?: number } = {}): Promise<HeroConnectivityLog[]> {
  return apiClient.get<{ data: HeroConnectivityLog[] }>("/attendance/connectivity", { params }).then((response) => response.data.data);
}

export function createHero(payload: Record<string, unknown>): Promise<Hero> {
  return apiClient.post<{ data: Hero }>("/heroes", payload).then((response) => response.data.data);
}

export function updateHero(id: number, payload: Record<string, unknown>): Promise<Hero> {
  return apiClient.put<{ data: Hero }>(`/heroes/${id}`, payload).then((response) => response.data.data);
}

export function verifyHero(id: number): Promise<Hero> {
  return apiClient.patch<{ data: Hero }>(`/heroes/${id}/verify`).then((response) => response.data.data);
}

export function rejectHero(id: number, reason: string): Promise<Hero> {
  return apiClient
    .patch<{ data: Hero }>(`/heroes/${id}/reject`, { reason })
    .then((response) => response.data.data);
}

export function blacklistHero(id: number, reason: string): Promise<Hero> {
  return apiClient
    .patch<{ data: Hero }>(`/heroes/${id}/blacklist`, { reason })
    .then((response) => response.data.data);
}

export function toggleHero(input: number | { id: number; version: number }): Promise<Hero> {
  const { id, version } = typeof input === "number" ? {id:input,version:undefined} : input;
  return apiClient.patch<{ data: Hero }>(`/heroes/${id}/toggle`,version ? {version}:undefined).then((response) => response.data.data);
}

/** Lets this hero mark attendance without travelling to their hub. */
export function setHeroCheckInAnywhere(id: number, allowed: boolean): Promise<Hero> {
  return apiClient
    .patch<{ data: Hero }>(`/heroes/${id}/check-in-anywhere`, { allowed })
    .then((response) => response.data.data);
}

/** Whether this hero works in a two-hero day team, or alone (the early-morning car wash). */
export function setHeroTeamEligible(id: number, eligible: boolean): Promise<Hero> {
  return apiClient
    .patch<{ data: Hero }>(`/heroes/${id}/team-eligible`, { eligible })
    .then((response) => response.data.data);
}

/**
 * Weekday codes this hero works even when the calendar marks them a weekly
 * holiday. Thursday is the company off day, but the heroes running the
 * carried-over car-wash subscriptions serve TTS customers — Tuesday, Thursday,
 * Sunday — and would otherwise lose a third of the round. An empty array puts
 * the hero back on the standard calendar.
 */
export function setHeroWorksOnWeeklyOffs(id: number, weekdays: string[]): Promise<Hero> {
  return apiClient
    .patch<{ data: Hero }>(`/heroes/${id}/works-on-weekly-offs`, { weekdays })
    .then((response) => response.data.data);
}

export function deleteHero(id: number): Promise<void> {
  return apiClient.delete(`/heroes/${id}`).then(() => undefined);
}

/** Reopens a closed account. 409 names the hero now holding its number. */
export function restoreHero(id: number): Promise<Hero> {
  return apiClient.patch<{ data: Hero }>(`/heroes/${id}/restore`).then((response) => response.data.data);
}

/** Removes a deleted hero for good. 409 lists the work history that keeps them. */
export function purgeHero(id: number): Promise<void> {
  return apiClient.delete(`/heroes/${id}/permanent`).then(() => undefined);
}

export function listHeroStates(): Promise<GeographyOption[]> {
  // Pickers (hero form, Live Map filters): active only.
  return apiClient
    .get<{ data: GeographyOption[] }>("/geography/states", { params: { active: "true" } })
    .then((response) => response.data.data);
}

export function listHeroCities(stateId: number): Promise<GeographyOption[]> {
  return apiClient
    .get<{ data: GeographyOption[] }>("/geography/cities", { params: { stateId, active: "true" } })
    .then((response) => response.data.data);
}

export function listHeroHubs(cityId: number): Promise<GeographyOption[]> {
  return apiClient
    .get<{ data: GeographyOption[] }>("/geography/hubs", { params: { cityId, active: "true" } })
    .then((response) => response.data.data);
}

export interface HeroBankDetails {
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  panNumber?: string;
  gstNumber?: string;
  aadhaarNumber?: string;
  bankDetailsNeedsReview: boolean;
}

export function getHeroBankDetails(heroId: number): Promise<HeroBankDetails> {
  return apiClient
    .get<{ data: HeroBankDetails }>(`/heroes/${heroId}/bank-details`)
    .then((r) => r.data.data);
}

export function getHeroLegacyWalletTransactions(heroId: number): Promise<LegacyWalletTransaction[]> {
  return apiClient
    .get<{ data: LegacyWalletTransaction[] }>(`/heroes/${heroId}/legacy-wallet-transactions`)
    .then((r) => r.data.data);
}

export function getHeroSkills(heroId: number): Promise<HeroSkill[]> {
  return apiClient
    .get<{ data: HeroSkill[] }>(`/heroes/${heroId}/skills`)
    .then((r) => r.data.data);
}

export function setHeroSkills(heroId: number, serviceIds: number[]): Promise<HeroSkill[]> {
  return apiClient
    .put<{ data: HeroSkill[] }>(`/heroes/${heroId}/skills`, { serviceIds })
    .then((r) => r.data.data);
}

export function getHeroDocuments(heroId: number): Promise<HeroDocument[]> {
  return apiClient
    .get<{ data: HeroDocument[] }>(`/heroes/${heroId}/documents`)
    .then((r) => r.data.data);
}

/** Takes one side's photo off a hero's document; null when nothing is left of it. */
export function removeHeroDocument(
  heroId: number,
  type: "AADHAR" | "PAN" | "DRIVING_LICENSE" | "SELFIE" | "OTHER" | "BANK_PASSBOOK",
  side: "front" | "back",
): Promise<HeroDocument | null> {
  return apiClient
    .delete<{ data: HeroDocument | null }>(`/heroes/${heroId}/documents/${type}/${side}`)
    .then((r) => r.data.data);
}

export function uploadHeroDocument(
  heroId: number,
  type: "AADHAR" | "PAN" | "DRIVING_LICENSE" | "SELFIE" | "OTHER" | "BANK_PASSBOOK",
  side: "front" | "back",
  file: File,
  number?: string,
): Promise<HeroDocument> {
  const formData = new FormData();
  formData.append("type", type);
  formData.append("side", side);
  formData.append("file", file);
  if (number) formData.append("number", number);
  return apiClient
    .post<{ data: HeroDocument }>(`/heroes/${heroId}/documents`, formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data.data);
}

/**
 * Every service, on sale or not, for a hero's skills and a shift's services.
 *
 * A service taken off sale still has visits booked against it: a customer
 * who bought the Alternate Day Car Wash Plan keeps getting visits for it after
 * the plan stops being sold. Automatic assignment offers those only to a hero
 * who holds that exact service as a skill, on a shift that covers it — so both
 * pickers must be able to choose it. They used to ask for services on sale
 * only, and those visits found no hero at all.
 */
export function listServicesForHeroWork(): Promise<ServiceOption[]> {
  return apiClient
    .get<{ data: { services: ServiceOption[] } }>("/catalog/services", { params: { limit: 500 } })
    .then((r) => r.data.data.services);
}

export interface HeroWorkBooking {
  id: number;
  bookingNo: string;
  status: string;
  customerName: string;
  customerPhone: string;
  serviceAddress: string;
  serviceCategory: string | null;
  cityName: string | null;
  scheduledDate: string | null;
  scheduledFromTime: string | null;
  scheduledToTime: string | null;
  payableTotal: number;
  paymentStatus: string;
  paymentMethod: string | null;
  completedAt: string | null;
  createdAt: string;
  role: "PRIMARY" | "PARTNER";
}

export interface HeroWorkSummary {
  hero: {
    id: number;
    name: string | null;
    phone: string;
    profilePhotoUrl: string | null;
    rating: number;
    totalRatings: number;
    earningsType: string | null;
    jobRoles: { id: number; name: string }[];
    cityName: string | null;
    hubName: string | null;
  };
  stats: {
    totalBookings: number;
    completed: number;
    cancelled: number;
    active: number;
    completedRevenue: number;
    /** The full bill of the completed jobs (completedRevenue is the hero's share). */
    workValue?: number;
    incentiveEarnings: number;
    penaltyTotal: number;
    monthlySalary: number;
    referralsJoined: number;
    referralsSuccessful: number;
    referralEarnings: number;
  };
  bookings: HeroWorkBooking[];
}

/** A hero's work; with from/to (YYYY-MM-DD, both included) only those days. */
export function getHeroWork(heroId: number, range?: { from: string; to: string } | null): Promise<HeroWorkSummary> {
  return apiClient
    .get<{ data: HeroWorkSummary }>(`/heroes/${heroId}/work`, { params: range ?? undefined })
    .then((r) => r.data.data);
}

// ── Payslip types ─────────────────────────────────────────────────────────────
export interface HeroPayslipTransaction {
  id: number;
  type: string;
  amount: number;
  description: string | null;
  referenceId: number | null;
  createdAt: string;
}

export interface HeroPayslip {
  hero: {
    id: number;
    name: string | null;
    phone: string | null;
    profilePhotoUrl: string | null;
    jobRoles: { id: number; name: string }[];
    hubName: string | null;
    cityName: string | null;
  };
  period: { year: number; month: number };
  summary: {
    monthlySalary: number;
    isCommissionHero?: boolean;
    commissionPercentage?: number | null;
    totalIncentives: number;
    totalPenalties: number;
    netPay: number;
    /** Penalties the month's earnings could not cover; net pay is never below zero. */
    penaltiesNotCovered?: number;
    completedBookings: number;
  };
  bookings: Array<{
    id: number;
    bookingNo: string;
    status: string;
    customerName: string | null;
    scheduledDate: string | null;
    payableTotal: number;
    /** A visit drawn from a package: billed at ₹0 to the customer, but it still earns the hero commission. */
    isPackageVisit?: boolean;
    /** What the hero earned on it (commission heroes) and was fined on it, in any month. */
    commission?: number;
    penalty?: number;
  }>;
  transactions: HeroPayslipTransaction[];
}

export function getHeroPayslip(heroId: number, year: number, month: number): Promise<HeroPayslip> {
  return apiClient
    .get<{ data: HeroPayslip }>(`/heroes/${heroId}/payslip`, { params: { year, month } })
    .then((r) => r.data.data);
}

export function issueHeroPenalty(heroId: number, payload: { reason: string; amount: number; bookingId?: number; note?: string }): Promise<void> {
  return apiClient.post(`/heroes/${heroId}/penalty`, payload).then(() => undefined);
}

export function issueHeroBonus(heroId: number, payload: { amount: number; bookingId?: number; note?: string }): Promise<void> {
  return apiClient.post(`/heroes/${heroId}/bonus`, payload).then(() => undefined);
}

export interface ForceOfflineResult {
  success: boolean;
  message: string;
  hadActiveBooking: boolean;
  activeBookingNo: string | null;
}

export function forceHeroOffline(heroId: number): Promise<ForceOfflineResult> {
  return apiClient
    .patch<{ data: ForceOfflineResult }>(`/heroes/${heroId}/go-offline`)
    .then((r) => r.data.data);
}

export type LiveMapLocationStatus = "FRESH" | "STALE" | "UNAVAILABLE" | "FORBIDDEN";

export interface LiveMapHeroRow {
  heroId: number;
  heroReference: string;
  displayName: string;
  maskedName: string;
  canViewIdentity: boolean;
  hub: { id: number; name: string } | null;
  city: { id: number; name: string } | null;
  state: { id: number; name: string } | null;
  serviceGroups: Array<{ id: number; name: string }>;
  attendanceStartAt: string | null;
  dutyStatus: "ONLINE" | "OFFLINE" | "BUSY";
  connectivityStatus: "ONLINE" | "OFFLINE";
  status: "OFFLINE" | "ONLINE" | "ON_DUTY_AVAILABLE" | "BUSY" | "STALE";
  /**
   * What the Live Map calls the hero, from attendance: working, free, punched
   * in without a recent location, punched out today, or not in today. Absent
   * from a backend older than this field; the card then falls back to status.
   */
  workState?: "ON_JOB" | "AVAILABLE" | "NO_LOCATION" | "PUNCHED_OUT" | "ABSENT" | "ON_LEAVE" | "WEEKLY_OFF" | "NO_SCHEDULE";
  /** The hero app is connected right now. Said beside the label, not in it. */
  appConnected?: boolean;
  /** When they punched out today, for PUNCHED_OUT. */
  punchedOutAt?: string | null;
  activeBookingReference: {
    id: number;
    reference: string;
    status: string;
    /** When the booking starts. */
    scheduledStartAt?: string | null;
    /** Not at the customer yet, with ten minutes or less to go. */
    runningLate?: boolean;
  } | null;
  locationStatus: LiveMapLocationStatus;
  lastLocationAt: string | null;
  accuracyMeters: number | null;
  mode: "DUTY" | "ACTIVE_BOOKING" | null;
  source: "REST" | "SOCKET" | "FOREGROUND_SERVICE" | "ACTIVE_ROUTE" | null;
  isMocked: boolean | null;
  latitude: number | null;
  longitude: number | null;
  customerRoute: {
    distanceMeters: number;
    etaSeconds: number;
    source: string;
  } | null;
  canViewExactLocation: boolean;
}

export interface LiveMapListResult {
  items: LiveMapHeroRow[];
  page: number;
  limit: number;
  total: number;
  counts: {
    checkedIn: number;
    fresh: number;
    stale: number;
    unavailable: number;
    totalHeroes: number;
    onlineHeroes: number;
    onDutyHeroes: number;
    availableHeroes: number;
    busyHeroes: number;
    staleLocationHeroes: number;
    offlineHeroes: number;
  };
  refreshedAt: string;
}

export interface LiveMapLatestLocation {
  heroId: number;
  heroReference: string;
  displayName: string;
  maskedName: string;
  canViewIdentity: boolean;
  locationStatus: LiveMapLocationStatus;
  location: null | {
    latitude: number;
    longitude: number;
    accuracyMeters: number | null;
    speedMetersPerSecond: number | null;
    headingDegrees: number | null;
    altitudeMeters: number | null;
    isMocked: boolean;
    mode: "DUTY" | "ACTIVE_BOOKING";
    source: string;
    origin: string;
    bookingId: number | null;
    participantRole: string | null;
    serverReceivedAt: string;
    locationUpdatedAt: string;
    staleAfterAt: string;
  };
}

export interface LiveMapFilters {
  stateId?: number;
  cityId?: number;
  hubId?: number;
  serviceGroupId?: number;
  availability?: string;
  connectivity?: string;
  bookingMode?: string;
  freshness?: string;
  search?: string;
  customerLatitude?: number;
  customerLongitude?: number;
  page: number;
  limit: number;
}

export interface LiveHeroStatusSummary {
  totalHeroes: number;
  onlineHeroes: number;
  onDutyHeroes: number;
  availableHeroes: number;
  busyHeroes: number;
  staleLocationHeroes: number;
  offlineHeroes: number;
  byHub: Array<{
    hubId: number;
    hubName: string;
    total: number;
    online: number;
    available: number;
    busy: number;
    stale: number;
  }>;
  byServiceGroup: Array<{
    serviceGroupId: number;
    serviceGroupName: string;
    total: number;
    available: number;
  }>;
  refreshedAt: string;
}

export function getLiveHeroStatus(): Promise<LiveHeroStatusSummary> {
  return apiClient
    .get<{ data: LiveHeroStatusSummary }>("/dashboard/heroes/live-status")
    .then((response) => response.data.data);
}

export function listLiveMapHeroes(params: LiveMapFilters): Promise<LiveMapListResult> {
  return apiClient
    .get<{ data: LiveMapListResult }>("/dashboard/heroes/live-map", { params })
    .then((response) => response.data.data);
}

export function getLiveMapHeroLocation(heroId: number): Promise<LiveMapLatestLocation> {
  return apiClient
    .get<{ data: LiveMapLatestLocation }>(`/dashboard/heroes/live-map/${heroId}/location`)
    .then((response) => response.data.data);
}

/** What Verify would still find missing — the same list the hero app shows. */
export interface HeroProfileStatus {
  complete: boolean;
  missing: { key: string; label: string; group: string }[];
}

export function getHeroProfileStatus(heroId: number): Promise<HeroProfileStatus> {
  return apiClient
    .get<{ data: HeroProfileStatus }>(`/heroes/${heroId}/profile-status`)
    .then((r) => r.data.data);
}

/** A work schedule a hero can be put on. */
export interface WorkScheduleOption {
  id: number;
  name: string;
  scope: "GLOBAL" | "STATE" | "HUB";
  shiftStart: string;
  shiftEnd: string;
  /** Where it applies: hub and city, state, or all locations. */
  label: string;
  /** Made for this hero's hub or state (or everywhere). */
  forHero: boolean;
}

/** A hero's work schedule and pay, as the details modal edits them. */
export interface HeroWorkSetup {
  scheduleId: number | null;
  schedules: WorkScheduleOption[];
  earningsType: "SALARY" | "COMMISSION" | null;
  monthlySalary: number | null;
  commissionPercentage: number | null;
}

export interface HeroWorkSetupInput {
  scheduleId?: number | null;
  earningsType?: "SALARY" | "COMMISSION";
  monthlySalary?: number | null;
  commissionPercentage?: number | null;
}

export function getHeroWorkSetup(heroId: number): Promise<HeroWorkSetup> {
  return apiClient
    .get<{ data: HeroWorkSetup }>(`/heroes/${heroId}/work-setup`)
    .then((r) => r.data.data);
}

export function saveHeroWorkSetup(heroId: number, input: HeroWorkSetupInput): Promise<HeroWorkSetup> {
  return apiClient
    .put<{ data: HeroWorkSetup }>(`/heroes/${heroId}/work-setup`, input)
    .then((r) => r.data.data);
}
