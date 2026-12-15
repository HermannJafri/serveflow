import apiClient from "@/services/api/client";
import type { ApiResponse } from "@/types";
import type { Employee, EmployeeCity, EmployeeHub, EmployeeList, EmployeeListParams, RoleDefinition } from "../types";

// Pickers assign someone to a place that is open for business, so only places
// that are on are offered. A staff member already sitting on a city or hub that
// was later switched off keeps it — that is handled where the value is shown.
export async function listEmployeeCities(): Promise<EmployeeCity[]> {
  const response = await apiClient.get<ApiResponse<EmployeeCity[]>>("/geography/cities", {
    params: { active: "true" },
  });

  return response.data.data!;
}

export async function listEmployeeHubs(): Promise<EmployeeHub[]> {
  const response = await apiClient.get<ApiResponse<EmployeeHub[]>>("/geography/hubs", {
    params: { active: "true" },
  });

  return response.data.data!;
}

export async function listEmployees(params: EmployeeListParams): Promise<EmployeeList> {
  const response = await apiClient.get<ApiResponse<EmployeeList>>("/employees", { params });

  return response.data.data!;
}

/** One employee, with the documents they uploaded at verification. */
export async function getEmployee(id: number): Promise<Employee> {
  const response = await apiClient.get<ApiResponse<Employee>>(`/employees/${id}`);

  return response.data.data!;
}

export function createEmployee(payload: object) {
  return apiClient.post("/employees", payload);
}

export async function uploadEmployeeDocument(
  file: File,
  scope: "profile-photo" | "pan-card" | "aadhaar-card",
): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("scope", scope);
  const response = await apiClient.post<ApiResponse<{ fileUrl: string }>>(
    "/employees/upload-document",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data.data!.fileUrl;
}

export function updateEmployee(id: number, payload: object) {
  return apiClient.put(`/employees/${id}`, payload);
}

export function toggleEmployee(id: number) {
  return apiClient.patch(`/employees/${id}/toggle`);
}

/** Lets this employee mark attendance without being at their hub. */
export function setEmployeeCheckInAnywhere(id: number, allowed: boolean) {
  return apiClient.patch(`/employees/${id}/check-in-anywhere`, { allowed });
}

export function resetEmployeePassword(id: number, newPassword: string) {
  return apiClient.post(`/employees/${id}/reset-password`, { newPassword });
}

export async function listRoles(): Promise<RoleDefinition[]> {
  const response = await apiClient.get<ApiResponse<RoleDefinition[]>>("/roles");

  return response.data.data!;
}

export function createRole(payload: { name: string; description?: string }) {
  return apiClient.post("/roles", payload);
}

export function updateRole(name: string, payload: { description?: string | null }) {
  return apiClient.put(`/roles/${encodeURIComponent(name)}`, payload);
}

export function deleteRole(name: string) {
  return apiClient.delete(`/roles/${encodeURIComponent(name)}`);
}
