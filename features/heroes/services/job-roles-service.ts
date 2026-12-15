import apiClient from "@/services/api/client";
import type { JobRole } from "../types";

export function listJobRoles(): Promise<JobRole[]> {
  return apiClient.get<{ data: JobRole[] }>("/job-roles").then((r) => r.data.data);
}

/** Job roles that are on — for pickers. The Job Roles screen lists all. */
export function listActiveJobRoles(): Promise<JobRole[]> {
  return apiClient.get<{ data: JobRole[] }>("/job-roles", { params: { active: "true" } }).then((r) => r.data.data);
}

export function createJobRole(payload: { name: string; sortOrder?: number }): Promise<JobRole> {
  return apiClient.post<{ data: JobRole }>("/job-roles", payload).then((r) => r.data.data);
}

export function updateJobRole(
  id: number,
  payload: { name?: string; sortOrder?: number; isActive?: boolean }
): Promise<JobRole> {
  return apiClient.put<{ data: JobRole }>(`/job-roles/${id}`, payload).then((r) => r.data.data);
}

export function deleteJobRole(id: number): Promise<void> {
  return apiClient.delete(`/job-roles/${id}`).then(() => undefined);
}
