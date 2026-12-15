export interface ServiceGroup {
  id: number;
  name: string;
  slug: string;
  parentId: number | null;
  iconUrl: string | null;
  bannerImageUrl: string | null;
  webBannerImageUrl: string | null;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  parent: { id: number; name: string; slug: string } | null;
  _count: { children: number; services: number };
}

export interface ServiceDetailContent {
  includedTitle?: string | null;
  includedSubtitle?: string | null;
  includedLabels?: string[];
  excludedTitle?: string | null;
  excludedBullets?: string[];
  beforeAfterTitle?: string | null;
  beforeAfterLabels?: string[];
  requirementTitle?: string | null;
  requirementLabels?: string[];
  equipmentTitle?: string | null;
  equipmentSubtitle?: string | null;
  equipmentLabels?: string[];
  topCleanersTitle?: string | null;
  topCleanersLabels?: string[];
  includedImageUrls?: string[];
  beforeAfterImageUrls?: string[];
  requirementImageUrls?: string[];
  equipmentImageUrls?: string[];
  topCleanerImageUrl?: string | null;
}

export interface ServiceGroupFormValues {
  name: string;
  slug: string;
  parentId?: number | null;
  iconUrl?: string | null;
  bannerImageUrl?: string | null;
  webBannerImageUrl?: string | null;
  description?: string | null;
  sortOrder?: number;
}

export interface TimeSlot {
  id: number;
  name: string;
  slug: string;
  fromTime: string;
  toTime: string;
  isActive: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  iconUrl: string | null;
  bannerImageUrl: string | null;
  webBannerImageUrl: string | null;
  days: number | null;
  isActive: boolean;
  sortOrder: number;
  _count: { services: number };
}

export interface Service {
  id: number;
  categoryId?: number | null;
  name: string;
  slug: string;
  tags: string[];
  description: string | null;
  price: string | null;
  mrp: string | null;
  taxMode: "NONE" | "PERCENTAGE" | "FIXED";
  taxValue: string | null;
  imageUrl: string | null;
  detailImageUrl: string | null;
  detailContent: ServiceDetailContent | null;
  duration: number | null;
  workerCount: number | null;
  /** Priced and timed per job rather than from this row. */
  allowsCustomQuote?: boolean;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  category?: {
    id: number;
    name: string;
    slug: string;
    days: number | null;
  } | null;
  serviceGroup: {
    id: number;
    name: string;
    slug: string;
    parentId: number | null;
  } | null;
}

export interface CategoryFormValues {
  name: string;
  slug: string;
  description?: string | null;
  iconUrl?: string | null;
  bannerImageUrl?: string | null;
  webBannerImageUrl?: string | null;
  sortOrder?: number;
}

export interface ServiceFormValues {
  categoryId?: number | null;
  name: string;
  slug: string;
  tags?: string[] | null;
  description?: string | null;
  price?: number | null;
  mrp?: number | null;
  taxMode?: "NONE" | "PERCENTAGE" | "FIXED";
  taxValue?: number | null;
  imageUrl?: string | null;
  detailImageUrl?: string | null;
  detailContent?: ServiceDetailContent | null;
  duration?: number | null;
  workerCount?: number | null;
  allowsCustomQuote?: boolean;
  serviceGroupId?: number | null;
  isFeatured?: boolean;
  sortOrder?: number;
}

export interface ServiceVariant {
  id: number;
  serviceId: number;
  name: string;
  description: string | null;
  imageUrl: string | null;
  durationMinutes: number;
  mrp: string | null;
  singlePrice: string | null;
  price1Month: string | null;
  price3Month: string | null;
  price6Month: string | null;
  price12Month: string | null;
  visitsPerMonth: number;
  validityDays: number | null;
  totalVisits: number | null;
  pricePerVisit: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceVariantFormValues {
  serviceId: number;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  durationMinutes?: number;
  mrp?: number | null;
  singlePrice?: number | null;
  price1Month?: number | null;
  price3Month?: number | null;
  price6Month?: number | null;
  price12Month?: number | null;
  visitsPerMonth?: number;
  validityDays?: number | null;
  totalVisits?: number | null;
  pricePerVisit?: number | null;
  sortOrder?: number;
}

export interface HubAvailabilityService extends Service {
  availability: {
    isActive: boolean;
    sortOrder: number;
  };
}

export interface HubAvailabilityResponse {
  hub: {
    id: number;
    name: string;
    isActive: boolean;
    serviceRadiusMeters: number;
    city: {
      id: number;
      name: string;
      state: { id: number; name: string };
    };
  };
  services: HubAvailabilityService[];
}

export interface HubAvailabilityUpdateItem {
  serviceId: number;
  isActive: boolean;
  sortOrder?: number | null;
}

/**
 * Where a service group is sold and by whom: a pin, a radius and the heroes of
 * that circle. A group with zones is sold only inside them, by their heroes;
 * with none, the hubs' areas apply as before.
 */
export interface ServiceZone {
  id?: number;
  name: string;
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  isActive: boolean;
  /** Circles beyond the zone's own; the zone covers all of them together. */
  areas?: { id?: number; latitude: number; longitude: number; radiusMeters: number }[];
  heroes: { id: number; name: string | null; phone: string; status?: string; hub?: { id: number; name: string } | null; city?: { id: number; name: string } | null }[];
}
