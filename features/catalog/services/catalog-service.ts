import apiClient from "@/services/api/client";
import type { ApiResponse } from "@/types";
import type {
  Category,
  CategoryFormValues,
  HubAvailabilityResponse,
  HubAvailabilityUpdateItem,
  Service,
  ServiceFormValues,
  ServiceGroup,
  ServiceGroupFormValues,
  ServiceVariant,
  ServiceVariantFormValues,
  TimeSlot,
  ServiceZone,
} from "../types";

// ── Service Groups ─────────────────────────────────────────────────────────────

export async function listGroups(parentId?: number | null): Promise<ServiceGroup[]> {
  const params: Record<string, string> = {};
  if (parentId === null) params["parentId"] = "null";
  else if (parentId !== undefined) params["parentId"] = String(parentId);
  const response = await apiClient.get<ApiResponse<ServiceGroup[]>>("/catalog/groups", { params });
  return response.data.data!;
}

export function createGroup(payload: ServiceGroupFormValues) {
  return apiClient.post<ApiResponse<ServiceGroup>>("/catalog/groups", payload);
}

export function updateGroup(id: number, payload: ServiceGroupFormValues) {
  return apiClient.put<ApiResponse<ServiceGroup>>(`/catalog/groups/${id}`, payload);
}

export function toggleGroup(id: number) {
  return apiClient.patch(`/catalog/groups/${id}/toggle`);
}

export function deleteGroup(id: number, force = false) {
  return apiClient.delete(`/catalog/groups/${id}`, { params: force ? { force: "true" } : {} });
}

export async function listSlots(): Promise<TimeSlot[]> {
  const response = await apiClient.get<ApiResponse<TimeSlot[]>>("/catalog/slots");

  return response.data.data!;
}

export function createSlot(payload: object) {
  return apiClient.post("/catalog/slots", payload);
}

export function updateSlot(id: number, payload: object) {
  return apiClient.put(`/catalog/slots/${id}`, payload);
}

export function toggleSlot(id: number) {
  return apiClient.patch(`/catalog/slots/${id}/toggle`);
}

export function deleteSlot(id: number) {
  return apiClient.delete(`/catalog/slots/${id}`);
}

export async function listCategories(): Promise<Category[]> {
  const response = await apiClient.get<ApiResponse<Category[]>>("/catalog/categories");

  return response.data.data!;
}

/** Categories that are on — for pickers. The Categories screen lists all. */
export async function listActiveCategories(): Promise<Category[]> {
  const response = await apiClient.get<ApiResponse<Category[]>>("/catalog/categories", { params: { active: "true" } });
  return response.data.data!;
}

export function createCategory(payload: CategoryFormValues) {
  return apiClient.post("/catalog/categories", payload);
}

export function updateCategory(id: number, payload: CategoryFormValues) {
  return apiClient.put(`/catalog/categories/${id}`, payload);
}

export function toggleCategory(id: number) {
  return apiClient.patch(`/catalog/categories/${id}/toggle`);
}

/** What a merge would move, or did move. */
export interface MergeCategoriesResult {
  dryRun: boolean;
  source: { id: number; name: string };
  target: { id: number; name: string };
  services: number;
  bookings: number;
  trainingVideos: number;
  shopProducts: number;
  renamedSlugs: { serviceId: number; name: string; from: string; to: string }[];
}

/**
 * Folds one category into another and removes the empty one.
 *
 * With dryRun it only reports what would move, so the counts can be shown
 * before anybody agrees to it.
 */
export function mergeCategory(
  id: number,
  intoCategoryId: number,
  dryRun = false,
): Promise<MergeCategoriesResult> {
  return apiClient
    .post<ApiResponse<MergeCategoriesResult>>(`/catalog/categories/${id}/merge`, { intoCategoryId, dryRun })
    .then((r) => r.data.data!);
}

export function deleteCategory(id: number) {
  return apiClient.delete(`/catalog/categories/${id}`);
}

export async function listServices(options?: {
  categoryId?: number;
  serviceGroupId?: number;
  limit?: number;
  /** "true": only services that are on, for pickers. */
  active?: "true";
}): Promise<Service[]> {
  const response = await apiClient.get<ApiResponse<{ services: Service[] }>>("/catalog/services", {
    params: { limit: 200, ...options },
  });
  return response.data.data!.services;
}

export function createService(payload: ServiceFormValues) {
  return apiClient.post("/catalog/services", payload);
}

export function updateService(id: number, payload: ServiceFormValues) {
  return apiClient.put(`/catalog/services/${id}`, payload);
}

export function toggleService(id: number) {
  return apiClient.patch(`/catalog/services/${id}/toggle`);
}

export function deleteService(id: number) {
  return apiClient.delete(`/catalog/services/${id}`);
}

export async function listVariants(serviceId: number): Promise<ServiceVariant[]> {
  const response = await apiClient.get<ApiResponse<ServiceVariant[]>>("/catalog/variants", {
    params: { serviceId },
  });
  return response.data.data!;
}

export function createVariant(payload: ServiceVariantFormValues) {
  return apiClient.post("/catalog/variants", payload);
}

export function updateVariant(id: number, payload: ServiceVariantFormValues) {
  return apiClient.put(`/catalog/variants/${id}`, payload);
}

export function toggleVariant(id: number) {
  return apiClient.patch(`/catalog/variants/${id}/toggle`);
}

export function deleteVariant(id: number) {
  return apiClient.delete(`/catalog/variants/${id}`);
}

export async function getHubAvailability(hubId: number): Promise<HubAvailabilityResponse> {
  const response = await apiClient.get<ApiResponse<HubAvailabilityResponse>>("/catalog/hub-availability", {
    params: { hubId },
  });
  return response.data.data!;
}

export function updateHubAvailability(hubId: number, items: HubAvailabilityUpdateItem[]) {
  return apiClient.put<ApiResponse<HubAvailabilityResponse>>(`/catalog/hub-availability/${hubId}`, { items });
}

export function bulkDeleteGroups(ids: number[]) {
  return apiClient.post("/catalog/groups/bulk-delete", { ids });
}

export async function uploadCatalogImage(file: File, folder: string): Promise<string> {
  const formData = new FormData();
  formData.append("image", file);
  formData.append("folder", folder);
  const response = await apiClient.post<ApiResponse<{ imageUrl: string }>>(
    "/catalog/upload-image",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data.data!.imageUrl;
}

export async function uploadCatalogAudio(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("audio", file);
  const response = await apiClient.post<ApiResponse<{ audioUrl: string }>>(
    "/catalog/upload-audio",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return response.data.data!.audioUrl;
}

// ── Service group zones ────────────────────────────────────────────────────────

export async function listGroupZones(groupId: number): Promise<ServiceZone[]> {
  const response = await apiClient.get<ApiResponse<ServiceZone[]>>(`/catalog/groups/${groupId}/zones`);
  return response.data.data ?? [];
}

/** Replaces the group's zones with these (ids kept for edits; missing ones removed). */
export async function saveGroupZones(
  groupId: number,
  zones: Array<{
    id?: number; name: string; latitude: number; longitude: number; radiusMeters: number; isActive: boolean; heroIds: number[];
    areas?: { latitude: number; longitude: number; radiusMeters: number }[];
  }>,
): Promise<ServiceZone[]> {
  const response = await apiClient.put<ApiResponse<ServiceZone[]>>(`/catalog/groups/${groupId}/zones`, { zones });
  return response.data.data ?? [];
}

export interface ZoneHeroOption {
  id: number;
  name: string | null;
  phone: string;
  hub: { id: number; name: string } | null;
  city: { id: number; name: string } | null;
}

/** Verified, active heroes a zone can be given (served by the catalogue). */
export async function listZoneHeroOptions(): Promise<ZoneHeroOption[]> {
  const response = await apiClient.get<ApiResponse<ZoneHeroOption[]>>("/catalog/zone-heroes");
  return response.data.data ?? [];
}
