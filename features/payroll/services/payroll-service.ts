import apiClient from "@/services/api/client";

export type PayrollSubjectType = "EMPLOYEE" | "HERO";
export type PayrollComponentType = "ALLOWANCE" | "DEDUCTION";
export type HeroEarningsType = "SALARY" | "COMMISSION";

export interface PayrollSubjectRow {
  outstandingAdvancePaise?: number;
  id: number;
  name: string | null;
  monthlySalary: number | null;
  // employee fields
  username?: string;
  employeeCode?: string | null;
  role?: string;
  designation?: string | null;
  department?: string | null;
  // hero fields
  phone?: string;
  referralCode?: string | null;
  hub?: { id: number; name: string } | null;
  earningsType?: HeroEarningsType | null;
  commissionPercentage?: number | null;
}

export interface PayrollComponent {
  id: number;
  subjectType: PayrollSubjectType;
  subjectId: number;
  name: string;
  type: PayrollComponentType;
  amount: number;
  isRecurring: boolean;
  notes: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PayslipPreview {
  subject: { id: number; name: string | null; monthlySalary: number | null };
  month: number;
  year: number;
  workingDays: number;
  presentDays: number;
  fullDays?: number;
  halfDays?: number;
  absentDays?: number;
  lopDays?: number;
  perDaySalary?: number;
  salaryEarned?: number;
  basicSalary: number;
  isCommissionHero?: boolean;
  commissionCount?: number;
  commissionPercentage?: number | null;
  components: { id?: number; name: string; type: PayrollComponentType; amount: number }[];
  allowancesTotal: number;
  deductionsTotal: number;
  attendanceAdjustment: number;
  netSalary: number;
}

export interface Payslip {
  id: number;
  subjectType: PayrollSubjectType;
  subjectId: number;
  month: number;
  year: number;
  basicSalary: number;
  allowancesTotal: number;
  deductionsTotal: number;
  netSalary: number;
  workingDays: number;
  presentDays: number;
  componentsJson: string;
  notes: string | null;
  createdAt: string;
}

// Salary
export const listPayrollEmployees = () =>
  apiClient.get<{ data: PayrollSubjectRow[] }>("/payroll/employees").then((r) => r.data.data);

export const listPayrollHeroes = (hubId?: number) =>
  apiClient.get<{ data: PayrollSubjectRow[] }>("/payroll/heroes", { params: { hubId } }).then((r) => r.data.data);

export const setSalary = (subjectType: PayrollSubjectType, id: number, monthlySalary: number) =>
  apiClient.patch<{ data: PayrollSubjectRow }>(`/payroll/${subjectType}/${id}/salary`, { monthlySalary }).then((r) => r.data.data);

export const setHeroEarningsConfig = (id: number, earningsType: HeroEarningsType, commissionPercentage?: number | null) =>
  apiClient
    .patch<{ data: PayrollSubjectRow }>(`/payroll/HERO/${id}/earnings-config`, { earningsType, commissionPercentage })
    .then((r) => r.data.data);

// Components
export const listComponents = (subjectType: PayrollSubjectType, subjectId: number) =>
  apiClient.get<{ data: PayrollComponent[] }>(`/payroll/${subjectType}/${subjectId}/components`).then((r) => r.data.data);

export const createComponent = (
  subjectType: PayrollSubjectType,
  subjectId: number,
  payload: { name: string; type: PayrollComponentType; amount: number; isRecurring?: boolean; notes?: string },
) =>
  apiClient
    .post<{ data: PayrollComponent }>(`/payroll/${subjectType}/${subjectId}/components`, payload)
    .then((r) => r.data.data);

export const updateComponent = (id: number, payload: Partial<{ name: string; type: PayrollComponentType; amount: number; isRecurring: boolean; notes: string; isActive: boolean }>) =>
  apiClient.patch<{ data: PayrollComponent }>(`/payroll/components/${id}`, payload).then((r) => r.data.data);

export const deleteComponent = (id: number) =>
  apiClient.delete(`/payroll/components/${id}`).then(() => undefined);

// Payslips
export const previewPayslip = (subjectType: PayrollSubjectType, subjectId: number, month: number, year: number) =>
  apiClient
    .get<{ data: PayslipPreview }>(`/payroll/${subjectType}/${subjectId}/preview`, { params: { month, year } })
    .then((r) => r.data.data);

export const generatePayslip = (subjectType: PayrollSubjectType, subjectId: number, month: number, year: number, notes?: string) =>
  apiClient
    .post<{ data: Payslip }>(`/payroll/${subjectType}/${subjectId}/generate`, { month, year, notes })
    .then((r) => r.data.data);

export const listPayslips = (params: { subjectType?: PayrollSubjectType; subjectId?: number; year?: number; month?: number } = {}) =>
  apiClient.get<{ data: Payslip[] }>("/payroll/payslips", { params }).then((r) => r.data.data);

export const getPayslip = (id: number) =>
  apiClient.get<{ data: Payslip }>(`/payroll/payslips/${id}`).then((r) => r.data.data);

export async function downloadPayslipPdf(id: number): Promise<void> {
  const response = await apiClient.get<Blob>(`/payroll/payslips/${id}/pdf`, {
    responseType: "blob",
  });
  const disposition = response.headers["content-disposition"] as string | undefined;
  const serverFilename = disposition?.match(/filename="([^"]+)"/)?.[1];
  const blob = new Blob([response.data], { type: "application/pdf" });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = serverFilename || `PSL-${String(id).padStart(6, "0")}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export interface MonthGenerationResult {
  generated: number;
  failed: { subjectType: PayrollSubjectType; subjectId: number; name: string; reason: string }[];
}

export const generateMonthPayslips = (month: number, year: number) =>
  apiClient
    .post<{ data: MonthGenerationResult }>("/payroll/generate-month", { month, year })
    .then((r) => r.data.data);
