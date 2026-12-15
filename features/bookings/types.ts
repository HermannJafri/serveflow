import type { LeadSource } from "@/features/customers/lib/lead-source";
export type BookingStatus =
  | "DRAFT"
  | "PENDING_PAYMENT"
  | "PENDING_ASSIGNMENT"
  | "ASSIGNED"
  | "ACCEPTED"
  | "ON_THE_WAY"
  | "ARRIVED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "REFUNDED"
  | "ON_HOLD"
  | "LEGACY_ARCHIVED";

export type PaymentStatus =
  | "UNPAID"
  | "PENDING"
  | "PAID"
  /** Some of the bill has been taken, the rest has not. */
  | "PARTIALLY_PAID"
  | "FAILED"
  | "REFUNDED"
  | "PARTIALLY_REFUNDED";
export type BookingType = "SINGLE" | "SUBSCRIPTION";

export type DispatchState =
  | "PLANNED" | "PREFLIGHT_READY" | "OFFER_PENDING" | "RETRY_WAIT"
  | "HERO_ACCEPTED" | "TEAM_INCOMPLETE" | "TEAM_READY" | "ESCALATED"
  | "FAILED" | "CANCELLED";

export interface DispatchParticipant {
  id: number;
  slotNumber: number;
  role: "PRIMARY" | "HELPER" | "RIDER" | "SPECIALIST";
  participantState: string;
  acceptedHeroId?: number;
  routeEtaSeconds?: number;
  distanceMeters?: number;
  reminderSentAt?: string;
  acceptedHero?: { id: number; name?: string };
}

export interface DispatchOfferAttempt {
  id: number;
  eventId: string;
  heroId: number;
  role: string;
  attemptNumber: number;
  status: string;
  offerReleaseAt: string;
  offerExpiresAt: string;
  deliveredAt?: string;
  acceptedAt?: string;
  rejectedAt?: string;
  expiredAt?: string;
  cancelledAt?: string;
  failureCode?: string;
  etaSeconds?: number;
  distanceMeters?: number;
  originSource?: string;
  createdAt: string;
  hero?: { id: number; name?: string | null };
}

export interface BookingDispatch {
  id: number;
  bookingId: number;
  scheduledStartAt: string;
  dispatchState: DispatchState;
  dispatchReleaseAt: string;
  nextAttemptAt?: string;
  currentOfferAttemptId?: number;
  currentCandidateHeroId?: number;
  currentCandidate?: { id: number; name?: string };
  attemptCount: number;
  maxAttempts: number;
  escalatedAt?: string;
  failureCode?: string;
  reminderAt: string;
  reminderSentAt?: string;
  candidateCount: number;
  bestEtaSeconds?: number;
  bestDistanceMeters?: number;
  bestOriginSource?: string;
  bestLocationFreshnessSeconds?: number;
  lateRisk: boolean;
  excludedCandidateHeroIds?: number[];
  shadowMode: boolean;
  manualOverride: boolean;
  overrideReason?: string;
  booking?: { id: number; bookingNo: string; status: BookingStatus; requiredWorkerCount: number; city: BookingCity };
  participants: DispatchParticipant[];
  attempts: DispatchOfferAttempt[];
}

export interface BookingCity {
  id: number;
  name: string;
}
export interface BookingCategory {
  id: number;
  name: string;
}
export interface BookingServiceGroup {
  id: number;
  name: string;
  parent?: BookingServiceGroup | null;
}
export interface BookingTimeSlot {
  id: number;
  name: string;
  fromTime: string;
  toTime: string;
}
export interface BookingHero {
  id: number;
  name?: string;
  phone: string;
}
export interface BookingTeamMember {
  id: number;
  status: string;
  joinedAt?: string;
  hero: BookingHero & {
    hub?: { id: number; name: string };
    city?: { id: number; name: string };
  };
}
export interface BookingUser {
  id: number;
  name: string;
  role: string;
}

export interface BookingItem {
  id: number;
  serviceId?: number;
  serviceVariantId?: number;
  name: string;
  description?: string;
  quantity: number;
  unitPrice: string;
  taxAmount: string;
  totalAmount: string;
  service?: {
    id: number;
    name: string;
    category?: BookingCategory | null;
    serviceGroup?: BookingServiceGroup | null;
  };
  serviceVariant?: { id: number; name: string };
}

export interface StatusHistoryEntry {
  id: number;
  fromStatus?: BookingStatus;
  toStatus: BookingStatus;
  message?: string;
  actorType: "CUSTOMER" | "HERO" | "DASHBOARD" | "SYSTEM";
  actorId?: number;
  source: string;
  reasonCode?: string;
  reasonText?: string;
  createdAt: string;
  changedByUser?: { id: number; name: string };
  changedByHero?: { id: number; name: string };
}

export interface BookingPayment {
  id: number;
  amount: string;
  method: string;
  provider?: string;
  providerPaymentId?: string;
  providerOrderId?: string;
  reference?: string;
  notes?: string;
  status: PaymentStatus;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Booking {
  id: number;
  bookingNo: string;
  /** Where the booking came from; the office can correct it. Null on older bookings. */
  bookingSource?: LeadSource | null;
  /** The telecaller the booking is credited to (Telecalling → Team report); the office can change it. */
  telecallerId?: number | null;
  telecaller?: { id: number; name: string } | null;
  /** The JB-… number it had before booking numbers became a running count. */
  previousBookingNo?: string | null;
  customerId?: number;
  cityId: number;
  assignedHeroId?: number;
  serviceCategoryId?: number;
  timeSlotId?: number;
  bookingType: BookingType;
  status: BookingStatus;
  version: number;
  customerName: string;
  customerPhone: string;
  customerAltPhone?: string;
  customerEmail?: string;
  serviceAddress: string;
  servicePincode?: string | null;
  latitude?: string;
  longitude?: string;
  scheduledDate?: string;
  scheduledFromTime?: string;
  scheduledToTime?: string;
  subtotal: string;
  discountTotal: string;
  taxTotal: string;
  payableTotal: string;
  /** Lunch-hour surge on this booking, already inside payableTotal. */
  lunchSurgeAmount?: string;
  advancePaid: string;
  finalPaid: string;
  couponCode?: string;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  /** What the old payment ledger recorded; old bookings have only this. */
  legacyPaymentMethod?: string;
  customerNotes?: string;
  adminNotes?: string;
  beforePhotoUrl?: string;
  afterPhotoUrl?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  city: BookingCity;
  bookedBy?: BookingUser;
  assignedHero?: BookingHero;
  // Read-time-only resolved display name (live assignment > legacy visit's
  // matched hero > legacyAssignedHeroName fallback > null). Never a source
  // of truth for assignment — see booking.service.ts's resolveAssignedHeroName.
  resolvedAssignedHeroName?: string | null;
  // Present only for PACKAGE_VISIT bookings: the old system's per-visit wallet_trn "burn rate"
  // charge, kept for reference since payableTotal is always 0 for these by design.
  legacyChargeAmount?: string | null;
  teamMembers?: BookingTeamMember[];
  serviceCategory?: BookingCategory;
  timeSlot?: BookingTimeSlot;
  items?: BookingItem[];
  statusHistory?: StatusHistoryEntry[];
  payments?: BookingPayment[];
  /** Taken so far, added up by the server so no two screens disagree. */
  paidTotal?: number;
  /** Still owed. Never negative — an overpayment reads as nothing due. */
  dueTotal?: number;
  /** The part of paidTotal that came from the customer's advances. */
  paidByAdvance?: number;
  /** Cash the hero took for this job and has not yet handed over; settled in Cash Collection. */
  cashWithHero?: { amount: number; heroName: string | null } | null;
  requiredWorkerCount?: number;
  dispatch?: BookingDispatch;
  creationSource?: string;
  legacyOriginalStatus?: string;
  legacyVisits?: LegacyBookingVisit[];
  legacyAssignedHeroName?: string;
  legacyAssignedHeroId?: number;
  legacyAssignedHero?: BookingHero;
  legacyTimeSlotLabel?: string;
  legacyInvoiceSnapshots?: LegacyInvoiceSnapshot[];
  // Present only for a package-visit booking (creationSource "PACKAGE_VISIT") — the parent
  // package this visit was redeemed from, and the pricing tier/variant it was purchased under.
  customerServicePackage?: {
    id: number;
    serviceId?: number;
    packageName: string;
    totalVisits: number;
    usedVisits: number;
    validityDays: number;
    status: string;
    serviceVariant?: {
      id: number;
      name: string;
      singlePrice?: string | null;
      price1Month?: string | null;
      price3Month?: string | null;
      price6Month?: string | null;
      price12Month?: string | null;
      visitsPerMonth: number;
      totalVisits?: number | null;
      validityDays?: number | null;
      pricePerVisit?: string | null;
    } | null;
  } | null;
  paymentOrders?: Array<{
    id: number;
    refundedAmount: string;
    auditLogs?: Array<{
      action: string;
      newStatus?: string;
      createdAt: string;
    }>;
  }>;
}

export interface LegacyBookingVisit {
  id: number;
  sourceTaskId: number;
  visitDate: string;
  status: string;
  rawStatus: string;
  transType?: string;
  suType?: string;
  legacyDriverId?: number;
  matchedHeroId?: number;
  matchedHero?: { id: number; name: string | null; phone: string };
  taskDescription?: string;
}

// Historical, read-only — see LegacyInvoiceSnapshot's own schema.prisma
// comment. rawItems/rawActivityLog are the real legacy invoice's raw JSON
// (line items, activity trail), never used to overwrite the live
// BookingItem rows.
export interface LegacyInvoiceItem {
  name?: string;
  description?: string;
  qty?: string;
  rate?: string;
}
export interface LegacyInvoiceActivityEntry {
  time?: string;
  action?: string;
  msg?: string | null;
  by_user?: string;
}
export interface LegacyInvoiceSnapshot {
  id: number;
  sourceInvoiceId: number;
  legacyInvoiceNumber?: string;
  subTotal: string;
  discountTotal: string;
  discountedTotal: string;
  gstAmount: string;
  payableTotal: string;
  totalPaid: string;
  paymentMode?: string;
  payRef?: string;
  invoiceDate?: string;
  billingName?: string;
  billingAddress?: string;
  rawItems?: LegacyInvoiceItem[];
  rawActivityLog?: LegacyInvoiceActivityEntry[];
}

export interface BookingListItem {
  version?: number;
  id: number;
  bookingNo: string;
  bookingSource?: LeadSource | null;
  customerName: string;
  customerPhone: string;
  status: BookingStatus;
  legacyOriginalStatus?: string;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  /** What the old payment ledger recorded; old bookings have only this. */
  legacyPaymentMethod?: string;
  bookingType: BookingType;
  payableTotal: string;
  scheduledDate?: string;
  scheduledFromTime?: string;
  scheduledToTime?: string;
  assignedHeroId?: number;
  cityId: number;
  serviceCategoryId?: number;
  createdAt: string;
  serviceAddress?: string;
  latitude?: string;
  longitude?: string;
  /** True for a subscription purchase — the old list's "SU" vs "ST" type badge. */
  isPackagePurchase?: boolean;
  /** Present on subscription purchases; drives the Work Day and Balance columns. */
  purchasedPackages?: Array<{
    id: number;
    packageName: string;
    isAlternate: boolean;
    alternateOption: string | null;
    legacyWalletBalance: string | null;
  }>;
  city: BookingCity;
  assignedHero?: BookingHero;
  legacyAssignedHeroName?: string | null;
  legacyAssignedHero?: BookingHero | null;
  teamMembers?: BookingTeamMember[];
  serviceCategory?: BookingCategory;
  timeSlot?: BookingTimeSlot;
  items?: Array<{
    /**
     * What was ordered. On a package purchase this is the pack — "Car Cleaning
     * - Super Saver Pack" — rather than the service it draws on, which is the
     * difference between a three-visit pack and a six-visit one on a list that
     * would otherwise call both of them "Car Cleaning".
     */
    name?: string | null;
    service?: {
      id: number;
      name: string;
      serviceGroup?: BookingServiceGroup | null;
    };
  }>;
}

export interface BookingListResult {
  bookings: BookingListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface BookingStats {
  total: number;
  pending: number;
  assigned: number;
  inProgress: number;
  completed: number;
  cancelled: number;
  /** Booked, online payment chosen, never confirmed. See the Payment Issues tab. */
  paymentIssues: number;
}

/** A step on the Live Tracker, in the order a job moves through them. */
export type LiveStep = "BOOKED" | "ASSIGNED" | "ACCEPTED" | "ON_THE_WAY" | "ARRIVED" | "WORKING" | "PAYMENT";

/** One job on Bookings → Live Tracker (GET /bookings/live). */
export interface LiveBooking {
  id: number;
  bookingNo: string;
  status: BookingStatus;
  step: LiveStep;
  /** When each step was reached; null for steps not reached yet. */
  stepTimes: Record<LiveStep, string | null>;
  onHold: boolean;
  /**
   * How a job ended, for the ones that ended. Null while it is still live.
   *
   * Optional because a dashboard can be newer than the backend it talks to; an
   * older backend simply never sends a finished job and the board reads as it
   * always did.
   */
  settled?: "DONE" | "CANCELLED" | null;
  /** When it ended, from the status change that ended it. */
  settledAt?: string | null;
  /** How the booking came in: CUSTOMER_APP, DASHBOARD, TASK_RUNNER_VISIT, PACKAGE_VISIT… */
  source: string;
  scheduledDate: string | null;
  fromTime: string | null;
  toTime: string | null;
  slotName: string | null;
  /** Scheduled on an earlier day and still not finished. */
  carriedOver: boolean;
  city: { id: number; name: string };
  /**
   * The city's state, so the tracker can be narrowed to one.
   *
   * Optional because a dashboard can be newer than the backend it is talking
   * to; the tracker hides its state filter rather than showing an empty one.
   */
  state?: { id: number; name: string };
  customer: { id: number | null; name: string };
  hero: {
    id: number;
    name: string | null;
    phone: string;
    profilePhotoUrl: string | null;
    hub: { id: number; name: string } | null;
  } | null;
  team: Array<{ id: number; name: string | null }>;
  services: string[];
  payment: { status: PaymentStatus; method: string | null; amount: number };
  updatedAt: string;
}

export interface LiveBoard {
  /** Today in India, YYYY-MM-DD. */
  today: string;
  bookings: LiveBooking[];
}

export type CustomerServicePackageStatus =
  | "ACTIVE"
  | "PENDING_PAYMENT"
  | "COMPLETED"
  | "EXPIRED"
  | "CANCELLED";

export interface BookingPackageCustomer {
  id: number;
  name: string;
  phone: string;
}

export interface BookingPackagePurchaseBooking {
  id: number;
  bookingNo: string;
  creationSource: string;
  cityId: number;
  city: BookingCity;
  legacyAssignedHeroName?: string | null;
  assignedHero?: BookingHero | null;
}

export interface BookingPackageListItem {
  id: number;
  packageName: string;
  totalVisits: number;
  usedVisits: number;
  validityDays: number;
  startDate: string;
  endDate: string;
  status: CustomerServicePackageStatus | string;
  cancelledAt?: string | null;
  cancelledByType?: string | null;
  createdAt: string;
  customer: BookingPackageCustomer;
  purchaseBooking: BookingPackagePurchaseBooking;
  service: { id: number; name: string };
  serviceVariant?: { id: number; name: string } | null;
}

export interface BookingPackageListResult {
  packages: BookingPackageListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface BookingPackageVisit {
  rowKind: "VISIT";
  key: string;
  id: number;
  bookingNo: string;
  status: BookingStatus;
  legacyOriginalStatus?: string;
  paymentStatus: PaymentStatus;
  scheduledDate?: string;
  scheduledFromTime?: string;
  scheduledToTime?: string;
  payableTotal: string;
  createdAt: string;
  completedAt?: string | null;
  city: BookingCity;
  legacyAssignedHeroName?: string | null;
  assignedHero?: BookingHero;
  /** Old wallet_trn.id, the "ID" old dashboard's Payments tab showed for this visit's charge. */
  legacyWalletTrnId?: number | null;
  /** Old wallet_trn.trn_ref — what the old dashboard's Payments tab labeled "Notes". */
  legacyNotes?: string | null;
  /** Old wallet_trn.datetime for this visit's CHARGE row — legacy visits have no scheduledDate. */
  legacyOccurredAt?: string | null;
  /**
   * What this visit took off the subscription's prepaid balance, net of any
   * credit against the same task. Positive is money out.
   */
  legacyDrAmount?: number | null;
}

/**
 * Non-CHARGE legacy wallet_trn rows for this package's order (RECEIPT, CREDIT_NOTE,
 * DEBIT_NOTE) — financial ledger entries with no linked visit Booking, shown alongside
 * visits to match the old dashboard's Payments tab, which listed all of these together.
 */
export interface BookingPackageLedgerEntry {
  rowKind: "LEDGER";
  key: string;
  legacyWalletTrnId: number;
  trnType: "RECEIPT" | "CREDIT_NOTE" | "DEBIT_NOTE" | string;
  action: "DR" | "CR";
  amount: string;
  legacyNotes?: string | null;
  occurredAt: string;
  heroName?: string | null;
}

export type BookingPackageVisitRow = BookingPackageVisit | BookingPackageLedgerEntry;

export interface BookingPackageDetail extends BookingPackageListItem {
  visitBookings: BookingPackageVisitRow[];
}

export interface EligibleHero {
  id: number;
  name?: string;
  phone: string;
  profilePhotoUrl?: string;
  dutyStatus: string;
  /**
   * Clocked in, inside their shift and online right now. dutyStatus alone is
   * not enough: it only clears on checkout, so a hero who forgot to close a job
   * still reads ONLINE hours after going home.
   */
  onShiftNow: boolean;
  /**
   * Why assigning this hero would be refused, or null when nothing obvious
   * stands in the way. Only the two common refusals are known here; the
   * server checks the rest and its message is shown if it still says no.
   */
  blockedReason: "HERO_NOT_ON_DUTY" | "HERO_SKILL_MISMATCH" | null;
  /**
   * Whether the hero's work schedule covers this booking's own hours — a
   * different question from onShiftNow, which is about this minute.
   *
   * False does not stop the assignment; operations assigns outside a hero's
   * hours on purpose. It does mean no helper on that shift can ever be added
   * to the booking afterwards, which is worth knowing before the click.
   * Optional so an older server that does not send it reads as "no warning".
   */
  shiftCoversBooking?: boolean;
  rating: number;
  totalBookings: number;
  city?: BookingCity;
  hub?: { id: number; name: string };
  skills: Array<{
    service: { id: number; name: string; category?: BookingCategory };
  }>;
  // Null when the booking has no lat/lng, or no location could be resolved for
  // this hero at all (never checked in, no hub coordinates either).
  distanceMeters: number | null;
  // How the distance was derived -- HIGH (fresh live GPS), MEDIUM (inferred
  // from an active/just-finished booking's address), LOW (today's attendance
  // check-in spot, or the hub as a last resort). Null alongside distanceMeters.
  locationConfidence: "HIGH" | "MEDIUM" | "LOW" | null;
}

export interface SlotAvailability {
  id: number;
  name: string;
  fromTime: string;
  toTime: string;
  availableHeroes: number;
  bookedCount: number;
  isFull: boolean;
  isUnavailable: boolean;
}

export interface CreateBookingPayload {
  passId?: number;
  idempotencyKey?: string;
  /** Where the office says it came from; left out, the server works it out from the customer. */
  bookingSource?: LeadSource;
  /** The telecaller this booking is credited to (telecalling team report). */
  telecallerId?: number;
  customerId?: number;
  customerAddressId?: number;
  cityId: number;
  serviceCategoryId?: number;
  timeSlotId?: number;
  bookingType?: BookingType;
  customerName: string;
  customerPhone: string;
  customerAltPhone?: string;
  customerEmail?: string;
  serviceAddress: string;
  /** Six digits, required by the office form; the apps do not ask for one. */
  servicePincode?: string;
  latitude?: number;
  longitude?: number;
  scheduledDate?: string;
  scheduledFromTime?: string;
  scheduledToTime?: string;
  /** Stated by the office for quoted work; the server works it out otherwise. */
  serviceDurationMinutes?: number;
  subtotal?: number;
  discountTotal?: number;
  taxTotal?: number;
  payableTotal?: number;
  /** The picked slot's lunch-hour surge; the server adds it on top of payableTotal. */
  lunchSurgeAmount?: number;
  /** How the time was chosen, kept for the dispatch report. */
  slotChoice?: {
    source: "GRID" | "HAND" | "QUOTED";
    heroesAvailable?: number;
    heroPool?: number;
    heroesNeeded?: number;
  };
  couponCode?: string;
  paymentMethod?: string;
  /**
   * How much of the customer's wallet to put towards this booking.
   *
   * Old-Jiffit subscription balances were carried into these wallets — the
   * customer is owed service, not cash — so the office has to be able to spend
   * it on their behalf. The server decides how much may actually be used.
   */
  walletAmount?: number;
  /** Paid advances of this customer to put towards the bill (Advances page). */
  advanceIds?: number[];
  customerNotes?: string;
  adminNotes?: string;
  items?: Array<{
    serviceId?: number;
    serviceVariantId?: number;
    name: string;
    quantity?: number;
    unitPrice: number;
    totalAmount: number;
  }>;
}

/**
 * A job the office took outside the system, written down after the fact.
 *
 * Deliberately not `Partial<CreateBookingPayload>`: the two forms ask for
 * different things and the differences are the feature. There is no slot to
 * pick, so the times are typed; the hero and the completion time are recorded
 * because the work is already done; and the outcome and the money are stated
 * rather than quoted. Sharing a type would make every one of those optional on
 * both, which is exactly the mistake this form exists to prevent.
 */
export interface SettleBookingPayload {
  customerId?: number;
  customerAddressId?: number;
  cityId: number;
  serviceCategoryId?: number;

  customerName: string;
  customerPhone: string;
  customerAltPhone?: string;
  customerEmail?: string;
  serviceAddress: string;
  latitude?: number;
  longitude?: number;

  /** YYYY-MM-DD. The day the work happened; never in the future. */
  scheduledDate: string;
  /** HH:MM, typed by hand. */
  scheduledFromTime?: string;
  scheduledToTime?: string;
  /** ISO. When the hero finished. Required when settling as COMPLETED. */
  completedAt?: string;

  /** The hero who actually worked it. Required when settling as COMPLETED. */
  assignedHeroId?: number;

  status: "COMPLETED" | "CANCELLED";
  paymentStatus: "PAID" | "UNPAID" | "REFUNDED";
  paymentMethod?: string;

  items: Array<{
    serviceId?: number;
    name: string;
    quantity?: number;
    unitPrice: number;
    totalAmount: number;
  }>;
  subtotal: number;
  discountTotal?: number;
  taxTotal?: number;
  payableTotal: number;

  customerNotes?: string;
  adminNotes?: string;
}


/**
 * Money taken against a booking, written down after the fact.
 *
 * One of these per instalment: a customer paying half on the day and the rest
 * at the end of the month produces two, each with its own date and method, and
 * the booking's payment status follows from their sum.
 */
export interface RecordPaymentPayload {
  bookingId: number;
  customerId?: number;
  amount: number;
  method: string;
  /** ISO. When the money actually changed hands, which is rarely now. */
  paidAt?: string;
  reference?: string;
  notes?: string;
  /** With method ZOHO: the Zoho payment or payment link ID, checked with Zoho on the server. */
  zohoId?: string;
}

/** What Zoho says about a payment, before it is recorded against a booking. */
export interface ZohoPaymentLookup {
  paymentId: string;
  paymentLinkId: string | null;
  amount: number;
  currency: string;
  status: string;
  succeeded: boolean;
  methodType: string | null;
  /** The method it will be recorded as (UPI, CARD, NET_BANKING, OTHER). */
  method: string;
  paidAt: string | null;
  alreadyRecorded: { paymentId: number; bookingId: number | null; bookingNo: string | null; amount: number }[];
  /** The advance this payment paid, when it was one, and what is left of it. */
  advance: { id: number; customerId: number; remaining: number } | null;
}
