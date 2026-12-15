import apiClient from "@/services/api/client";
import type { ApiResponse } from "@/types";
import type {
  CityFormValues,
  CityRecord,
  HubFormValues,
  HubRecord,
  StateFormValues,
  StateRecord,
} from "../types";

export async function listStates(): Promise<StateRecord[]> {
  const response = await apiClient.get<ApiResponse<StateRecord[]>>("/geography/states");

  return response.data.data!;
}

export function createState(payload: StateFormValues) {
  return apiClient.post("/geography/states", payload);
}

export function updateState(id: number, payload: StateFormValues) {
  return apiClient.put(`/geography/states/${id}`, payload);
}

export function toggleState(id: number) {
  return apiClient.patch(`/geography/states/${id}/toggle`);
}

export async function listCities(stateId?: number): Promise<CityRecord[]> {
  const response = await apiClient.get<ApiResponse<CityRecord[]>>("/geography/cities", {
    params: stateId ? { stateId } : {},
  });

  return response.data.data!;
}

export function createCity(payload: CityFormValues) {
  return apiClient.post("/geography/cities", payload);
}

export function updateCity(id: number, payload: CityFormValues) {
  return apiClient.put(`/geography/cities/${id}`, payload);
}

export function toggleCity(id: number) {
  return apiClient.patch(`/geography/cities/${id}/toggle`);
}

export async function listHubs(cityId?: number): Promise<HubRecord[]> {
  const response = await apiClient.get<ApiResponse<HubRecord[]>>("/geography/hubs", {
    params: cityId ? { cityId } : {},
  });

  return response.data.data!;
}

export function createHub(payload: HubFormValues) {
  return apiClient.post("/geography/hubs", payload);
}

export function updateHub(id: number, payload: HubFormValues) {
  return apiClient.put(`/geography/hubs/${id}`, payload);
}

export function toggleHub(id: number) {
  return apiClient.patch(`/geography/hubs/${id}/toggle`);
}

// ── Active only, for pickers ───────────────────────────────────────────────
// The Geography screen lists everything (so things can be switched back on); a form
// that assigns or creates something offers only what is on.

export async function listActiveStates(): Promise<StateRecord[]> {
  const response = await apiClient.get<ApiResponse<StateRecord[]>>("/geography/states", { params: { active: "true" } });
  return response.data.data!;
}

export async function listActiveCities(stateId?: number): Promise<CityRecord[]> {
  const response = await apiClient.get<ApiResponse<CityRecord[]>>("/geography/cities", {
    params: { ...(stateId ? { stateId } : {}), active: "true" },
  });
  return response.data.data!;
}

export async function listActiveHubs(cityId?: number): Promise<HubRecord[]> {
  const response = await apiClient.get<ApiResponse<HubRecord[]>>("/geography/hubs", {
    params: { ...(cityId ? { cityId } : {}), active: "true" },
  });
  return response.data.data!;
}

export type GeographyKindPath = "states" | "cities" | "hubs";

/** What deleting a state, city or hub would touch, and where its records could go. */
export interface GeographyDeleteImpact {
  id: number;
  name: string;
  linked: { label: string; count: number; action: "MOVED" | "REMOVED" }[];
  needsTarget: boolean;
  targets: { id: number; name: string }[];
}

export function getGeographyDeleteImpact(kind: GeographyKindPath, id: number) {
  return apiClient
    .get<{ data: GeographyDeleteImpact }>(`/geography/${kind}/${id}/delete-impact`)
    .then((r) => r.data.data);
}

/** Super admin only. Records attached to it move to moveToId first. */
export function deleteGeography(kind: GeographyKindPath, id: number, moveToId: number | null) {
  return apiClient.delete(`/geography/${kind}/${id}`, { data: { moveToId } }).then((r) => r.data);
}
