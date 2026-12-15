import apiClient from "@/services/api/client";
import type { ApiResponse } from "@/types";
import type {
  CapacityGroup,
  CapacityGroupDaily,
  CapacityGroupOptions,
} from "../types";

// ── Custom Capacity Groups ────────────────────────────────────────────────────

export async function getCapacityGroupOptions(): Promise<CapacityGroupOptions> {
  const r = await apiClient.get<ApiResponse<CapacityGroupOptions>>("/capacity-groups/options");
  return r.data.data!;
}

export async function listCapacityGroups(hubId: number): Promise<CapacityGroup[]> {
  const r = await apiClient.get<ApiResponse<CapacityGroup[]>>("/capacity-groups", {
    params: { hubId },
  });
  return r.data.data!;
}

export interface CapacityGroupShiftInput {
  workScheduleId: number;
  serviceIds: number[];
}

export async function createCapacityGroup(payload: {
  hubId: number;
  name: string;
  serviceIds: number[];
  shiftIds: number[];
  /** Each shift with the group services it sells; empty sells all of them. */
  shifts?: CapacityGroupShiftInput[];
}): Promise<CapacityGroup> {
  const r = await apiClient.post<ApiResponse<CapacityGroup>>("/capacity-groups", payload);
  return r.data.data!;
}

export async function updateCapacityGroup(
  id: number,
  payload: { name?: string; serviceIds?: number[]; shiftIds?: number[]; shifts?: CapacityGroupShiftInput[] },
): Promise<CapacityGroup> {
  const r = await apiClient.put<ApiResponse<CapacityGroup>>(`/capacity-groups/${id}`, payload);
  return r.data.data!;
}

export async function deleteCapacityGroup(id: number): Promise<void> {
  await apiClient.delete(`/capacity-groups/${id}`);
}

/**
 * The week's planned counts, plus what today actually turned into.
 *
 * `liveToday` is keyed by work schedule and holds the heroes punched in on it
 * right now. A schedule is absent until its shift has started (plus the
 * configured grace), which is how the grid knows to go on showing the plan.
 */
export interface CapacityGroupDailyResponse {
  daily: CapacityGroupDaily[];
  liveToday: Record<string, number>;
  /** Days already over: date → schedule id → heroes who actually punched in. */
  attendedByDate: Record<string, Record<string, number>>;
  /** The date liveToday describes, or null when the range does not include it. */
  liveDate: string | null;
}

export async function listCapacityGroupDaily(
  hubId: number,
  fromDate: string,
  toDate: string,
): Promise<CapacityGroupDailyResponse> {
  const r = await apiClient.get<ApiResponse<CapacityGroupDailyResponse | CapacityGroupDaily[]>>(
    "/capacity-groups/daily",
    { params: { hubId, fromDate, toDate } },
  );
  const data = r.data.data;

  // This endpoint used to answer with the rows themselves and now answers with
  // them under `daily`, alongside today's live counts. The two deploy
  // separately, and reading only the new shape emptied the whole grid against
  // a backend that had not caught up — every cell showed "—" and nothing could
  // be planned. Both shapes are read, so neither order of deploying breaks it.
  if (Array.isArray(data)) return { daily: data, liveToday: {}, liveDate: null, attendedByDate: {} };
  return {
    daily: data?.daily ?? [],
    liveToday: data?.liveToday ?? {},
    liveDate: data?.liveDate ?? null,
    attendedByDate: data?.attendedByDate ?? {},
  };
}

export async function upsertCapacityGroupDaily(
  groupId: number,
  payload: { capacityDate: string; workScheduleId: number; heroCount: number; notes?: string },
): Promise<CapacityGroupDaily> {
  const r = await apiClient.post<ApiResponse<CapacityGroupDaily>>(
    `/capacity-groups/${groupId}/daily`,
    payload,
  );
  return r.data.data!;
}

// ── Service group zones ───────────────────────────────────────────────────────

export interface CapacityZone {
  id: number;
  name: string;
  radiusMeters: number;
  serviceGroup: { id: number; name: string };
  /** Heroes assigned to the zone in Services → the group's zones. */
  heroCount: number;
  /** Circles beyond the zone's own. */
  extraCircles?: number;
  /** The zone group's services this capacity group sells. */
  serviceIds?: number[];
}

export interface ZoneDailyResponse {
  zones: CapacityZone[];
  /** Counts typed for a zone, date and shift. Absent: every eligible hero of the zone. */
  counts: { zoneId: number; date: string; workScheduleId: number; heroCount: number }[];
}

/** The zones of the service groups this capacity group sells, with their typed counts. */
export async function listZoneDaily(groupId: number, from: string, to: string): Promise<ZoneDailyResponse> {
  const r = await apiClient.get<ApiResponse<ZoneDailyResponse>>("/capacity-groups/zone-daily", {
    params: { groupId, from, to },
  });
  return r.data.data ?? { zones: [], counts: [] };
}

/** Sets a zone's count for one date and shift; null clears it back to every eligible hero. */
export async function setZoneDaily(payload: { zoneId: number; date: string; workScheduleId: number; heroCount: number | null }) {
  await apiClient.post("/capacity-groups/zone-daily", payload);
}
