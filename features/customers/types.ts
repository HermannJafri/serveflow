import type { LeadSource } from "./lib/lead-source";
export interface CustomerAddress {
  id: number;
  label: string;
  addressLine1: string;
  addressLine2?: string;
  pincode: string;
  latitude: string;
  longitude: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  city: { id: number; name: string; state?: { id: number; name: string } };
}

// List addresses include state (needed for location display + assignment filtering)
export interface CustomerAddressSummary {
  id: number;
  label: string;
  addressLine1: string;
  pincode: string;
  latitude: string;
  longitude: string;
  city: { id: number; name: string; state?: { id: number; name: string } };
}

// Historical, read-only shadow of a legacy `address` row. Never validated,
// never editable, never merged into the live addresses list — see Task E
// in migration-docs/prompt7-changes.md for why this is a separate type.
export interface LegacyCustomerAddress {
  id: number;
  customerId?: number;
  rawAddressText: string;
  rawAddType?: string;
  rawCity?: string;
  rawPincode?: string;
  rawLat?: string;
  rawLng?: string;
  sourceAddressId: number;
  sourceCreatedAt?: string;
  importedAt: string;
}

// Historical, read-only, non-spendable ledger snapshot — Option C (see
// migration-docs/prompt7-changes.md Task F). Never summed into any live
// wallet balance.
export interface LegacyWalletTransaction {
  id: number;
  customerId?: number;
  attributedHeroId?: number;
  attributedHero?: { id: number; name?: string | null; phone: string } | null;
  sourceTrnId: number;
  trnType: "RECEIPT" | "CHARGE" | "CREDIT_NOTE" | "DEBIT_NOTE";
  action: string;
  amount: string;
  occurredAt: string;
  legacyOrderId?: number;
  legacyTaskId?: number;
  wasSoftDeleted: boolean;
  description?: string;
  importedAt: string;
}

// Cancellation here is a lightweight who/when audit only — never a refund
// amount or refund status. Packages are never refunded automatically; a
// customer wanting a refund is directed to Support Chat.
export interface CustomerPackage {
  left?: number;
  serviceId?: number;
  id: number;
  packageName: string;
  totalVisits: number;
  usedVisits: number;
  validityDays: number;
  startDate: string;
  endDate: string;
  status: string;
  cancelledAt?: string;
  cancelledByType?: string;
  createdAt: string;
  /** Recurring subscriptions only — which days, and who works them. */
  isAlternate?: boolean;
  alternateOption?: string | null;
  defaultHero?: { id: number; name: string } | null;
  /** Set when the package was funded from an old-Jiffit prepaid balance. */
  legacyConvertedAt?: string | null;
  /** Every expiry-date change a super admin made, newest first. */
  validityChanges?: PackageValidityChange[];
}

export interface PackageValidityChange {
  id: number;
  previousEndDate: string;
  newEndDate: string;
  reason: string;
  changedById: number;
  changedBy: string;
  createdAt: string;
}

export interface Customer {
  id: number;
  /**
   * Where the customer app last placed this customer: the phone's own fix
   * (DEVICE), a spot they dropped the map pin on (PIN), or an older app that
   * does not say which (APP). Null until the app has reported one.
   */
  lastLocationLat?: string | null;
  lastLocationLng?: string | null;
  lastLocationAddress?: string | null;
  lastLocationSource?: 'DEVICE' | 'PIN' | 'APP' | null;
  lastLocationAt?: string | null;
  phone: string;
  alternatePhone?: string;
  name?: string;
  email?: string;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  dateOfBirth?: string;
  profilePhotoUrl?: string;
  whatsappOptIn: boolean;
  referralCode?: string;
  referredByPhone?: string;
  notes?: string;
  isActive: boolean;
  /** Display-only: derived from legacy import notes, never gates login. */
  legacyBookingChannel?: 'SELF_SERVICE' | 'STAFF_ASSISTED' | null;
  /**
   * Who has booked for this customer, read from their bookings. Both can be
   * true. Optional because a dashboard can be newer than its backend.
   */
  registeredFrom?: RegisteredFrom | null;
  /** Where the customer came from; set once when the account was opened. Null on older accounts. */
  signupSource?: LeadSource | null;
  deletedAt?: string;
  /**
   * Where a self-closed account's contact details are kept.
   *
   * `phone` and `email` are unique columns, and a closed row still holding
   * them would stop the same person signing up again — so closing an account
   * moves them here and frees the live columns. Read these whenever
   * `deletedAt` is set: `phone` will be a `deleted-<id>` tombstone by then.
   */
  deletedPhone?: string;
  deletedEmail?: string;
  createdAt: string;
  updatedAt: string;
  _count: { bookings: number };
  addresses: CustomerAddress[];
}

export interface CustomerListItem {
  id: number;
  /**
   * Where the customer app last placed this customer: the phone's own fix
   * (DEVICE), a spot they dropped the map pin on (PIN), or an older app that
   * does not say which (APP). Null until the app has reported one.
   */
  lastLocationLat?: string | null;
  lastLocationLng?: string | null;
  lastLocationAddress?: string | null;
  lastLocationSource?: 'DEVICE' | 'PIN' | 'APP' | null;
  lastLocationAt?: string | null;
  phone: string;
  alternatePhone?: string;
  name?: string;
  email?: string;
  gender?: string;
  profilePhotoUrl?: string;
  whatsappOptIn: boolean;
  isActive: boolean;
  /** Display-only: derived from legacy import notes, never gates login. */
  legacyBookingChannel?: 'SELF_SERVICE' | 'STAFF_ASSISTED' | null;
  /** Who has booked for this customer. Both can be true; neither means no bookings yet. */
  registeredFrom?: RegisteredFrom | null;
  /** Where the customer came from; set once when the account was opened. Null on older accounts. */
  signupSource?: LeadSource | null;
  /** Live packages right now, and the visits left across them. */
  activePackages?: { active: number; visitsLeft: number };
  referralCode?: string;
  deletedAt?: string;
  deletedPhone?: string;
  deletedEmail?: string;
  createdAt: string;
  updatedAt: string;
  _count: { bookings: number; addresses: number };
  addresses: CustomerAddressSummary[];
}

export interface CustomerListResult {
  customers: CustomerListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** How a customer first reached Jiffit. One value, not several. */
export interface RegisteredFrom {
  source: "WEB" | "ANDROID" | "IOS" | "APP" | "ADMIN";
  /** Worked out from their first booking rather than recorded at signup. */
  derived: boolean;
}

/** How many accounts were opened, and where from. */
export interface SignupSplit {
  total: number;
  web: number;
  android: number;
  ios: number;
  admin: number;
  /** Signed up before this was recorded, or from a build that does not send it. */
  notRecorded: number;
  /**
   * The same sign-ups by where the customer came from (lead-source.ts), with
   * NOT_RECORDED for accounts opened before that was kept. Missing from an
   * older backend.
   */
  bySource?: Record<string, number>;
}

export interface CustomerStats {
  total: number;
  active: number;
  inactive: number;
  newThisMonth: number;
  /** Accounts opened today, in India time, and where from. */
  today: SignupSplit;
  /**
   * The same split for the days asked for (from/to, India days), or today
   * when none were. Missing from a backend older than the range filter.
   */
  registered?: SignupSplit & { from: string | null; to: string | null };
  /** Bookings made today, split like the signups. Missing from older backends. */
  bookingsToday?: BookingSplit;
  /** Bookings made on the same days as `registered`. */
  bookings?: BookingSplit & { from: string | null; to: string | null };
  /** What Meta should have been told on those days (today when none). Null for a range too long to work out. */
  meta?: MetaSent | null;
}

/** What the apps and our server send to Meta, worked out from our own records. */
export interface MetaSent {
  from: string;
  to: string;
  /** App sign-ups: only the Android and iPhone apps report them. */
  completeRegistration: number;
  purchase: { office: number; website: number; android: number; ios: number; expected: number };
  /** What Events Manager can list: Android bookings arrive from the phone and from our server. */
  eventsManagerPurchase: number;
  bookingCompleted: number;
}

/**
 * Bookings made on some days and where they came from, counted as Home's
 * Sources card counts them. `admin` is the office; `appNotRecorded` is an app
 * build that did not say its platform (the bookings twin of notRecorded);
 * `other` has no signup to pair with - package and subscription visits,
 * offline settlements, imported orders with no source.
 */
export interface BookingSplit {
  total: number;
  web: number;
  android: number;
  ios: number;
  admin: number;
  appNotRecorded: number;
  other: number;
  /** The same bookings by their source (lead-source.ts), NOT_RECORDED for older ones. Missing from an older backend. */
  bySource?: Record<string, number>;
}

export interface CustomerFormValues {
  phone: string;
  alternatePhone?: string;
  name?: string;
  email?: string;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  dateOfBirth?: string;
  whatsappOptIn?: boolean;
  referralCode?: string;
  referredByPhone?: string;
  notes?: string;
  /** Create only: where the office says this customer came from. Never sent on an edit. */
  signupSource?: LeadSource;
}

export interface AddressFormValues {
  label?: string;
  addressLine1: string;
  addressLine2?: string;
  cityId: number;
  pincode: string;
  latitude: number;
  longitude: number;
  isDefault?: boolean;
}
