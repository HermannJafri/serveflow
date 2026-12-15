// Built-in roles plus the custom RoleDefinition rows created for imported
// legacy employees (schema-completion-plan.md §C) — DashboardUser.role is a
// free string backend-side, matched against RoleDefinition.name; this union
// covers every role name actually in use today, not every value the field
// could theoretically hold.
export type Role =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "HR"
  | "OPERATIONS"
  | "AREA_MANAGER"
  | "SUPERVISOR"
  | "TELE_SALES_EXECUTIVE";

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  role: Role;
  hubId?: number | null;
  mustResetPassword?: boolean;
  /**
   * Whether an admin has checked this person's documents. Signing in always
   * works; anything other than VERIFIED sends them to /verification and the
   * backend refuses every other route, so this only decides which screen they
   * land on — it is not the enforcement.
   */
  verificationStatus?: "INCOMPLETE" | "PENDING_APPROVAL" | "VERIFIED" | "REJECTED";
}

export interface AttendanceCaptureResult {
  marked: boolean;
  reason?: "no_hub_assigned" | "no_location" | "outside_hub_radius" | "error";
  hubName?: string;
  distanceMeters?: number | null;
  status?: string;
  alreadyCheckedIn?: boolean;
}

export interface LoginResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  attendance?: AttendanceCaptureResult;
}
