import type { Dayjs } from "dayjs";
import type { EmployeeVerificationDocument } from "./verification-types";

export interface EmployeeCity {
  id: number;
  name: string;
  isActive?: boolean;
  state?: { id: number; name: string };
}

export interface EmployeeHub {
  id: number;
  name: string;
  isActive?: boolean;
  cityId: number;
  city?: EmployeeCity;
}

export interface Employee {
  id: number;
  username: string;
  name: string;
  email: string | null;
  phone: string | null;
  employeeCode: string | null;
  alternatePhone: string | null;
  dateOfBirth: string | null;
  profilePhotoUrl: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  panCardUrl: string | null;
  aadhaarCardUrl: string | null;
  role: string;
  cityId: number | null;
  hubId: number | null;
  cityIds?: number[];
  hubIds?: number[];
  cityScopes?: { city: EmployeeCity }[];
  hubScopes?: { hub: EmployeeHub }[];
  address: string | null;
  joiningDate: string | null;
  endDate: string | null;
  isActive: boolean;
  mustResetPassword?: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  city: EmployeeCity | null;
  hub: EmployeeHub | null;
  createdBy: { id: number; name: string; username: string } | null;
  // Filled in by the employee on their verification screen.
  gender?: string | null;
  fatherName?: string | null;
  pincode?: string | null;
  aadhaarNumber?: string | null;
  panNumber?: string | null;
  bankAccountName?: string | null;
  upiId?: string | null;
  language?: string | null;
  designation?: string | null;
  earningsType?: string | null;
  discoverySource?: string | null;
  discoverySourceOther?: string | null;
  isExperienced?: boolean | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  verificationStatus?: string;
  /** In the list only: the profile photo, else the verification photo. */
  avatarUrl?: string | null;
  submittedForVerificationAt?: string | null;
  verificationRejectionReason?: string | null;
  /** Attendance without being at their hub, as heroes can. */
  canCheckInAnywhere?: boolean;
  /** Only on a single employee (GET /employees/:id), not in the list. */
  documents?: EmployeeVerificationDocument[];
}

export interface EmployeeList {
  employees: Employee[];
  total: number;
  page: number;
  limit: number;
}

export interface EmployeeListParams {
  page: number;
  limit: number;
  role?: string;
  cityId?: number;
  search?: string;
  isActive?: boolean;
}

export interface EmployeeFormValues {
  username?: string;
  password?: string;
  name: string;
  role: string;
  cityIds?: number[];
  hubIds?: number[];
  email?: string;
  phone?: string;
  alternatePhone?: string;
  address?: string;
  dateOfBirth?: Dayjs | null;
  profilePhotoUrl?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  panCardUrl?: string | null;
  aadhaarCardUrl?: string | null;
  joiningDate?: Dayjs | null;
  endDate?: Dayjs | null;
  gender?: string | null;
  fatherName?: string | null;
  pincode?: string | null;
  aadhaarNumber?: string | null;
  panNumber?: string | null;
  bankAccountName?: string | null;
  upiId?: string | null;
  language?: string | null;
  designation?: string | null;
  earningsType?: string | null;
  discoverySource?: string | null;
  discoverySourceOther?: string | null;
  isExperienced?: boolean | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
}

export interface RoleDefinition {
  id: number;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}
