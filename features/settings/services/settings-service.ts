import apiClient from "@/services/api/client";

export type SettingType = "STRING" | "JSON" | "NUMBER" | "BOOLEAN";

export interface AppSettingRow {
  key:         string;
  value:       string;
  type:        SettingType;
  category:    string;
  label:       string;
  isPublic:    boolean;
  updatedAt:   string;
  parsedValue: unknown;
}

export function listSettings(): Promise<AppSettingRow[]> {
  return apiClient.get<{ data: AppSettingRow[] }>("/settings").then((r) => r.data.data);
}

export function saveSettings(updates: { key: string; value: string }[]): Promise<AppSettingRow[]> {
  return apiClient.put<{ data: AppSettingRow[] }>("/settings", { updates }).then((r) => r.data.data);
}

export async function uploadSettingsImage(file: File, scope = "settings/customer-app"): Promise<string> {
  const formData = new FormData();
  formData.append("image", file);
  formData.append("scope", scope);
  const response = await apiClient.post<{ data: { imageUrl: string } }>(
    "/settings/upload-image",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data.data.imageUrl;
}

export async function uploadSettingsMedia(
  file: File,
  scope = "settings/customer-app",
): Promise<{ mediaUrl: string; imageUrl?: string; videoUrl?: string; mediaType: "IMAGE" | "VIDEO" }> {
  const formData = new FormData();
  formData.append("media", file);
  formData.append("scope", scope);
  const response = await apiClient.post<{
    data: {
      mediaUrl: string;
      imageUrl?: string;
      videoUrl?: string;
      mediaType: "IMAGE" | "VIDEO";
    };
  }>("/settings/upload-media", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data.data;
}
