import type { Dayjs } from "dayjs";

export interface Hero {
  id: number;
  phone: string;
  name?: string;
  email?: string;
  gender?: string;
  dateOfBirth?: string;
  profilePhotoUrl?: string;
  fatherName?: string;
  alternatePhone?: string;
  language?: string;
  jobRoles?: { id: number; name: string }[];
  workType?: string;
  vehicleType?: string;
  /** From the server: false for a helper without a bike, who needs no licence. */
  drivingLicenceRequired?: boolean;
  earningsType?: string;
  onboardingSource?: string;
  discoverySource?: string;
  discoverySourceOther?: string;
  upiId?: string;
  referralCode?: string;
  referredByHeroId?: number;
  referredByHero?: { id: number; name?: string; phone: string };
  addressLine1?: string;
  addressLine2?: string;
  pincode?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  panNumber?: string;
  /** Masked to the last four unless the viewer holds hero.bank.reveal. */
  aadhaarNumber?: string;
  gstNumber?: string;
  bankDetailsNeedsReview?: boolean;
  cityId?: number;
  hubId?: number;
  city?: { id: number; name: string; stateId?: number };
  hub?: { id: number; name: string };
  status: string;
  dutyStatus: string;
  needsSpotCheck?: boolean;
  /** Waives the hub-radius gate on this hero's check-in. */
  canCheckInAnywhere?: boolean;
  /**
   * Weekday codes (MON..SUN) this hero works despite them being a weekly
   * holiday. Null or empty means the standard calendar applies.
   */
  worksOnWeeklyOffs?: string[] | null;
  /** Works in a two-hero day team. Off for the few who work alone (the early-morning car wash). */
  teamEligible?: boolean;
  isBlacklisted: boolean;
  blacklistReason?: string;
  blacklistedAt?: string;
  verifiedAt?: string;
  verifiedBy?: { id: number; name: string };
  rejectionReason?: string;
  createdBy?: { id: number; name: string };
  rating: number;
  totalRatings: number;
  totalBookings: number;
  isActive: boolean;
  createdAt: string;
  /** Set when the account is closed — by the hero in the app, or by staff. */
  deletedAt?: string | null;
  /** The number a closed account used; its live phone is a placeholder. */
  deletedPhone?: string | null;
}

export interface HeroListResult {
  heroes: Hero[];
  total: number;
  page: number;
  limit: number;
}

export interface GeographyOption {
  id: number;
  name: string;
}

// Historical, read-only, non-spendable ledger snapshot — Option C (see
// migration-docs/prompt7-changes.md Task F). attributedHeroId is
// burn-attribution metadata on a customer-side transaction, never evidence
// of a separate hero wallet. Never summed into any live balance.
export interface LegacyWalletTransaction {
  id: number;
  customerId?: number;
  attributedHeroId?: number;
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

export interface HeroSkill {
  id: number;
  heroId: number;
  serviceId: number;
  isActive: boolean;
  service: {
    id: number;
    name: string;
    category: { id: number; name: string };
  };
}

export interface HeroDocument {
  id: number;
  heroId: number;
  type: string;
  number?: string;
  frontUrl?: string;
  backUrl?: string;
  isVerified: boolean;
  createdAt: string;
}

export interface ServiceOption {
  id: number;
  name: string;
  /**
   * Internal taxonomy. Drives hero eligibility on a booking, but new services
   * fall into a default category when the service form does not set one, so it
   * is a poor way to present the catalogue to a person.
   */
  category: { id: number; name: string };
  /** The section the service appears under in the customer app. */
  serviceGroup?: { id: number; name: string } | null;
  isActive?: boolean;
  workerCount?: number | null;
}

export interface JobRole {
  id: number;
  name: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface HeroFormValues {
  phone: string;
  alternatePhone?: string;
  name?: string;
  fatherName?: string;
  email?: string;
  dateOfBirth?: Dayjs;
  gender?: string;
  language?: string;
  jobRoleIds?: number[];
  workType?: string;
  vehicleType?: string;
  earningsType?: string;
  cityId?: number;
  hubId?: number;
  addressLine1?: string;
  addressLine2?: string;
  pincode?: string;
  bankAccountName?: string;
  upiId?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  onboardingSource?: string;
  stateId?: number;
}
