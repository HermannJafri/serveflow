import apiClient from "@/services/api/client";

// ── Types ─────────────────────────────────────────────────────────────────

export interface AttendanceRecord {
  id: number;
  userId: number;
  attendanceDate: string;
  checkInAt: string;
  checkOutAt: string | null;
  checkInSelfieUrl: string | null;
  checkInLatitude: number | null;
  checkInLongitude: number | null;
  hubDistanceMeters: number | null;
  checkOutSelfieUrl: string | null;
  checkOutLatitude: number | null;
  checkOutLongitude: number | null;
  checkOutDistanceMeters: number | null;
  /** PUNCH_OUT_MISSED: the sweep closed the day, not the person. */
  checkoutReason: string | null;
  status: "PRESENT" | "ABSENT" | "LATE" | "HALF_DAY";
  /** FULL_DAY when a super admin marked the day full by hand. */
  dayOverride?: string | null;
  dayOverrideAt?: string | null;
  dayOverrideNote?: string | null;
  /**
   * When this employee's day is meant to end, "HH:mm", from their work
   * schedule. Null when no schedule names them — then nothing is assumed.
   * Only sent on today's own record.
   */
  shiftEnd?: string | null;
  /** A late day past the month's free ones under the late-arrivals rule: loss of pay. */
  lateLop?: boolean;
  /** A late day the person told the office about in advance, approved: not counted. */
  lateInformed?: boolean;
  notes: string | null;
  user?: {
    id: number;
    name: string;
    username: string;
    employeeCode: string | null;
    /** The employee's own photo — distinct from the day's punch selfies above. */
    profilePhotoUrl?: string | null;
    hub: { id: number; name: string } | null;
  };
}

export interface Leave {
  id: number;
  userId: number;
  type: "CASUAL" | "SICK" | "PAID" | "UNPAID" | "COMP_OFF";
  fromDate: string;
  toDate: string;
  /** Half a day off: one date, 0.5 from the balance. */
  isHalfDay?: boolean;
  reason: string;
  /** Photo or PDF sent with the request, if any. */
  proofUrl?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  reviewNote: string | null;
  reviewedAt: string | null;
  user?: { id: number; name: string; username: string; employeeCode: string | null };
  reviewedBy?: { id: number; name: string } | null;
  createdAt: string;
}

export interface Holiday {
  id: number;
  date: string;
  name: string;
  type: "WEEKLY_HOLIDAY" | "PUBLIC_HOLIDAY" | "CELEBRATION" | "NATIONAL" | "REGIONAL" | "COMPANY" | "OPTIONAL";
  weekday: "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN" | null;
  stateId: number | null;
  isActive: boolean;
  state?: { id: number; name: string } | null;
}

export type EditableHolidayType = "WEEKLY_HOLIDAY" | "PUBLIC_HOLIDAY" | "CELEBRATION";

// ── Attendance ────────────────────────────────────────────────────────────

export function getTodayAttendance(): Promise<AttendanceRecord | null> {
  return apiClient.get<{ data: AttendanceRecord | null }>("/hra/attendance/today").then((r) => r.data.data);
}

export function checkIn(payload: { selfie?: File; latitude?: number; longitude?: number }): Promise<AttendanceRecord> {
  const fd = new FormData();
  if (payload.selfie) fd.append("selfie", payload.selfie);
  if (payload.latitude != null) fd.append("latitude", String(payload.latitude));
  if (payload.longitude != null) fd.append("longitude", String(payload.longitude));
  return apiClient
    .post<{ data: AttendanceRecord }>("/hra/attendance/check-in", fd, { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data.data);
}

/** Punching out needs what punching in needed: a selfie and where you are. */
export function checkOut(payload: { selfie?: File; latitude?: number; longitude?: number }): Promise<AttendanceRecord> {
  const fd = new FormData();
  if (payload.selfie) fd.append("selfie", payload.selfie);
  if (payload.latitude != null) fd.append("latitude", String(payload.latitude));
  if (payload.longitude != null) fd.append("longitude", String(payload.longitude));
  return apiClient
    .patch<{ data: AttendanceRecord }>("/hra/attendance/check-out", fd, { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data.data);
}

export function listAttendance(params: { userId?: number; fromDate?: string; toDate?: string; page?: number; limit?: number } = {}) {
  return apiClient.get<{ data: { records: AttendanceRecord[]; total: number } }>("/hra/attendance", { params }).then((r) => r.data.data);
}

/**
 * A staff shift's late arrivals rule (Work schedules → the shift). On: late is
 * past the shift start plus the grace; the first free days of a month cost
 * nothing, each later one is a whole day of LOP. Off: late after 9:30.
 */
export interface StaffLateRule {
  enabled: boolean;
  graceMinutes: number;
  freeLateDaysPerMonth: number;
}

/** Marks a closed staff day full, half or absent (super admin only), or null to hand it back to its hours. */
export function setStaffDayOverride(id: number, dayOverride: "FULL_DAY" | "HALF_DAY" | "ABSENT" | null, note?: string) {
  return apiClient.patch(`/hra/attendance/${id}/day`, { dayOverride, note }).then(() => undefined);
}

// ── Month view: one person's days as HR counts them ─────────────────────────

export type DayOutcome =
  | "PRESENT" | "LATE" | "HALF_DAY" | "ABSENT_MARKED" | "ON_LEAVE" | "HOLIDAY"
  | "NOT_CHECKED_IN" | "NOT_EMPLOYED" | "UPCOMING";

export interface AttendanceMonthDay {
  date: string;
  outcome: DayOutcome;
  holiday: string | null;
  record: {
    id: number;
    checkInAt: string;
    checkOutAt: string | null;
    status: AttendanceRecord["status"];
    checkoutReason: string | null;
    hubDistanceMeters: number | null;
  } | null;
  /** On a late day: informed and approved (not counted), its count this month, and whether it is LOP. */
  late?: { informed: boolean; counted: number | null; lop: boolean } | null;
}

export interface AttendanceMonth {
  month: string;
  today: string;
  employee: {
    id: number;
    name: string;
    employeeCode: string | null;
    designation: string | null;
    role: string | null;
    profilePhotoUrl: string | null;
    city: string | null;
    hub: string | null;
  };
  summary: {
    present: number; late: number; halfDay: number; onLeave: number; holiday: number; absent: number;
    expected: number; attended: number; workedMinutes: number;
    /** Attended over working days so far, in percent; null before any working day. */
    rate: number | null;
  };
  /** The late-arrivals rule, and this month's late days counted against it and turned to LOP. */
  lateRule?: StaffLateRule & { counted: number; lop: number };
  days: AttendanceMonthDay[];
}

/** The signed-in person's month ("YYYY-MM"). Open to everyone signed in. */
export function getMyAttendance(month?: string) {
  return apiClient.get<{ data: AttendanceMonth }>("/hra/me/attendance", { params: { month } }).then((r) => r.data.data);
}

/** Someone else's month, for Staff Attendance. */
export function getStaffAttendanceMonth(userId: number, month?: string) {
  return apiClient
    .get<{ data: AttendanceMonth }>(`/hra/attendance/staff/${userId}/month`, { params: { month } })
    .then((r) => r.data.data);
}

export interface MyLeaveBalance {
  id: number;
  year: number;
  type: Leave["type"];
  allotted: number;
  used: number;
}

export function listMyLeaves() {
  return apiClient.get<{ data: Leave[] }>("/hra/me/leaves").then((r) => r.data.data);
}

/** One of the signed-in employee's own salary slips. Amounts arrive as strings. */
export interface MyPayslip {
  id: number;
  month: number;
  year: number;
  basicSalary: string | number;
  allowancesTotal: string | number;
  deductionsTotal: string | number;
  netSalary: string | number;
  workingDays: number;
  presentDays: number;
  createdAt: string;
}

export function listMyPayslips() {
  return apiClient.get<{ data: MyPayslip[] }>("/hra/me/payslips").then((r) => r.data.data);
}

/** Saves one of your own salary slips as a PDF. */
export async function downloadMyPayslip(slip: Pick<MyPayslip, "id" | "month" | "year">): Promise<void> {
  const response = await apiClient.get<Blob>(`/hra/me/payslips/${slip.id}/pdf`, { responseType: "blob" });
  const disposition = response.headers["content-disposition"] as string | undefined;
  const serverFilename = disposition?.match(/filename="([^"]+)"/)?.[1];
  const url = window.URL.createObjectURL(new Blob([response.data], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = serverFilename || `Payslip-${slip.year}-${String(slip.month).padStart(2, "0")}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export function getMyLeaveBalances(year?: number) {
  return apiClient.get<{ data: MyLeaveBalance[] }>("/hra/me/leave-balances", { params: { year } }).then((r) => r.data.data);
}

export interface LeaveEligibility {
  eligible: boolean;
  reason: "NO_JOINING_DATE" | "TOO_EARLY" | "BLOCKED" | null;
  joiningDate: string | null;
  eligibleFrom: string | null;
  /** What the six-months rule alone says. */
  ruleEligible?: boolean;
  /** A super admin's ALLOW / BLOCK, or null when the rule decides. */
  override?: "ALLOW" | "BLOCK" | null;
  /** Not six months in yet: they can still apply, for unpaid leave only. */
  unpaidOnly?: boolean;
  /** What to tell the person when they cannot apply, or only for unpaid leave. */
  message: string | null;
}

export interface EmployeeLeaveEligibility extends Omit<LeaveEligibility, "message"> {
  id: number;
  name: string;
  employeeCode: string | null;
  designation: string | null;
  role: string;
  profilePhotoUrl: string | null;
  hub: string | null;
  ruleEligible: boolean;
  override: "ALLOW" | "BLOCK" | null;
}

export interface LeaveEligibilityList {
  months: number;
  summary: { total: number; eligible: number; tooEarly: number; noJoiningDate: number; overridden: number };
  employees: EmployeeLeaveEligibility[];
  /** The same for heroes, joined from their signup or verification. Optional for an older backend. */
  heroes?: {
    summary: { total: number; eligible: number; tooEarly: number; overridden: number };
    heroes: HeroLeaveEligibility[];
  };
}

export interface HeroLeaveEligibility extends Omit<LeaveEligibility, "message"> {
  id: number;
  name: string | null;
  phone: string;
  profilePhotoUrl: string | null;
  hub: string | null;
}

/** Allow or block one hero's leave over the rule; null returns them to it. */
export function setHeroLeaveEligibilityOverride(heroId: number, override: "ALLOW" | "BLOCK" | null) {
  return apiClient.patch(`/hra/leave-eligibility/hero/${heroId}`, { override }).then((r) => r.data.data);
}

/** Every employee's leave eligibility. Super admin only. */
export function listLeaveEligibility() {
  return apiClient.get<{ data: LeaveEligibilityList }>("/hra/leave-eligibility").then((r) => r.data.data);
}

/** Allow or block one employee's leave over the rule; null returns them to it. */
export function setLeaveEligibilityOverride(userId: number, override: "ALLOW" | "BLOCK" | null) {
  return apiClient.patch(`/hra/leave-eligibility/${userId}`, { override }).then((r) => r.data.data);
}

/** Leave is for employees six months in; the API refuses the rest too. */
export function getMyLeaveEligibility() {
  return apiClient.get<{ data: LeaveEligibility }>("/hra/me/leave-eligibility").then((r) => r.data.data);
}

type LeaveRequestPayload = { type: Leave["type"]; fromDate: string; toDate: string; reason: string; isHalfDay?: boolean; proof?: File | null };

/** JSON when there is no attachment; multipart with the file as `proof` when there is. */
function postLeave(url: string, { proof, ...fields }: LeaveRequestPayload) {
  if (!proof) return apiClient.post<{ data: Leave }>(url, fields).then((r) => r.data.data);
  const fd = new FormData();
  fd.append("type", fields.type);
  fd.append("fromDate", fields.fromDate);
  fd.append("toDate", fields.toDate);
  fd.append("reason", fields.reason);
  fd.append("isHalfDay", String(fields.isHalfDay === true));
  fd.append("proof", proof);
  return apiClient
    .post<{ data: Leave }>(url, fd, { headers: { "Content-Type": "multipart/form-data" } })
    .then((r) => r.data.data);
}

export function applyMyLeave(payload: LeaveRequestPayload) {
  return postLeave("/hra/me/leaves", payload);
}

export function cancelMyLeave(id: number) {
  return apiClient.patch<{ data: Leave }>(`/hra/me/leaves/${id}/cancel`).then((r) => r.data.data);
}

// ── Leaves ────────────────────────────────────────────────────────────────

export function createLeave(payload: LeaveRequestPayload) {
  return postLeave("/hra/leaves", payload);
}

export function listLeaves(params: { userId?: number; status?: Leave["status"]; page?: number; limit?: number } = {}) {
  return apiClient.get<{ data: { leaves: Leave[]; total: number } }>("/hra/leaves", { params }).then((r) => r.data.data);
}

export function reviewLeave(id: number, status: "APPROVED" | "REJECTED", reviewNote?: string) {
  return apiClient.patch<{ data: Leave }>(`/hra/leaves/${id}/review`, { status, reviewNote }).then((r) => r.data.data);
}

export function cancelLeave(id: number) {
  return apiClient.patch<{ data: Leave }>(`/hra/leaves/${id}/cancel`).then((r) => r.data.data);
}

// ── Holidays ──────────────────────────────────────────────────────────────

export function listHolidays(params: { year?: number; stateId?: number } = {}) {
  return apiClient.get<{ data: Holiday[] }>("/hra/holidays", { params }).then((r) => r.data.data);
}

export function createHoliday(payload: { date?: string; name: string; type: EditableHolidayType; weekday?: Holiday["weekday"]; stateId?: number }) {
  return apiClient.post<{ data: Holiday }>("/hra/holidays", payload).then((r) => r.data.data);
}

export function updateHoliday(id: number, payload: Partial<{ date: string; name: string; type: EditableHolidayType; weekday: Holiday["weekday"]; stateId: number | null; isActive: boolean }>) {
  return apiClient.put<{ data: Holiday }>(`/hra/holidays/${id}`, payload).then((r) => r.data.data);
}

export function deleteHoliday(id: number) {
  return apiClient.delete(`/hra/holidays/${id}`).then(() => undefined);
}

// ── HR Dashboard (GET /hra/dashboard/analytics) ─────────────────────────

export interface HrAnalyticsParams {
  /** India dates, YYYY-MM-DD; at most 92 days apart. */
  from: string;
  to: string;
  stateId?: number;
  cityId?: number;
  hubId?: number;
}

export interface HrStaffPerson {
  id: number;
  name: string;
  employeeCode: string | null;
  role: string;
  designation: string | null;
  city: string | null;
  hub: string | null;
  present: number;
  late: number;
  halfDay: number;
  onLeave: number;
  holiday: number;
  /** Working days they did not check in. */
  absent: number;
  expected: number;
  attended: number;
  rate: number | null;
}

export interface HrHeroPerson {
  id: number;
  name: string | null;
  phone: string;
  status: string;
  isActive: boolean;
  city: string | null;
  hub: string | null;
  punchIns: number;
  fullDays: number;
  halfDays: number;
  shortDays: number;
  missedPunchOuts: number;
  leftEarly: number;
  marked: number;
  leaveDays: number;
}

export interface HrAnalytics {
  range: { from: string; to: string; days: number; today: string };
  region: { state: string | null; city: string | null; hub: string | null };
  staff: {
    headcount: number;
    attendance: {
      present: number; late: number; halfDay: number; onLeave: number; holiday: number;
      absent: number; expected: number; attended: number; rate: number | null;
    };
    pendingLeaves: number;
    leaveRequests: { total: number; byStatus: Record<string, number>; byType: Record<string, number> };
    logins: { total: number; blocked: number };
    daily: Array<{
      date: string; holidays: string[]; present: number; late: number; halfDay: number;
      onLeave: number; off: number; absent: number;
    }>;
    people: HrStaffPerson[];
  };
  heroes: {
    roster: { active: number; pending: number; inactive: number; suspended: number; rejected: number };
    newApplications: number;
    verifiedInRange: number;
    onDutyNow: number;
    attendance: {
      punchIns: number; heroesWhoPunchedIn: number; fullDays: number; halfDays: number;
      shortDays: number; missedPunchOuts: number; leftEarly: number; marked: number;
    };
    daily: Array<{ date: string; punchedIn: number; full: number; half: number; short: number; missed: number }>;
    leaves: { byStatus: Record<string, number>; byType: Record<string, number>; weekendRequests: number; approvedDays: number };
    offDayRequests: { byStatus: Record<string, number> };
    attendanceRequests: { byKind: Record<string, number>; byStatus: Record<string, number> };
    people: HrHeroPerson[];
  };
  cities: Array<{
    cityId: number | null; city: string; staff: number; staffRate: number | null;
    heroesActive: number; heroesPending: number; heroPunchIns: number;
  }>;
  needsAction: {
    staffLeaves: number; heroLeaves: number; offDayRequests: number;
    attendanceRequests: number; heroApplications: number;
  };
}

export function getHrAnalytics(params: HrAnalyticsParams): Promise<HrAnalytics> {
  return apiClient
    .get<{ data: HrAnalytics }>("/hra/dashboard/analytics", { params })
    .then((r) => r.data.data);
}

/** The HR Dashboard's numbers as an Excel workbook, with every person behind them. */
export async function downloadHrReport(params: HrAnalyticsParams): Promise<void> {
  const response = await apiClient.get<Blob>("/hra/dashboard/report.xlsx", { params, responseType: "blob" });
  const disposition = response.headers["content-disposition"] as string | undefined;
  const serverFilename = disposition?.match(/filename="([^"]+)"/)?.[1];
  const blob = new Blob([response.data], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = serverFilename || `HR-Report-${params.from}-to-${params.to}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

// ── Employee profile (deep view) ────────────────────────────────────────

export interface EmployeeProfile {
  user: {
    id: number; name: string; username: string; email: string | null; phone: string | null;
    employeeCode: string | null; role: string; designation: string | null; department: string | null;
    address: string | null; dateOfBirth: string | null; joiningDate: string | null; endDate: string | null;
    monthlySalary: number | null; profilePhotoUrl: string | null; isActive: boolean;
    lastLoginAt: string | null;
    city: { id: number; name: string } | null;
    hub:  { id: number; name: string } | null;
    createdBy: { id: number; name: string } | null;
  };
  recentAttendance: AttendanceRecord[];
  recentLeaves: Leave[];
  recentPayslips: Array<{
    id: number; month: number; year: number;
    basicSalary: number; allowancesTotal: number; deductionsTotal: number; netSalary: number;
    workingDays: number; presentDays: number; createdAt: string;
  }>;
}

export function getEmployeeProfile(id: number): Promise<EmployeeProfile> {
  return apiClient.get<{ data: EmployeeProfile }>(`/hra/employees/${id}/profile`).then((r) => r.data.data);
}

// ── Login Logs (audit of every login attempt) ────────────────────────────

export interface LoginLog {
  id: number;
  userId: number;
  loggedInAt: string;
  selfieUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  hubDistanceMeters: number | null;
  attendanceMarked: boolean;
  blockedReason: string | null;
  userAgent: string | null;
  ipAddress: string | null;
  user?: {
    id: number; name: string; username: string; employeeCode: string | null;
    hub: { id: number; name: string; serviceRadiusMeters: number } | null;
  };
}

export function listLoginLogs(params: {
  userId?: number;
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
} = {}): Promise<{ logs: LoginLog[]; total: number; page: number; limit: number }> {
  return apiClient
    .get<{ data: { logs: LoginLog[]; total: number; page: number; limit: number } }>("/hra/login-logs", { params })
    .then((r) => r.data.data);
}

// ── Team celebrations ─────────────────────────────────────────────────────
// Birthdays and joining dates for the header calendar, for every active hero
// and employee in all three states. Not region-scoped, on purpose.

export interface Celebration {
  id: string;
  kind: "BIRTHDAY" | "WORK_ANNIVERSARY";
  personType: "HERO" | "EMPLOYEE";
  name: string;
  day: number;
  month: number;
  /** Anniversaries only — the year they started. Birthdays never carry a year. */
  sinceYear?: number;
  city?: string | null;
  state?: string | null;
  role?: string | null;
}

export function listCelebrations(month: number) {
  return apiClient
    .get<{ data: Celebration[] }>("/hra/celebrations", { params: { month } })
    .then((r) => r.data.data);
}

/** This financial year's holidays, weekly offs and leave: total, gone and left. */
export interface MyTimeOff {
  year: { from: string; to: string; label: string };
  holidays: { total: number; passed: number; remaining: number; list: { date: string; name: string; type: string }[] };
  weeklyOffs: { days: string[]; total: number; passed: number; remaining: number };
  leaves: { type: Leave["type"]; allotted: number; used: number; remaining: number }[];
  /** Unused leave lapses after this day. */
  leaveExpiresOn: string;
}

export function getMyTimeOff() {
  return apiClient.get<{ data: MyTimeOff }>("/hra/me/time-off").then((r) => r.data.data);
}

// ── Late informs: telling the office in advance ─────────────────────────────

export interface LateInform {
  id: number;
  userId: number;
  informDate: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
  user?: { id: number; name: string; employeeCode: string | null; profilePhotoUrl: string | null; hub: { name: string } | null };
}

export function getMyLateInforms() {
  return apiClient.get<{ data: LateInform[] }>("/hra/me/late-informs").then((r) => r.data.data);
}

/** Today, or a later day ("YYYY-MM-DD"), with a reason. */
export function createMyLateInform(input: { date: string; reason: string }) {
  return apiClient.post<{ data: LateInform }>("/hra/me/late-informs", input).then((r) => r.data.data);
}

export function cancelMyLateInform(id: number) {
  return apiClient.patch(`/hra/me/late-informs/${id}/cancel`).then(() => undefined);
}

export function listLateInforms(status: LateInform["status"] | "ALL" = "PENDING") {
  return apiClient.get<{ data: LateInform[] }>("/hra/late-informs", { params: { status } }).then((r) => r.data.data);
}

export function reviewLateInform(id: number, decision: "APPROVE" | "REJECT", note?: string) {
  return apiClient.patch(`/hra/late-informs/${id}/review`, { decision, note }).then(() => undefined);
}
