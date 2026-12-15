import apiClient from "@/services/api/client";
import type { LeadSource } from "@/features/customers/lib/lead-source";
import type {
  Booking, BookingListResult, BookingStats, CreateBookingPayload, SettleBookingPayload,
  RecordPaymentPayload, ZohoPaymentLookup,
  EligibleHero, SlotAvailability, BookingStatus, BookingDispatch,
  BookingPackageListResult, BookingPackageDetail, LiveBoard,
} from "../types";

/** Bookings → Live Tracker: today's jobs and where each one stands. */
export function getLiveBoard(): Promise<LiveBoard> {
  return apiClient
    .get<{ data: LiveBoard }>("/bookings/live")
    .then((r) => r.data.data);
}

export function listBookings(params: Record<string, unknown>): Promise<BookingListResult> {
  return apiClient
    .get<{ data: BookingListResult }>("/bookings", { params })
    .then((r) => r.data.data);
}

/**
 * Downloads the Bookings list, as filtered on screen, as an Excel file. A blob
 * URL, not a plain link, because the request needs the auth header apiClient
 * attaches. Takes the list's own params, minus paging and order.
 */
export async function downloadBookingListExcel(params: Record<string, unknown>): Promise<void> {
  const response = await apiClient.get<Blob>("/bookings/export.xlsx", {
    params,
    responseType: "blob",
    // A year of a city's bookings takes a while to build.
    timeout: 180_000,
  });
  const disposition = String(response.headers["content-disposition"] ?? "");
  const filename = /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? "Bookings.xlsx";

  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/**
 * What went wrong with a blob download, in the server's words. A blob request
 * gets its error body as a Blob too, so the usual message reader finds nothing
 * in it — and "too many bookings, narrow the dates" is the one worth showing.
 */
export async function exportErrorMessage(err: unknown): Promise<string> {
  const data = (err as { response?: { data?: unknown } })?.response?.data;
  if (data instanceof Blob) {
    try {
      const body = JSON.parse(await data.text()) as { message?: string };
      if (body.message) return body.message;
    } catch {
      /* not JSON */
    }
  }
  return "Could not download the bookings list";
}

export function listBookingPackages(params: Record<string, unknown>): Promise<BookingPackageListResult> {
  return apiClient
    .get<{ data: BookingPackageListResult }>("/bookings/packages", { params })
    .then((r) => r.data.data);
}

export function getBookingPackage(id: number): Promise<BookingPackageDetail> {
  return apiClient
    .get<{ data: BookingPackageDetail }>(`/bookings/packages/${id}`)
    .then((r) => r.data.data);
}

export function listScheduledDispatches(params: { state?: string; dueOnly?: boolean } = {}): Promise<BookingDispatch[]> {
  return apiClient.get<{ data: BookingDispatch[] }>("/scheduled-dispatch", { params }).then((r) => r.data.data);
}

export function getBookingDispatch(bookingId: number): Promise<BookingDispatch> {
  return apiClient.get<{ data: BookingDispatch }>(`/scheduled-dispatch/${bookingId}`).then((r) => r.data.data);
}

export type DispatchAction = "preflight" | "recalculate" | "dispatch-now" | "reassign" | "cancel-offer" | "escalate";
export function runDispatchAction(bookingId: number, action: DispatchAction, reason?: string): Promise<BookingDispatch> {
  return apiClient.post<{ data: BookingDispatch }>(`/scheduled-dispatch/${bookingId}/${action}`, { reason }).then((r) => r.data.data);
}

/** Who automatic assignment would offer a booking to, nearest first, and when. */
export interface DispatchPreview {
  enabled: boolean;
  problem?: string;
  slotStartAt?: string;
  releaseAt?: string;
  dueNow?: boolean;
  onDutyHeroes?: number;
  candidates?: { heroId: number; name: string | null; travelMinutes: number; jobsToday: number; from: string }[];
  excluded?: { heroId: number; name: string | null; reason: string }[];
}
export function previewBookingDispatch(bookingId: number): Promise<DispatchPreview> {
  return apiClient.get<{ data: DispatchPreview }>(`/scheduled-dispatch/${bookingId}/preview`).then((r) => r.data.data);
}

/** The whole story of why a booking did or did not get a hero. Super admin only. */
export interface DispatchReport {
  booking: { bookingNo: string; status: string; city: string | null; slot: string; slotStartAt: string | null; heroesNeeded: number; assignedHero: string | null };
  settings: { enabled: boolean; acceptSeconds: number; lateGraceMinutes: number; maxLeadMinutes: number; retryPauseMinutes: number; arriveEarlyMinutes: number };
  creation: {
    at: string; by: string | null; channel: string; slotSource: string | null; slotSourceLabel: string;
    gridSaid: { heroesAvailable: number | null; heroPool: number; heroesNeeded: number | null } | null;
    leadMinutes: number | null;
  };
  dispatch: { dispatchState: string; dispatchReleaseAt: string; attemptCount: number; candidateCount: number; failureCode: string | null; escalatedAt: string | null; manualOverride: boolean; overrideReason: string | null } | null;
  findings: string[];
  journal: Array<{
    at: string; kind: string; onDuty: number | null; free: number | null; releaseAt: string | null;
    offeredHeroName: string | null; travelMinutes: number | null; note: string | null;
    candidates: Array<{ heroId: number; name: string | null; travelMinutes: number }>;
    excluded: Array<{ heroId: number; name: string | null; reason: string; job: { bookingNo: string; status: string; from: string | null; to: string | null } | null }>;
  }>;
  journalKeptSince: string | null;
  offers: Array<{
    hero: string | null; role: string; sentAt: string; deliveredAt: string | null; endedAt: string | null;
    status: string; outcome: string; travelMinutes: number | null; distanceKm: number | null; measuredFrom: string | null;
  }>;
  heroesThatDay: Array<{
    heroId: number; name: string | null; checkedInAt: string | null; hasSkills: boolean;
    jobs: Array<{ bookingId: number; bookingNo: string; status: string; role: "LEAD" | "TEAM"; from: string | null; to: string | null; stuck: boolean }>;
  }>;
  dispatchHistory: Array<{ at: string; from: string | null; to: string; who: string | null; code: string | null; text: string | null }>;
}

export function getDispatchReport(bookingId: number): Promise<DispatchReport> {
  return apiClient.get<{ data: DispatchReport }>(`/scheduled-dispatch/${bookingId}/report`).then((r) => r.data.data);
}

export interface DispatchEngineStatus {
  settings: { enabled: boolean; arriveEarlyMinutes: number; acceptSeconds: number; maxLeadMinutes: number; lateGraceMinutes: number };
  lastRun: { at: string; offered: number; waiting: number; noHeroFree: number; escalated: number } | null;
}
export function getDispatchEngineStatus(): Promise<DispatchEngineStatus> {
  return apiClient.get<{ data: DispatchEngineStatus }>("/scheduled-dispatch/engine/status").then((r) => r.data.data);
}

export function manuallySelectDispatchHero(bookingId: number, heroId: number, reason: string): Promise<BookingDispatch> {
  return apiClient.post<{ data: BookingDispatch }>(`/scheduled-dispatch/${bookingId}/manual-select`, { heroId, reason }).then((r) => r.data.data);
}

export function getBooking(id: number): Promise<Booking> {
  return apiClient
    .get<{ data: Booking }>(`/bookings/${id}`)
    .then((r) => r.data.data);
}

/**
 * The office's copy of a booking's start code. Only a booking made from the
 * dashboard has one for the office ("NOT_OFFICE" otherwise), and the code is
 * returned only while it is usable: the hero has arrived and not yet started.
 */
export interface BookingStartOtp {
  bookingId: number;
  bookingNo: string;
  status: BookingStatus;
  state: "NOT_OFFICE" | "WAITING" | "READY" | "USED";
  otp: string | null;
  hero: { id: number; name: string | null; phone: string } | null;
  arrivedAt: string | null;
  verifiedAt: string | null;
}

export function getBookingStartOtp(id: number): Promise<BookingStartOtp> {
  return apiClient
    .get<{ data: BookingStartOtp }>(`/bookings/${id}/start-otp`)
    .then((r) => r.data.data);
}

export async function downloadBookingInvoicePdf(id: number): Promise<void> {
  const response = await apiClient.get<Blob>(`/bookings/${id}/invoice.pdf`, {
    responseType: "blob",
  });
  const disposition = response.headers["content-disposition"] as string | undefined;
  const serverFilename = disposition?.match(/filename="([^"]+)"/)?.[1];
  const blob = new Blob([response.data], { type: "application/pdf" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = serverFilename || `INV-${String(id).padStart(6, "0")}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export interface SalesReportFilters {
  dateFrom: string;
  dateTo: string;
  serviceCategoryIds?: number[];
  stateIds?: number[];
  cityIds?: number[];
  hubIds?: number[];
  statusCodes?: string[];
}

// Mirrors jiffit-backend's sales-report.service.ts STATUS_FILTER_OPTIONS —
// keep the two in sync if this changes.
export const SALES_REPORT_STATUS_OPTIONS: { code: string; label: string }[] = [
  { code: "COMPLETED", label: "Completed" },
  { code: "CANCELLED", label: "Cancelled" },
  { code: "PENDING_ASSIGNMENT", label: "Pending" },
  { code: "ASSIGNED", label: "Assigned" },
  { code: "ACCEPTED", label: "Accepted" },
  { code: "ON_THE_WAY", label: "On The Way" },
  { code: "ARRIVED", label: "At Customer" },
  { code: "IN_PROGRESS", label: "In Progress" },
  { code: "ON_HOLD", label: "On Hold" },
  { code: "PENDING_PAYMENT", label: "Pending Payment" },
  { code: "REFUNDED", label: "Refunded" },
  { code: "DRAFT", label: "Draft" },
  { code: "LEGACY_NEW_BOOKING", label: "New Booking (Legacy)" },
  { code: "LEGACY_IN_PROGRESS", label: "In Progress (Legacy)" },
  { code: "LEGACY_WORK_DONE", label: "Work Done — Payment Pending (Legacy)" },
  { code: "LEGACY_HOLD", label: "On Hold (Legacy)" },
];

async function downloadSalesReport(format: "pdf" | "xlsx", filters: SalesReportFilters): Promise<void> {
  const params: Record<string, string> = {
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo,
  };
  if (filters.serviceCategoryIds?.length) params.serviceCategoryIds = filters.serviceCategoryIds.join(",");
  if (filters.stateIds?.length) params.stateIds = filters.stateIds.join(",");
  if (filters.cityIds?.length) params.cityIds = filters.cityIds.join(",");
  if (filters.hubIds?.length) params.hubIds = filters.hubIds.join(",");
  if (filters.statusCodes?.length) params.statusCodes = filters.statusCodes.join(",");

  const mime = format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const response = await apiClient.get<Blob>(`/bookings/sales-report.${format}`, {
    params,
    responseType: "blob",
  });
  const disposition = response.headers["content-disposition"] as string | undefined;
  const serverFilename = disposition?.match(/filename="([^"]+)"/)?.[1];
  const blob = new Blob([response.data], { type: mime });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = serverFilename || `Sales-Report.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const downloadSalesReportPdf = (filters: SalesReportFilters) => downloadSalesReport("pdf", filters);
export const downloadSalesReportExcel = (filters: SalesReportFilters) => downloadSalesReport("xlsx", filters);

export function createBooking(payload: CreateBookingPayload): Promise<Booking> {
  return apiClient
    .post<{ data: Booking }>("/bookings", payload, {
      headers: payload.idempotencyKey ? { "Idempotency-Key": payload.idempotencyKey } : undefined,
    })
    .then((r) => r.data.data);
}

/**
 * Writes down money taken against a booking.
 *
 * One call per instalment. The booking's own payment status is not sent — the
 * server works it out from the payments it now holds, so the two can never
 * disagree about whether something is part paid.
 */
export function recordBookingPayment(payload: RecordPaymentPayload & { version?: number }): Promise<void> {
  return apiClient
    .post("/payments", { ...payload, status: "PAID" })
    .then(() => undefined);
}

/** Asks Zoho about a payment or payment link ID. Super admin, like recording one. */
export function lookupZohoPayment(id: string): Promise<ZohoPaymentLookup> {
  return apiClient
    .get<{ data: ZohoPaymentLookup }>("/payments/zoho/lookup", { params: { id } })
    .then((r) => r.data.data);
}

/** Puts what is left of a paid advance on a booking made without it. */
export function putAdvanceOnBooking(payload: { advanceId: number; bookingId: number }) {
  return apiClient
    .post<{ data: { applied: number; movedToWallet: number; due: number } }>("/payments/advance-on-booking", payload)
    .then((r) => r.data.data);
}

/**
 * Records a step of the job the hero app never saw.
 *
 * Kept apart from patchStatus, which is the ordinary status change every
 * operator can make. This one is the office standing in for the app, and the
 * server records it as such.
 */
export function recordWorkStatus(
  bookingId: number,
  payload: {
    status: BookingStatus;
    assignedHeroId?: number;
    completedAt?: string;
    reason: string;
    /** The whole team besides the lead. Omit to leave the team as it is. */
    version?: number;
    teamHeroIds?: number[];
    /** Completing: the customer paid the hero in cash, so it shows in Cash Collection. */
    cashCollected?: boolean;
  },
): Promise<Booking> {
  return apiClient
    .patch<{ data: Booking }>(`/bookings/${bookingId}/work-status`, payload)
    .then((r) => r.data.data);
}

/**
 * Takes a wrongly recorded payment back out of the total.
 *
 * Marked FAILED rather than deleted. Only PAID rows count towards what a
 * booking has been paid, so this removes it from the sum while the row itself
 * stays on the record — a money entry somebody made and somebody undid is
 * exactly the thing an audit needs to be able to see.
 */
export function voidBookingPayment(paymentId: number): Promise<void> {
  return apiClient
    .patch(`/payments/${paymentId}/status`, { status: "FAILED" })
    .then(() => undefined);
}

/** Records a job taken offline. No dispatch, no payment order — see the backend service. */
export function settleBooking(payload: SettleBookingPayload): Promise<Booking> {
  return apiClient
    .post<{ data: Booking }>('/bookings/settlement', payload)
    .then((r) => r.data.data);
}

/**
 * What the edit endpoint accepts.
 *
 * Deliberately not Partial<CreateBookingPayload>. The time fields are the one
 * thing this endpoint refuses — it would leave the assigned hero and the day's
 * capacity on the old slot — so they are kept out of the shape a caller can
 * build, and rescheduleBooking below is the way to move a booking.
 *
 * `version` is the copy of the booking the form was opened on. The server
 * refuses the write if somebody else has saved in the meantime.
 */
export interface UpdateBookingPayload {
  customerName?: string;
  customerPhone?: string;
  customerAltPhone?: string | null;
  customerEmail?: string | null;
  serviceAddress?: string;
  serviceCategoryId?: number;
  subtotal?: number;
  discountTotal?: number;
  taxTotal?: number;
  payableTotal?: number;
  couponCode?: string | null;
  paymentMethod?: string;
  customerNotes?: string | null;
  adminNotes?: string | null;
  /** The map pin, always sent as a pair. */
  latitude?: number;
  longitude?: number;
  version?: number;
}

export function updateBooking(id: number, payload: UpdateBookingPayload): Promise<Booking> {
  return apiClient
    .put<{ data: Booking }>(`/bookings/${id}`, payload)
    .then((r) => r.data.data);
}

/** Puts a telecaller on a booking, or takes them off (null). Any status; the server keeps a trail of it. */
export function setBookingTelecaller(id: number, telecallerId: number | null): Promise<Booking> {
  return apiClient
    .patch<{ data: Booking }>(`/bookings/${id}/telecaller`, { telecallerId })
    .then((r) => r.data.data);
}

/** Corrects where a booking came from. Allowed at any status; the server keeps a trail of it. */
export function setBookingSource(id: number, source: LeadSource): Promise<Booking> {
  return apiClient
    .patch<{ data: Booking }>(`/bookings/${id}/source`, { source })
    .then((r) => r.data.data);
}

/**
 * Moves the booking's pin to where its hero is standing now. The server reads
 * the hero's location itself and refuses one that is stale, rough or faked.
 */
export function setBookingPinFromHero(id: number): Promise<Booking> {
  return apiClient
    .post<{ data: Booking }>(`/bookings/${id}/pin-from-hero`)
    .then((r) => r.data.data);
}

/**
 * Marks the hero arrived without the distance check, for a car wash where the
 * hero is at the car and the app says they are far away. Needs a reason.
 */
export function markBookingArrived(id: number, reason: string): Promise<Booking> {
  return apiClient
    .post<{ data: Booking }>(`/bookings/${id}/mark-arrived`, { reason })
    .then((r) => r.data.data);
}

export interface ReschedulePayload {
  version?: number;
  /** YYYY-MM-DD. */
  scheduledDate: string;
  timeSlotId?: number;
  scheduledFromTime?: string;
  scheduledToTime?: string;
  reason?: string;
}

/**
 * Moves a booking to another day or slot.
 *
 * Not updateBooking: that writes fields and records nothing, and a change of
 * time is the one edit the customer and the assigned hero both have to be told
 * about. The endpoint refuses a finished or cancelled job, recomputes the
 * timestamps dispatch reads, and leaves a history entry.
 */
export function rescheduleBooking(id: number, payload: ReschedulePayload): Promise<Booking> {
  return apiClient
    .patch<{ data: Booking }>(`/bookings/${id}/reschedule`, payload)
    .then((r) => r.data.data);
}

/**
 * Brings a cancelled booking back on a new day and slot. It goes back to
 * waiting for a hero and dispatch picks it up.
 */
export function reopenBooking(
  id: number,
  payload: { scheduledDate: string; scheduledFromTime: string; scheduledToTime?: string; reason: string; version?: number },
): Promise<Booking> {
  return apiClient
    .post<{ data: Booking }>(`/bookings/${id}/reopen`, payload)
    .then((r) => r.data.data);
}

export function patchBookingStatus(id: number, status: BookingStatus, message: string, version?: number): Promise<Booking> {
  return apiClient
    .patch<{ data: Booking }>(`/bookings/${id}/status`, { status, message, version })
    .then((r) => r.data.data);
}

/**
 * Gives the job to a hero.
 *
 * By default the hero is told at the time auto-dispatch would have offered it —
 * near the slot, with room to travel, answer and be replaced. `sendNow` puts it
 * in front of them immediately, for the job the customer wants this afternoon.
 */
export function assignHeroToBooking(
  bookingId: number,
  heroId: number,
  sendNow = false,
  version?: number,
): Promise<Booking> {
  return apiClient
    .patch<{ data: Booking }>(`/bookings/${bookingId}/assign`, { heroId, sendNow, version })
    .then((r) => r.data.data);
}

export function cancelBooking(id: number, reason?: string, version?: number): Promise<Booking> {
  return apiClient
    .patch<{ data: Booking }>(`/bookings/${id}/cancel`, { reason, version })
    .then((r) => r.data.data);
}

/** What undoing a mistaken completion did, and what it left for the office. */
export interface VoidCompletionResult {
  bookingId: number;
  bookingNo: string;
  voidedInvoices: string[];
  voidedPayments: { id: number; amount: number; method: string }[];
  voidedPaymentTotal: number;
  advancesReturned: number;
  packageVisitReturned: boolean;
  heroWalletEntries: { id: number; heroId: number; heroName: string | null; type: string; amount: number; inPayslip: boolean }[];
  customerRewardEntries: { id: number; type: string; amount: number }[];
  referralQualified: boolean;
}

/**
 * A job marked complete by mistake: cancels it, voids its invoice and the
 * money written down by hand. Super admin only, with a reason.
 */
export function voidBookingCompletion(id: number, reason: string): Promise<VoidCompletionResult> {
  return apiClient
    .post<{ data: VoidCompletionResult }>(`/bookings/${id}/void-completion`, { reason })
    .then((r) => r.data.data);
}

export function deleteBooking(id: number): Promise<void> {
  return apiClient.delete(`/bookings/${id}`).then(() => undefined);
}

export function getBookingStats(): Promise<BookingStats> {
  return apiClient
    .get<{ data: BookingStats }>("/bookings/stats")
    .then((r) => r.data.data);
}

export interface EligibleHeroesResult {
  heroes: EligibleHero[];
  /** How many heroes this booking's services need. */
  requiredWorkers: number;
  /** How many of the listed heroes can be assigned right now. */
  availableNow: number;
}

export function getEligibleHeroes(bookingId: number): Promise<EligibleHeroesResult> {
  return apiClient
    .get<{ data: EligibleHeroesResult | EligibleHero[] }>(`/bookings/${bookingId}/eligible-heroes`)
    .then((r) => {
      const data = r.data.data;
      // The endpoint used to answer with the list alone and now answers with
      // the requirement beside it. Both are read so the screen does not empty
      // itself against whichever side deploys first.
      if (Array.isArray(data)) {
        return {
          heroes: data,
          requiredWorkers: 1,
          availableNow: data.filter((hero) => hero.blockedReason == null).length,
        };
      }
      return {
        heroes: data?.heroes ?? [],
        requiredWorkers: data?.requiredWorkers ?? 1,
        availableNow: data?.availableNow ?? 0,
      };
    });
}

export function getSlotAvailability(
  cityId: number,
  date: string,
  serviceCategoryId?: number,
): Promise<SlotAvailability[]> {
  return apiClient
    .get<{ data: SlotAvailability[] }>("/bookings/slots/availability", {
      params: { cityId, date, serviceCategoryId },
    })
    .then((r) => r.data.data);
}

export interface ServiceSlot {
  time: string;
  endTime: string;
  available: boolean;
  heroesAvailable: number;
  heroesNeeded: number;
  totalCheckedIn: number;
}

export interface BookingAreaCell {
  latitude: number;
  longitude: number;
  count: number;
}

/**
 * Booking counts grouped into ~1km squares, across every located booking
 * rather than the page the map happens to have loaded.
 */
export function getBookingAreas(params: {
  from?: string;
  to?: string;
  cityId?: number;
  status?: string;
  precision?: number;
} = {}): Promise<BookingAreaCell[]> {
  return apiClient
    .get<{ data: BookingAreaCell[] }>("/bookings/map/areas", { params })
    .then((r) => r.data.data);
}

/** What a rewritten bill did to the booking, and what is left to take. */
export interface BillRevisionResult {
  bookingId: number;
  bookingNo: string;
  previousPayableTotal: number;
  payableTotal: number;
  paidSoFar: number;
  /** What the hero's scanner will ask for. */
  outstanding: number;
  paymentStatus: string | null;
  commissionDelta: number;
  /** A downward revision the heroes were not charged back for. */
  commissionNeedsAttention: boolean;
}

/** One rewrite of a booking's bill. */
export interface BillRevision {
  id: number;
  previousSubtotal: string;
  previousTaxTotal: string;
  previousPayableTotal: string;
  newSubtotal: string;
  newTaxTotal: string;
  newPayableTotal: string;
  bookingStatus: string;
  paidAtRevision: string;
  reason: string;
  commissionDelta: string | null;
  createdAt: string;
  createdBy: { id: number; name: string } | null;
}

/**
 * Rewrites what a job costs, after it was quoted.
 *
 * Its own endpoint rather than a field on the edit form: this moves what the
 * customer owes, tops up the hero's commission and changes every report, so it
 * asks for a reason and keeps both figures.
 */
export function reviseBookingBill(
  id: number,
  payload: { subtotal: number; taxTotal: number; payableTotal: number; reason: string },
): Promise<BillRevisionResult> {
  return apiClient
    .patch<{ data: BillRevisionResult }>(`/bookings/${id}/bill`, payload)
    .then((r) => r.data.data);
}

export function listBillRevisions(id: number): Promise<BillRevision[]> {
  return apiClient
    .get<{ data: BillRevision[] }>(`/bookings/${id}/bill/revisions`)
    .then((r) => r.data.data);
}

/** Who a booking can be credited to in the New booking form: active employees on a telecalling campaign. */
export function listBookingTelecallers(): Promise<{ id: number; name: string }[]> {
  return apiClient
    .get<{ data: { id: number; name: string }[] }>("/bookings/telecallers")
    .then((r) => r.data.data);
}
