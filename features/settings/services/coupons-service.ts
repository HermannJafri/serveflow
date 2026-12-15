import apiClient from "@/services/api/client";

export type DiscountType = "FLAT" | "PERCENTAGE";
export type CouponAudience = "ALL" | "FIRST_TIME" | "AFTER_N_BOOKINGS";

export interface CouponRow {
  id: number;
  code: string;
  name: string;
  title: string | null;
  description: string | null;
  discountType: DiscountType;
  discountValue: string | number;
  minCartAmount: string | number | null;
  maxCartAmount: string | number | null;
  maxDiscountAmount: string | number | null;
  isFeatured: boolean;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  audience: CouponAudience;
  minCompletedBookings: number | null;
  usageLimitTotal: number | null;
  usageLimitPerCustomer: number;
  redeemedCount: number;
  createdAt: string;
  /** Where it runs. Neither named means everywhere. */
  cities: Array<{ city: { id: number; name: string; stateId: number } }>;
  states: Array<{ state: { id: number; name: string } }>;
  createdBy: { id: number; name: string } | null;
  services: Array<{ service: { id: number; name: string } }>;
}

export interface CouponListResponse {
  coupons: CouponRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface RedemptionRow {
  id: number;
  discountAmount: string | number;
  createdAt: string;
  coupon: { id: number; code: string; name: string };
  customer: { id: number; name: string | null; phone: string };
  booking: {
    id: number;
    bookingNo: string;
    status: string;
    payableTotal: string | number;
    city: { id: number; name: string; state: { id: number; name: string } | null } | null;
  } | null;
}

export interface RedemptionListResponse {
  redemptions: RedemptionRow[];
  totalDiscount: number;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface CouponFilters {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  cityId?: number;
  stateId?: number;
  serviceId?: number;
  from?: string;
  to?: string;
}

export interface CouponPayload {
  code: string;
  name: string;
  title?: string | null;
  description?: string | null;
  discountType: DiscountType;
  discountValue: number;
  minCartAmount?: number | null;
  maxCartAmount?: number | null;
  maxDiscountAmount?: number | null;
  cityIds?: number[];
  stateIds?: number[];
  serviceIds?: number[];
  isActive?: boolean;
  isFeatured?: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  audience?: CouponAudience;
  minCompletedBookings?: number | null;
  usageLimitTotal?: number | null;
  usageLimitPerCustomer?: number;
}

export function listCoupons(params: CouponFilters): Promise<CouponListResponse> {
  return apiClient
    .get<{ data: CouponListResponse }>("/coupons/rich", { params })
    .then((r) => r.data.data);
}

export function listRedemptions(
  params: CouponFilters & { couponId?: number },
): Promise<RedemptionListResponse> {
  return apiClient
    .get<{ data: RedemptionListResponse }>("/coupons/redemptions", { params })
    .then((r) => r.data.data);
}

export function createCoupon(payload: CouponPayload): Promise<CouponRow> {
  return apiClient
    .post<{ data: CouponRow }>("/coupons/rich", payload)
    .then((r) => r.data.data);
}

export function updateCoupon(id: number, payload: Partial<CouponPayload>): Promise<CouponRow> {
  return apiClient
    .put<{ data: CouponRow }>(`/coupons/rich/${id}`, payload)
    .then((r) => r.data.data);
}

export function toggleCoupon(id: number): Promise<CouponRow> {
  return apiClient
    .patch<{ data: CouponRow }>(`/coupons/${id}/toggle`)
    .then((r) => r.data.data);
}

/** Asks the backend for an unused code rather than inventing one client-side. */
export function generateCouponCode(prefix: string): Promise<string> {
  return apiClient
    .get<{ data: { code: string } }>("/coupons/generate-code", { params: { prefix } })
    .then((r) => r.data.data.code);
}
