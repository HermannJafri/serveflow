import apiClient from "@/services/api/client";
import { shrinkImage } from "@/lib/utils/shrink-image";
import type { LoginResponse } from "@/types";

interface LoginPayload {
  username: string;
  password: string;
  selfie?: Blob | null;
  latitude?: number | null;
  longitude?: number | null;
}

export async function loginToDashboard(payload: LoginPayload): Promise<LoginResponse> {
  const fd = new FormData();
  fd.append("username", payload.username);
  fd.append("password", payload.password);
  if (payload.selfie)  fd.append("selfie",    payload.selfie, "login-selfie.jpg");
  if (payload.latitude  != null) fd.append("latitude",  String(payload.latitude));
  if (payload.longitude != null) fd.append("longitude", String(payload.longitude));

  const response = await apiClient.post<{ data: LoginResponse }>(
    "/auth/dashboard/login",
    fd,
    { headers: { "Content-Type": "multipart/form-data" } },
  );

  return response.data.data;
}

export async function setOwnPassword(newPassword: string): Promise<void> {
  await apiClient.patch("/auth/dashboard/me/password", { newPassword });
}

export interface OwnProfile {
  id: number;
  alternatePhone: string | null;
  profilePhotoUrl: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  panCardUrl: string | null;
  aadhaarCardUrl: string | null;
  profileComplete: boolean;
}

export async function getMe(): Promise<OwnProfile> {
  const response = await apiClient.get<{ data: OwnProfile }>("/auth/dashboard/me");
  return response.data.data;
}

export async function updateOwnProfile(payload: {
  alternatePhone?: string | null;
  profilePhotoUrl?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  panCardUrl?: string | null;
  aadhaarCardUrl?: string | null;
}): Promise<OwnProfile> {
  const response = await apiClient.patch<{ data: OwnProfile }>("/auth/dashboard/me/profile", payload);
  return response.data.data;
}

export async function uploadOwnDocument(
  file: File,
  scope: "profile-photo" | "pan-card" | "aadhaar-card",
): Promise<string> {
  const formData = new FormData();
  // This route caps files at 5MB; a phone photo is often bigger.
  formData.append("file", await shrinkImage(file));
  formData.append("scope", scope);
  const response = await apiClient.post<{ data: { fileUrl: string } }>(
    "/auth/dashboard/me/upload-document",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data.data.fileUrl;
}
