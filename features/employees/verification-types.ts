export type EmployeeVerificationStatus =
  | "INCOMPLETE"
  | "PENDING_APPROVAL"
  | "VERIFIED"
  | "REJECTED";

export type EmployeeDocumentType =
  | "AADHAR"
  | "PAN"
  | "BANK_PASSBOOK"
  | "SELFIE"
  | "OTHER"
  // Optional proof of past work, offered only once someone says they are experienced.
  | "EXPERIENCE_LETTER"
  | "OFFER_LETTER"
  | "APPOINTMENT_LETTER";

/** The four groups the backend sorts missing items into, in form order. */
export type EmployeeProfileGroup = "PERSONAL" | "DOCUMENTS" | "FINANCIAL" | "WORK";

export interface EmployeeProfileItem {
  key: string;
  label: string;
  group: EmployeeProfileGroup;
}

export interface EmployeeVerificationDocument {
  type: EmployeeDocumentType;
  number: string | null;
  frontUrl: string | null;
  backUrl: string | null;
  isVerified: boolean;
  updatedAt: string;
}

export interface EmployeeVerificationProfile {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  fatherName: string | null;
  address: string | null;
  pincode: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  aadhaarNumber: string | null;
  panNumber: string | null;
  bankAccountNumber: string | null;
  bankAccountName: string | null;
  bankIfsc: string | null;
  upiId: string | null;
  designation: string | null;
  joiningDate: string | null;
  cityId: number | null;
  hubId: number | null;
  city: { id: number; name: string } | null;
  hub: { id: number; name: string } | null;
  /** Every hub they work at; `hub` is the main one. */
  hubScopes?: { hub: { id: number; name: string; cityId: number } }[];
  language: "ENGLISH" | "HINDI" | "HINGLISH" | null;
  earningsType: "SALARY" | "COMMISSION" | null;
  discoverySource: string | null;
  discoverySourceOther: string | null;
  isExperienced: boolean | null;
  createdAt: string;
  role: string;
  verificationStatus: EmployeeVerificationStatus;
  submittedForVerificationAt: string | null;
  verifiedAt: string | null;
  verifiedById: number | null;
  verificationRejectionReason: string | null;
}

export interface EmployeeVerification {
  employee: EmployeeVerificationProfile;
  documents: EmployeeVerificationDocument[];
  /** What is still to be filled in — the same list the reviewer is shown. */
  missing: EmployeeProfileItem[];
  complete: boolean;
  canEdit?: boolean;
  verifiedBy?: { id: number; name: string } | null;
}

export interface EmployeeVerificationQueueRow extends EmployeeVerificationProfile {
  isActive: boolean;
}

/** State, city and hub choices for the employee's own screen. */
export interface EmployeeVerificationOptions {
  states: { id: number; name: string }[];
  cities: { id: number; name: string; stateId: number }[];
  hubs: { id: number; name: string; cityId: number }[];
}
