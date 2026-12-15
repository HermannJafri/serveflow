export type Audience = "CUSTOMER" | "HERO";
export type CampaignStatus = "ACTIVE" | "PAUSED" | "CLOSED";
export type CampaignSource = "CUSTOMERS" | "EXCEL";
export type AssignMode = "REGION" | "EVEN";
export type RegisteredFrom = "WEB" | "ANDROID" | "IOS" | "ADMIN" | "OLD_JIFFIT" | "UNKNOWN";
export type BookingFilter = "ANY" | "NONE" | "ONE" | "REPEAT";

/** Which customers a campaign drawn from the customer list takes. */
export interface CustomerFilters {
  cityIds: number[];
  registeredFrom: RegisteredFrom[];
  bookings: BookingFilter;
  /** No booking in this many days (never booked counts). */
  inactiveDays: number | null;
}

export interface CustomerPreviewRow {
  customerId: number;
  name: string;
  phone: string;
  cityId: number | null;
  city: string | null;
  bookings: number;
  lastBookingAt: string | null;
  registeredFrom: RegisteredFrom;
  registeredAt: string;
}

export interface CustomerPreview { total: number; capped: boolean; max: number; rows: CustomerPreviewRow[] }

/** The customer account behind a lead drawn from customers. */
export interface LeadCustomer {
  id: number;
  bookings: number;
  lastBookingAt: string | null;
  lastBookingNo: string | null;
  registeredFrom: RegisteredFrom;
  registeredAt: string;
}
export type OutcomeRequirement = "followUpAt" | "serviceId" | "interviewAt" | "reason";

/** What a call can end in. The list comes from the server (telecalling/outcomes.ts). */
export interface OutcomeDef {
  key: string;
  label: string;
  stage: "open" | "done";
  tone: "success" | "warning" | "danger" | "neutral" | "info";
  requires: OutcomeRequirement[];
  reasons?: { key: string; label: string }[];
}

export interface TelecallingMeta {
  outcomes: Record<Audience, OutcomeDef[]>;
  canManage: boolean;
  maxLeadsPerImport: number;
}

export interface Person { id: number; name: string }

export interface Campaign {
  id: number;
  name: string;
  audience: Audience;
  status: CampaignStatus;
  source: CampaignSource;
  assignMode: AssignMode;
  customerFilters: (CustomerFilters & { stateId?: number | null }) | null;
  notes: string | null;
  state: Person | null;
  createdBy: Person | null;
  createdAt: string;
  agents: Person[];
  total: number;
  called: number;
  done: number;
  /** Leads per latest outcome; "NEW" for never called. */
  counts: Record<string, number>;
}

export interface CampaignDetail extends Campaign {
  byAgent: { agent: Person | null; total: number; counts: Record<string, number>; callsToday: number }[];
}

export interface Lead {
  id: number;
  name: string;
  phone: string;
  city: string | null;
  outcome: string | null;
  reason: string | null;
  serviceId: number | null;
  followUpAt: string | null;
  interviewAt: string | null;
  notes: string | null;
  callCount: number;
  lastCalledAt: string | null;
  createdAt: string;
  assignedTo: Person | null;
  campaign: { id: number; name: string; audience: Audience; status: CampaignStatus };
  customer: LeadCustomer | null;
}

export interface LeadCall {
  id: number;
  outcome: string;
  reason: string | null;
  serviceId: number | null;
  followUpAt: string | null;
  interviewAt: string | null;
  notes: string | null;
  createdAt: string;
  agent: Person;
}

export type MyView = "queue" | "followups" | "interviews" | "done";

export interface MyLeadsPage {
  items: Lead[];
  total: number;
  page: number;
  pageSize: number;
  counts: { queue: number; followups: number; followupsDue: number; interviews: number; done: number };
  today: { calls: number; won: number };
}

export interface SheetRow { row: number; name: string; phone: string; city: string | null; error: string | null }
export interface SheetPreview { rows: SheetRow[]; total: number; valid: number }

export interface Agent { id: number; name: string; designation: string | null; city: string | null }

export interface CallPayload {
  outcome: string;
  reason?: string | null;
  serviceId?: number | null;
  followUpAt?: string | null;
  interviewAt?: string | null;
  notes?: string | null;
}

/** GET /telecalling/report: what each telecaller did over a range of India days. */
export interface TeamAgentTotals {
  calls: number;
  people: number;
  connected: number;
  outcomes: Record<string, number>;
  bookings: number;
  cancelled: number;
  value: number;
  /** Of `bookings`, completed and paid for, and what they came to. */
  paid: number;
  paidValue: number;
}

export interface TeamAgentDay {
  date: string;
  calls: number;
  connected: number;
  bookings: number;
  value: number;
  paidValue: number;
}

export interface TeamAgentReport {
  agent: { id: number; name: string };
  totals: TeamAgentTotals;
  days: TeamAgentDay[];
}

export interface TeamReport {
  from: string;
  to: string;
  agents: TeamAgentReport[];
}
