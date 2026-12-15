import apiClient from "@/services/api/client";

export type AccessNodeKind = "module" | "page" | "tab" | "action" | "widget";

/** One entry in the access catalogue: a screen, tab, action or Home block. */
export interface AccessNode {
  key: string;
  label: string;
  kind: AccessNodeKind;
  parentKey?: string;
  description?: string;
  route?: string;
  /** Money, personal data, or destructive. */
  sensitive?: boolean;
  /** Stored when granted. Containers (screens with tabs) are opened through their children. */
  grantable: boolean;
}

export interface AccessScope {
  all: boolean;
  stateIds: number[];
  cityIds: number[];
  hubIds: number[];
}

/** What the signed-in person can open, do, and see. */
export interface AccessMe {
  userId: number;
  role: string;
  isSuperAdmin: boolean;
  /** Granted actions, widgets, tabs and single screens. */
  permissions: string[];
  /** Every key they can reach, screens with tabs and sidebar groups included. */
  visible: string[];
  scope: AccessScope;
}

export interface AccessRole {
  name: string;
  description: string | null;
  isSystem: boolean;
  /** SUPER_ADMIN: holds everything, cannot be edited or deleted. */
  locked: boolean;
  permissions: string[];
  activeUsers: number;
  inactiveUsers: number;
  updatedAt: string;
}

interface NamedRef {
  id: number;
  name: string;
}

export interface AccessUserSummary {
  id: number;
  name: string;
  username: string;
  employeeCode: string | null;
  profilePhotoUrl: string | null;
  designation: string | null;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  scope: { all: boolean; states: NamedRef[]; cities: NamedRef[]; hubs: NamedRef[] };
  overrides: { allow: string[]; deny: string[] };
}

export interface AccessUserDetail extends AccessUserSummary {
  rolePermissions: string[];
  effective: string[];
}

export interface AccessUserUpdate {
  role?: string;
  scope?: AccessScope;
  overrides?: { allow: string[]; deny: string[] };
}

export interface GeoHub {
  id: number;
  name: string;
  isActive: boolean;
}

export interface GeoCity {
  id: number;
  name: string;
  isActive: boolean;
  hubs: GeoHub[];
}

export interface GeoState {
  id: number;
  name: string;
  code: string;
  isActive: boolean;
  cities: GeoCity[];
}

export interface AccessAuditRow {
  id: number;
  targetType: string;
  targetKey: string;
  action: string;
  summary: string;
  details: { added?: string[]; removed?: string[]; overrides?: { allow?: string[]; deny?: string[] } } | null;
  createdAt: string;
  actor: { id: number; name: string; username: string } | null;
}

export interface AccessAuditPage {
  rows: AccessAuditRow[];
  total: number;
  page: number;
  limit: number;
}

type Envelope<T> = { data: T };

export const getMyAccess = () =>
  apiClient.get<Envelope<AccessMe>>("/access/me").then((r) => r.data.data);

export const getAccessCatalog = () =>
  apiClient.get<Envelope<AccessNode[]>>("/access/catalog").then((r) => r.data.data);

export const listAccessRoles = () =>
  apiClient.get<Envelope<AccessRole[]>>("/access/roles").then((r) => r.data.data);

export const createAccessRole = (payload: { name: string; description?: string; copyFrom?: string }) =>
  apiClient.post<Envelope<AccessRole>>("/access/roles", payload).then((r) => r.data.data);

export const updateAccessRole = (name: string, payload: { description?: string | null; permissions?: string[] }) =>
  apiClient.put<Envelope<AccessRole>>(`/access/roles/${encodeURIComponent(name)}`, payload).then((r) => r.data.data);

/** A custom role under a new name; the people on it move with it. */
export const renameAccessRole = (name: string, newName: string) =>
  apiClient
    .post<Envelope<AccessRole>>(`/access/roles/${encodeURIComponent(name)}/rename`, { name: newName })
    .then((r) => r.data.data);

export const deleteAccessRole = (name: string) =>
  apiClient.delete(`/access/roles/${encodeURIComponent(name)}`).then(() => undefined);

export const listAccessUsers = (params: { search?: string; role?: string; status?: string }) =>
  apiClient.get<Envelope<AccessUserSummary[]>>("/access/users", { params }).then((r) => r.data.data);

export const getAccessUser = (id: number) =>
  apiClient.get<Envelope<AccessUserDetail>>(`/access/users/${id}`).then((r) => r.data.data);

export const updateAccessUser = (id: number, payload: AccessUserUpdate) =>
  apiClient.put<Envelope<AccessUserDetail>>(`/access/users/${id}`, payload).then((r) => r.data.data);

export const listAccessAudit = (params: { page?: number; limit?: number; targetType?: string; targetKey?: string }) =>
  apiClient.get<Envelope<AccessAuditPage>>("/access/audit", { params }).then((r) => r.data.data);

export const getAccessGeography = () =>
  apiClient.get<Envelope<GeoState[]>>("/access/geography").then((r) => r.data.data);
