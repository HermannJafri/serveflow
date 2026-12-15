import apiClient from "@/services/api/client";

/** One visit to the customer app's "not available here" screen. */
export interface ServiceDemandRow {
  id: number;
  customerId: number | null;
  customerName: string | null;
  phone: string;
  /** What the customer typed and sent. Null if they only looked. */
  pincode: string | null;
  /** What their location resolved to. */
  detectedPincode: string | null;
  /** The typed pincode, else the detected one: what the tab groups by. */
  effectivePincode: string | null;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  locality: string | null;
  state: string | null;
  /** Times this customer landed on the "not available" screen for this place. */
  visitCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceDemandPincode {
  pincode: string | null;
  requests: number;
  customers: number;
  /** How many of the requests came with a pincode the customer typed. */
  typedPincode: number;
  latitude: number | null;
  longitude: number | null;
  locality: string | null;
  state: string | null;
  firstAt: string;
  lastAt: string;
}

export interface ServiceDemandReport {
  summary: { requests: number; customers: number; pincodes: number; typedPincode: number };
  pincodes: ServiceDemandPincode[];
}

export interface ServiceDemandFilters {
  search?: string;
  from?: string;
  to?: string;
}

export interface ServiceDemandListResponse {
  data: ServiceDemandRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export function getServiceDemands(
  params: ServiceDemandFilters & { page?: number; limit?: number },
): Promise<ServiceDemandListResponse> {
  return apiClient
    .get<ServiceDemandListResponse>("/service-demands", { params })
    .then((r) => r.data);
}

export function getServiceDemandReport(params: ServiceDemandFilters): Promise<ServiceDemandReport> {
  return apiClient
    .get<{ data: ServiceDemandReport }>("/service-demands/by-pincode", { params })
    .then((r) => r.data.data);
}

export function getServiceDemandPoints(params: ServiceDemandFilters): Promise<ServiceDemandRow[]> {
  return apiClient
    .get<{ data: ServiceDemandRow[] }>("/service-demands/points", { params })
    .then((r) => r.data.data);
}
