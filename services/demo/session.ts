import type { AuthUser, Role } from "@/types/auth";
import type { AccessMe } from "@/features/access/services/access-service";
import type { Dataset } from "./seed";
import { DemoError, forbidden } from "./errors";

const home = ["home.bookings-trend", "home.pipeline", "home.sources", "home.heroes", "home.leaderboard"];
const dispatch = ["customers.edit", "bookings.create", "bookings.edit", "bookings.cancel"];
const operations = [
  "/hra/hero-performance",
  "/bookings#capacity",
  "/bookings",
  "/bookings#all",
  "/customers",
  "/heroes",
  "/support",
];
const grants: Record<Role, string[]> = {
  SUPER_ADMIN: [],
  ADMIN: [
    "/advances",
    "advances.request",
    "advances.review",
    "/expenses",
    "expenses.review",
    "/cash-collection",
    "cash.verify",
    "heroes.create",
    "heroes.edit",
    ...operations,
    ...home,
    ...dispatch,
    "home.revenue",
    "home.cash",
    "home.customers",
    "/reports",
    "/invoices",
    "/employees",
    "/hra/leaves",
  ],
  OPERATIONS: ["/expenses", "heroes.edit", ...operations, ...home, ...dispatch],
  HR: [
    "/advances",
    "advances.request",
    "/expenses",
    "leave.review",
    "employees.edit",
    "/employees",
    "/hra/leaves",
    "/hra/payroll",
    "home.heroes",
  ],
  AREA_MANAGER: [
    "/advances",
    "advances.request",
    "/expenses",
    "expenses.team",
    "/cash-collection",
    "/invoices",
    "/hra/leaves",
    "/employees",
    "heroes.edit",
    ...operations,
    ...home,
    ...dispatch,
    "home.revenue",
  ],
  SUPERVISOR: [...operations, "home.pipeline", "home.heroes", "bookings.edit"],
  TELE_SALES_EXECUTIVE: [
    "customers.edit",
    "/telecalling",
    "/telesales",
    "/customers",
    "/bookings",
    "/bookings#all",
    "home.pipeline",
    "bookings.create",
  ],
};

export function accessFor(data: Dataset, user: AuthUser): AccessMe {
  const all = ["SUPER_ADMIN", "ADMIN", "OPERATIONS", "HR"].includes(user.role);
  const hub = data.hubs.find((h) => h.id === user.hubId)!;
  const city = data.cities.find((c) => c.id === hub.cityId)!;
  const permissions = grants[user.role];
  return {
    role: user.role,
    userId: user.id,
    isSuperAdmin: user.role === "SUPER_ADMIN",
    visible: ["/", "/my-attendance", "/my-pay", ...permissions.filter((p) => p.startsWith("/"))],
    permissions,
    scope: all
      ? { all, stateIds: [], cityIds: [], hubIds: [] }
      : { all, hubIds: [hub.id], cityIds: [city.id], stateIds: [city.stateId] },
  };
}

export function allowed(access: AccessMe, permission: string) {
  return access.isSuperAdmin || access.permissions.includes(permission);
}

export function authorize(access: AccessMe, permission: string) {
  if (!allowed(access, permission)) forbidden();
}

export function inScope(access: AccessMe, hubId: number) {
  return access.scope.all || access.scope.hubIds.includes(hubId);
}

// A local role selection, never a credential or proof of identity.
export function sessionFor(user: AuthUser, generation: string) {
  return { user, accessToken: `demo:${generation}:${user.id}`, refreshToken: "" };
}

export function currentUser(data: Dataset, generation: string, token: string | null) {
  const user = data.employees.find((e) => e.id <= 9 && sessionFor(e, generation).accessToken === token);
  if (!user?.isActive) throw new DemoError(401, "Choose a demo profile to continue.", "SESSION");
  return user;
}
