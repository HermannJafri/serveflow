import apiClient from "@/services/api/client";
import type { AttendanceMonth } from "./hra-service";

export interface HeroLeave {
  id: number;
  heroId: number;
  type: "SICK" | "CASUAL" | "EMERGENCY" | "OTHER";
  fromDate: string;
  toDate: string;
  isHalfDay: boolean;
  totalDays: number;
  reason: string;
  proofUrl: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  reviewedAt: string | null;
  reviewNote: string | null;
  requestedByHero: boolean;
  penaltyAmount: number | null;
  createdAt: string;
  hero?: {
    id: number; name: string | null; phone: string;
    profilePhotoUrl: string | null; referralCode: string | null;
    hub: { id: number; name: string } | null;
  };
  reviewedBy?: { id: number; name: string } | null;
}

export interface HeroAttendanceRecord {
  id: number;
  heroId: number;
  hubId: number;
  selfieUrl: string | null;
  checkOutSelfieUrl?: string | null;
  latitude: string;
  longitude: string;
  distanceMeters: number;
  checkedInAt: string;
  checkedOutAt?: string | null;
  createdAt: string;
  status?: "PRESENT" | "HALF_DAY" | "ABSENT" | "UPCOMING";
  workedMinutes?: number;
  scheduledMinutes?: number;
  payableDay?: number;
  /** Minutes the day counts for: the schedule's on a day marked full. */
  creditedMinutes?: number;
  /** The office marked this day by hand (dayOverride). */
  overridden?: boolean;
  /** Never punched out: marked by the sweep, a half day at most. */
  punchOutMissed?: boolean;
  checkoutReason?: string | null;
  /** Minutes away between a punch-out and an approved punch-in again. */
  awayMinutes?: number;
  dayOverride?: "FULL_DAY" | "HALF_DAY" | null;
  dayOverrideNote?: string | null;
  dayOverrideAt?: string | null;
  cameOnApprovedLeave?: boolean;
  approvedLeaveType?: string | null;
  hero?: { id: number; name: string | null; phone: string; profilePhotoUrl: string | null; referralCode: string | null };
  hub?:  { id: number; name: string };
}

export function listHeroLeaves(params: { status?: HeroLeave["status"]; heroId?: number; requestedByHero?: boolean; page?: number; limit?: number } = {}) {
  return apiClient
    .get<{ data: { leaves: HeroLeave[]; total: number } }>("/hero-leaves/admin", { params })
    .then((r) => r.data.data);
}

export function reviewHeroLeave(id: number, status: "APPROVED" | "REJECTED", reviewNote?: string, penaltyAmount?: number) {
  return apiClient
    .patch<{ data: HeroLeave }>(`/hero-leaves/admin/${id}/review`, { status, reviewNote, penaltyAmount })
    .then((r) => r.data.data);
}

export type OffDayWorkStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface OffDayWorkRequest {
  id: number;
  heroId: number;
  date: string;
  reason: string;
  status: OffDayWorkStatus;
  reviewedAt: string | null;
  createdAt: string;
  hero?: {
    id: number; name: string | null; phone: string;
    profilePhotoUrl: string | null;
    hub: { id: number; name: string } | null;
  };
  reviewedBy?: { id: number; name: string } | null;
}

export function listOffDayWorkRequests(params: { status?: OffDayWorkStatus } = {}) {
  return apiClient
    .get<{ data: { requests: OffDayWorkRequest[]; total: number } }>("/off-day-work-requests/admin", { params })
    .then((r) => r.data.data);
}

export function reviewOffDayWorkRequest(id: number, action: "APPROVE" | "REJECT") {
  return apiClient
    .patch<{ data: OffDayWorkRequest }>(`/off-day-work-requests/admin/${id}/review`, { action })
    .then((r) => r.data.data);
}

/**
 * One hero's month for the Hero Attendance calendar, in the staff calendar's
 * shape (AttendanceMonth), each day read as hero pay reads it.
 */
export function getHeroAttendanceMonth(heroId: number, month?: string) {
  return apiClient
    .get<{ data: AttendanceMonth }>(`/attendance/admin/heroes/${heroId}/month`, { params: { month } })
    .then((r) => r.data.data);
}

export function listHeroAttendance(params: {
  heroId?: number; hubId?: number; fromDate?: string; toDate?: string;
  page?: number; limit?: number;
} = {}) {
  return apiClient
    .get<{ data: { records: HeroAttendanceRecord[]; total: number } }>("/attendance/admin", { params })
    .then((r) => r.data.data);
}

/** Marks one day FULL_DAY / HALF_DAY by hand, or null to hand it back to its hours. */
export function setAttendanceDayOverride(id: number, dayOverride: "FULL_DAY" | "HALF_DAY" | null, note?: string) {
  return apiClient
    .patch(`/attendance/admin/${id}/day`, { dayOverride, note })
    .then(() => undefined);
}

/** A hero asking the office to leave early, to punch in again, or to punch in late. */
export interface AttendanceRequest {
  id: number;
  heroId: number;
  /** Null for a late punch-in: asked before the day's attendance exists. */
  attendanceId: number | null;
  forDate?: string | null;
  kind: "EARLY_PUNCH_OUT" | "PUNCH_IN_AGAIN" | "LATE_PUNCH_IN";
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED" | "USED";
  decisionNote: string | null;
  createdAt: string;
  decidedAt: string | null;
  /** The person at the office who approved or rejected it; null while it waits or if the hero withdrew it. */
  decidedById?: number | null;
  decidedBy?: { id: number; name: string | null } | null;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  shiftEndsAt: string | null;
  hero: { id: number; name: string | null; phone: string; profilePhotoUrl: string | null; hub: { name: string } | null } | null;
}

export function listAttendanceRequests(status: AttendanceRequest["status"] | "ALL" = "PENDING") {
  return apiClient
    .get<{ data: { requests: AttendanceRequest[] } }>("/attendance/admin/requests", { params: { status } })
    .then((r) => r.data.data.requests);
}

/** Approving a leave-early request punches the hero out now, as a half day. */
export function decideAttendanceRequest(id: number, decision: "APPROVE" | "REJECT", note?: string) {
  return apiClient
    .patch(`/attendance/admin/requests/${id}`, { decision, note })
    .then(() => undefined);
}
