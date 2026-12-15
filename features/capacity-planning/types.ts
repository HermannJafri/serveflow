// ── Custom Capacity Groups (new system) ──────────────────────────────────────

export interface CapacityGroupService {
  service: {
    id: number;
    name: string;
    duration: number | null;
    workerCount: number | null;
    serviceGroup: { id: number; name: string } | null;
  };
}

export interface CapacityGroupScheduleEntry {
  workSchedule: CapacityWorkSchedule;
  /** Services this shift sells. Empty or missing: every service in the group. */
  services?: Array<{ serviceId: number }>;
}

export interface CapacityGroup {
  id: number;
  hubId: number;
  name: string;
  isActive: boolean;
  createdAt: string;
  hub: { id: number; name: string };
  services: CapacityGroupService[];
  schedules: CapacityGroupScheduleEntry[];
}

export interface CapacityGroupDaily {
  id: number;
  groupId: number;
  capacityDate: string;
  workScheduleId: number;
  heroCount: number;
  notes: string | null;
  workSchedule: {
    id: number;
    name: string;
    shiftStart: string;
    shiftEnd: string;
    scheduleColor: string | null;
  };
}

export interface CapacityWorkSchedule {
  id: number;
  name: string;
  scope: string;
  stateId?: number | null;
  hubId: number | null;
  shiftStart: string;
  shiftEnd: string;
  scheduleColor: string | null;
}

export interface CapacityGroupOptions {
  hubs: Array<{
    id: number;
    name: string;
    city: { id: number; name: string; state: { id: number; name: string } };
  }>;
  services: Array<{
    id: number;
    name: string;
    duration: number | null;
    workerCount: number | null;
    serviceGroup: { id: number; name: string } | null;
    category: { id: number; name: string } | null;
  }>;
  workSchedules: CapacityWorkSchedule[];
}

// ── Legacy (kept for existing old capacity plan API if needed) ────────────────

export type CapacityPlanStatus = "DRAFT" | "PUBLISHED" | "LOCKED";
export type CapacityShiftType = "MORNING" | "GENERAL";

export interface CapacityPlan {
  id: number;
  serviceGroupId: number;
  hubId: number;
  planDate: string;
  status: CapacityPlanStatus;
  version: number;
  notes: string | null;
}

export interface CapacityOptions {
  hubs: Array<{ id: number; name: string; cityId: number; city: { id: number; name: string } }>;
  groups: Array<{ id: number; name: string; slug: string }>;
  services: Array<{
    id: number;
    name: string;
    serviceGroupId: number;
    duration: number | null;
    workerCount: number | null;
    variants: Array<{ id: number; name: string; durationMinutes: number }>;
  }>;
}

// ── Daily Capacity (old service-group-based) ─────────────────────────────────
export interface DailyCapacity {
  id: number;
  capacityDate: string;
  serviceGroupId: number;
  hubId: number;
  heroCount: number;
  notes: string | null;
  serviceGroup: { id: number; name: string };
  setBy: { id: number; name: string; username: string };
}

export interface DailyCapacityOptions {
  hubs: Array<{
    id: number;
    name: string;
    city: { id: number; name: string; state: { id: number; name: string } };
  }>;
  serviceGroups: Array<{ id: number; name: string }>;
}

export interface UpsertDailyCapacityPayload {
  hubId: number;
  serviceGroupId: number;
  capacityDate: string;
  heroCount: number;
  notes?: string;
}

export interface LegacyConflictResult {
  conflicts: Array<{ bookingId: number; bookingNo: string; reason: string }>;
  reservationsCreated: number;
}
