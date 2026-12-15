import type { Role } from "@/types";

export const ROLE_COLORS: Record<string, string> = {
  SUPER_ADMIN: "red",
  ADMIN: "orange",
  HR: "blue",
  OPERATIONS: "green",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  SUPER_ADMIN: "Full system access: manage all features, settings, and users",
  ADMIN: "Administrative access: manage employees, heroes, and bookings",
  HR: "Human Resources: manage hero onboarding, documents, and attendance",
  OPERATIONS: "Operations: manage bookings, assignments, and hero tracking",
  // Custom roles created for imported legacy employees
  // (schema-completion-plan.md §C). Permission-checking today only
  // recognizes the 4 built-in roles above, so accounts on these roles
  // currently see the Home page only until that is separately extended —
  // see prompt5-changes.md.
  AREA_MANAGER: "Imported legacy role (Area Manager) — permissions not yet configured",
  SUPERVISOR: "Imported legacy role (Supervisor) — permissions not yet configured",
  TELE_SALES_EXECUTIVE: "Imported legacy role (Tele Sales Executive) — permissions not yet configured",
};

export const CREATABLE_ROLES: Record<Role, Role[]> = {
  SUPER_ADMIN: ["SUPER_ADMIN", "ADMIN", "HR", "OPERATIONS"],
  ADMIN: ["HR", "OPERATIONS"],
  HR: [],
  OPERATIONS: [],
  // Not offered in the standard "create employee" form — these exist only
  // for the legacy admin import (schema-completion-plan.md §C), not as a
  // role a dashboard user should be able to assign going forward yet.
  AREA_MANAGER: [],
  SUPERVISOR: [],
  TELE_SALES_EXECUTIVE: [],
};

export const SYSTEM_ROLES: Role[] = ["SUPER_ADMIN", "ADMIN", "HR", "OPERATIONS"];
