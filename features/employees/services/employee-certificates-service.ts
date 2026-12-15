import apiClient from "@/services/api/client";
import type { ApiResponse } from "@/types";

/** A certificate HR has given an employee. */
export interface EmployeeCertificate {
  id: number;
  title: string;
  description: string | null;
  fileUrl: string;
  fileType: "IMAGE" | "PDF";
  issuedDate: string | null;
  validUntil: string | null;
  createdAt: string;
}

export async function listEmployeeCertificates(employeeId: number): Promise<EmployeeCertificate[]> {
  const response = await apiClient.get<ApiResponse<EmployeeCertificate[]>>(`/employees/${employeeId}/certificates`);
  return response.data.data ?? [];
}

export function uploadEmployeeCertificate(
  employeeId: number,
  input: { file: File; title: string; description?: string; issuedDate?: string; validUntil?: string },
) {
  const form = new FormData();
  form.append("file", input.file);
  form.append("title", input.title);
  if (input.description) form.append("description", input.description);
  if (input.issuedDate) form.append("issuedDate", input.issuedDate);
  if (input.validUntil) form.append("validUntil", input.validUntil);
  return apiClient.post(`/employees/${employeeId}/certificates`, form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

export function deleteEmployeeCertificate(employeeId: number, certificateId: number) {
  return apiClient.delete(`/employees/${employeeId}/certificates/${certificateId}`);
}

/** The signed-in employee's own certificates. */
export async function listMyCertificates(): Promise<EmployeeCertificate[]> {
  const response = await apiClient.get<ApiResponse<EmployeeCertificate[]>>("/hra/me/certificates");
  return response.data.data ?? [];
}
