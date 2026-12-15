import apiClient from "@/services/api/client";

export type OperationalScope = "GLOBAL" | "STATE" | "HUB";

/** Who a work schedule is for. Staff shifts are office hours only. */
export type WorkScheduleAudience = "HERO" | "STAFF";

export interface OperationalValues {
  shiftStart: string;
  shiftEnd: string;
  weeklyOffs: string[];
  lunchDurationMinutes: number;
  lunchAllowedFromTime: string;
  lunchAllowedToTime: string;
}

export interface WorkScheduleValues {
  shiftStart: string;
  shiftEnd: string;
  weeklyOffs?: string[];
}

export interface LunchBreakValues {
  lunchDurationMinutes: number;
  lunchAllowedFromTime: string;
  lunchAllowedToTime: string;
}

export interface OperationalScopeInfo {
  scope: OperationalScope;
  scopeKey: string;
  stateId: number | null;
  hubId: number | null;
  label: string;
}

export interface OperationalSettingsResponse {
  selected: OperationalScopeInfo;
  source: OperationalScopeInfo;
  hasOverride: boolean;
  values: OperationalValues;
  scheduleColor?: string;
}

export interface OperationalSettingsParams {
  scope: OperationalScope;
  stateId?: number;
  hubId?: number;
}

export interface SchedulePerson {
  id: number;
  kind: "HERO" | "EMPLOYEE";
  name: string;
  subtitle: string;
  hubName: string | null;
}

export interface WorkScheduleCard {
  id: string;
  kind: "DEFAULT" | "CUSTOM";
  scheduleId?: number;
  scope: OperationalScope;
  scopeKey: string;
  stateId: number | null;
  hubId: number | null;
  name: string;
  label: string;
  color: string;
  hasOverride: boolean;
  /** Absent on lunch-break cards, which are not shifts. */
  audience?: WorkScheduleAudience;
  bookingEnabled: boolean;
  /** The shift's late rule: on/off, minutes after the start (null is 15), free late days a month (staff; null is 5). */
  lateRuleEnabled?: boolean;
  lateCutoffMinutes?: number | null;
  lateFreeDaysPerMonth?: number | null;
  /**
   * The shift's day rules, in hours worked; null is blank. Hero shift: blank
   * uses the shift itself. Staff shift: blank full is no hour rule, blank half
   * is half of full, and the punch-out window (staff only) is 2 hours.
   */
  fullDayMinHours?: number | null;
  halfDayMinHours?: number | null;
  punchOutGraceHours?: number | null;
  values: OperationalValues;
  hubsCovered: number;
  assignedHeroIds: number[];
  assignedEmployeeIds: number[];
  /** Services this shift covers. Empty means every service. */
  serviceIds: number[];
  services: Array<{ id: number; name: string }>;
  people: {
    total: number;
    heroes: number;
    employees: number;
    names: string[];
    list: SchedulePerson[];
  };
}

export interface WorkScheduleListResponse {
  schedules: WorkScheduleCard[];
  totals: {
    schedules: number;
    stateOverrides: number;
    hubOverrides: number;
    customSchedules?: number;
    heroShifts?: number;
    staffShifts?: number;
    people: number;
  };
}

/**
 * What booking slots do inside a lunch rule's window: sold as usual, hidden,
 * or sold with a fixed surge that goes to the heroes on the job.
 */
export type LunchSlotMode = "NORMAL" | "HIDE" | "SURGE";

export interface LunchSlotPolicy {
  mode: LunchSlotMode;
  surgeAmount: number;
}

export type LunchBreakCard = WorkScheduleCard & { slotPolicy?: LunchSlotPolicy };

export interface LunchBreakListResponse {
  breaks: LunchBreakCard[];
  totals: {
    breaks: number;
    stateOverrides: number;
    hubOverrides: number;
    people: number;
  };
}

export function getOperationalSettings(params: OperationalSettingsParams): Promise<OperationalSettingsResponse> {
  return apiClient
    .get<{ data: OperationalSettingsResponse }>("/settings/operational", { params })
    .then((response) => response.data.data);
}

export function saveOperationalSettings(
  params: OperationalSettingsParams,
  values: OperationalValues,
  scheduleColor?: string | null,
): Promise<OperationalSettingsResponse> {
  return apiClient
    .put<{ data: OperationalSettingsResponse }>("/settings/operational", { ...params, values, scheduleColor })
    .then((response) => response.data.data);
}

export function listWorkSchedules(): Promise<WorkScheduleListResponse> {
  return apiClient
    .get<{ data: WorkScheduleListResponse }>("/settings/operational/schedules")
    .then((response) => response.data.data);
}

export function saveWorkSchedule(
  params: OperationalSettingsParams,
  values: WorkScheduleValues,
  scheduleColor?: string | null,
): Promise<OperationalSettingsResponse> {
  return apiClient
    .put<{ data: OperationalSettingsResponse }>("/settings/operational/schedules", { ...params, values, scheduleColor })
    .then((response) => response.data.data);
}

export interface CustomWorkSchedulePayload extends OperationalSettingsParams {
  audience?: WorkScheduleAudience;
  name?: string;
  values: WorkScheduleValues;
  scheduleColor?: string | null;
  bookingEnabled?: boolean;
  lateRuleEnabled?: boolean;
  lateCutoffMinutes?: number | null;
  lateFreeDaysPerMonth?: number | null;
  fullDayMinHours?: number | null;
  halfDayMinHours?: number | null;
  punchOutGraceHours?: number | null;
  assignedHeroIds?: number[];
  assignedEmployeeIds?: number[];
  /** Empty means no restriction — the shift covers every service. */
  serviceIds?: number[];
}

export function createCustomWorkSchedule(payload: CustomWorkSchedulePayload): Promise<WorkScheduleListResponse> {
  return apiClient
    .post<{ data: WorkScheduleListResponse }>("/settings/operational/schedules/custom", payload)
    .then((response) => response.data.data);
}

export function updateCustomWorkSchedule(id: number, payload: CustomWorkSchedulePayload): Promise<WorkScheduleListResponse> {
  return apiClient
    .put<{ data: WorkScheduleListResponse }>(`/settings/operational/schedules/custom/${id}`, payload)
    .then((response) => response.data.data);
}

export function deleteCustomWorkSchedule(id: number): Promise<WorkScheduleListResponse> {
  return apiClient
    .delete<{ data: WorkScheduleListResponse }>(`/settings/operational/schedules/custom/${id}`)
    .then((response) => response.data.data);
}

export function deleteWorkSchedule(scopeKey: string): Promise<WorkScheduleListResponse> {
  return apiClient
    .delete<{ data: WorkScheduleListResponse }>(`/settings/operational/schedules/${encodeURIComponent(scopeKey)}`)
    .then((response) => response.data.data);
}

export function listLunchBreaks(): Promise<LunchBreakListResponse> {
  return apiClient
    .get<{ data: LunchBreakListResponse }>("/settings/operational/lunch-breaks")
    .then((response) => response.data.data);
}

export function saveLunchBreak(
  params: OperationalSettingsParams,
  values: LunchBreakValues,
  scheduleColor?: string | null,
  assignedHeroIds?: number[],
  assignedEmployeeIds?: number[],
  slotPolicy?: LunchSlotPolicy,
): Promise<OperationalSettingsResponse> {
  return apiClient
    .put<{ data: OperationalSettingsResponse }>("/settings/operational/lunch-breaks", {
      ...params, values, scheduleColor, assignedHeroIds, assignedEmployeeIds, slotPolicy,
    })
    .then((response) => response.data.data);
}

export function deleteLunchBreak(scopeKey: string): Promise<LunchBreakListResponse> {
  return apiClient
    .delete<{ data: LunchBreakListResponse }>(`/settings/operational/lunch-breaks/${encodeURIComponent(scopeKey)}`)
    .then((response) => response.data.data);
}
