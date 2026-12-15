import apiClient from "@/services/api/client";
import type { ApiResponse } from "@/types";
import type { SlotBookingsResult, TelesalesAvailability, TelesalesCity, TelesalesService } from "../types";

export async function listTelesalesCities(): Promise<TelesalesCity[]> {
  const response = await apiClient.get<ApiResponse<TelesalesCity[]>>("/telesales/cities");
  return response.data.data ?? [];
}

export async function listTelesalesServices(cityId: number): Promise<TelesalesService[]> {
  const response = await apiClient.get<ApiResponse<TelesalesService[]>>("/telesales/services", {
    params: { cityId },
  });
  return response.data.data ?? [];
}

export async function checkAvailability(params: {
  cityId: number;
  serviceId: number;
  date: string;
  pincode: string;
  latitude?: number;
  longitude?: number;
}): Promise<TelesalesAvailability> {
  const response = await apiClient.get<ApiResponse<TelesalesAvailability>>(
    "/telesales/availability",
    { params },
  );
  return response.data.data!;
}

export async function listSlotBookings(params: {
  cityId: number;
  serviceId: number;
  date: string;
  pincode: string;
  time: string;
}): Promise<SlotBookingsResult> {
  const response = await apiClient.get<ApiResponse<SlotBookingsResult>>("/telesales/slot-bookings", {
    params,
  });
  return response.data.data!;
}
