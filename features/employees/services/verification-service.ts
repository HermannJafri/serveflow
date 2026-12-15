import apiClient from "@/services/api/client";
import { shrinkImage } from "@/lib/utils/shrink-image";
import type { ApiResponse } from "@/types";
import type {
  EmployeeDocumentType,
  EmployeeVerification,
  EmployeeVerificationDocument,
  EmployeeVerificationOptions,
  EmployeeVerificationQueueRow,
} from "../verification-types";

/**
 * Two audiences, one list of requirements.
 *
 * Everything under `/employees/me/verification` acts on the signed-in person
 * and needs no permission — it is the one place an unverified employee can
 * reach. The rest is the reviewer's side and needs `employees.verify`.
 */

export async function getMyVerification(): Promise<EmployeeVerification> {
  const response = await apiClient.get<ApiResponse<EmployeeVerification>>(
    "/employees/me/verification",
  );
  return response.data.data!;
}

/**
 * Cities and hubs to choose from. Not /geography: that sits behind the
 * verification gate, and whoever is asking here has not been verified yet.
 */
export async function getMyVerificationOptions(): Promise<EmployeeVerificationOptions> {
  const response = await apiClient.get<ApiResponse<EmployeeVerificationOptions>>(
    "/employees/me/verification/options",
  );
  return response.data.data!;
}

export async function saveMyVerification(payload: Record<string, unknown>): Promise<EmployeeVerification> {
  const response = await apiClient.put<ApiResponse<EmployeeVerification>>(
    "/employees/me/verification",
    payload,
  );
  return response.data.data!;
}

export async function uploadMyDocument(input: {
  file: File;
  type: EmployeeDocumentType;
  side: "front" | "back";
  number?: string;
}): Promise<EmployeeVerification> {
  const formData = new FormData();
  formData.append("file", await shrinkImage(input.file));
  formData.append("type", input.type);
  formData.append("side", input.side);
  if (input.number !== undefined) formData.append("number", input.number);
  const response = await apiClient.post<ApiResponse<EmployeeVerification>>(
    "/employees/me/verification/documents",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data.data!;
}

export async function removeMyDocument(input: {
  type: EmployeeDocumentType;
  side: "front" | "back";
}): Promise<EmployeeVerification> {
  const response = await apiClient.delete<ApiResponse<EmployeeVerification>>(
    `/employees/me/verification/documents/${input.type}/${input.side}`,
  );
  return response.data.data!;
}

/** The admin's side, from the Edit drawer: one side of any employee's document. */
export async function uploadEmployeeVerificationDocument(
  employeeId: number,
  input: { file: File; type: EmployeeDocumentType; side: "front" | "back" },
): Promise<EmployeeVerificationDocument[]> {
  const formData = new FormData();
  formData.append("file", await shrinkImage(input.file));
  formData.append("type", input.type);
  formData.append("side", input.side);
  const response = await apiClient.post<ApiResponse<EmployeeVerificationDocument[]>>(
    `/employees/${employeeId}/documents`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data.data!;
}

export async function removeEmployeeVerificationDocument(
  employeeId: number,
  type: EmployeeDocumentType,
  side: "front" | "back",
): Promise<EmployeeVerificationDocument[]> {
  const response = await apiClient.delete<ApiResponse<EmployeeVerificationDocument[]>>(
    `/employees/${employeeId}/documents/${type}/${side}`,
  );
  return response.data.data!;
}

export async function submitMyVerification(): Promise<EmployeeVerification> {
  const response = await apiClient.post<ApiResponse<EmployeeVerification>>(
    "/employees/me/verification/submit",
  );
  return response.data.data!;
}

export async function listVerificationQueue(): Promise<EmployeeVerificationQueueRow[]> {
  const response = await apiClient.get<ApiResponse<EmployeeVerificationQueueRow[]>>(
    "/employees/verification/queue",
  );
  return response.data.data!;
}

export async function getEmployeeVerification(id: number): Promise<EmployeeVerification> {
  const response = await apiClient.get<ApiResponse<EmployeeVerification>>(
    `/employees/${id}/verification`,
  );
  return response.data.data!;
}

export function verifyEmployee(id: number) {
  return apiClient.patch(`/employees/${id}/verification/verify`);
}

export function rejectEmployee(id: number, reason: string) {
  return apiClient.patch(`/employees/${id}/verification/reject`, { reason });
}
