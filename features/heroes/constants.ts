export const HERO_STATUS_COLORS: Record<string, string> = {
  INCOMPLETE: "default",
  PENDING_APPROVAL: "orange",
  VERIFIED: "green",
  SUSPENDED: "red",
  REJECTED: "volcano",
};

export const DUTY_STATUS_COLORS: Record<string, "success" | "warning" | "default"> = {
  OFFLINE: "default",
  ONLINE: "success",
  BUSY: "warning",
};

export const LANGUAGE_LABELS: Record<string, string> = {
  ENGLISH: "English",
  HINDI: "Hindi",
  HINGLISH: "Hinglish",
};

export const WORK_TYPE_LABELS: Record<string, string> = {
  HELPER: "Helper",
  BIKE_RIDER: "Bike Rider",
};

export const VEHICLE_LABELS: Record<string, string> = {
  CYCLE: "Cycle",
  BIKE: "Bike",
  ELECTRIC_BIKE: "Electric Bike",
  NO_VEHICLE: "No Vehicle",
  COMPANY_EV: "Want EV from Company",
};

export const EARNINGS_LABELS: Record<string, string> = {
  SALARY: "Salary-Based",
  COMMISSION: "Commission-Based",
};

// How the hero first heard of Jiffit, asked once during sign-up. Separate from
// SOURCE_LABELS below, which is the channel the account was created through.
export const DISCOVERY_SOURCE_LABELS: Record<string, string> = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  WHATSAPP: "WhatsApp",
  REFERRAL: "Referral",
  JOB_PORTAL: "Job portal",
  PAMPHLET: "Pamphlet",
  OTHER: "Other",
};

export const SOURCE_LABELS: Record<string, string> = {
  MOBILE_APP: "Mobile App",
  DASHBOARD: "Dashboard",
  REFERRAL: "Referral",
  WALK_IN: "Walk-In",
};
