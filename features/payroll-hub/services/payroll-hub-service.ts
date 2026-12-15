import apiClient from "@/services/api/client";

export type PayGroup = "EMPLOYEE" | "HERO";
export type PayRunStatus = "DRAFT" | "IN_REVIEW" | "LOCKED" | "PAID";
export type LineSource = "BASE" | "COMMISSION" | "LOP" | "COMPONENT" | "STRUCTURE" | "WALLET" | "ADJUSTMENT" | "STATUTORY";

export interface PayrollConfig {
  features: {
    attendanceLop: boolean;
    paidOffDays: boolean;
    heroIncentives: boolean;
    heroPenalties: boolean;
    personComponents: boolean;
    structures: boolean;
    adjustments: boolean;
    statutory: boolean;
    selfService: boolean;
    approvalRequired: boolean;
    roundNet: boolean;
  };
  statutory: {
    pfRate: number;
    pfWageCeiling: number;
    esiRate: number;
    esiGrossLimit: number;
    ptAmount: number;
    ptGrossThreshold: number;
  };
  payDay: number;
  varianceAlertPercent: number;
}

export interface PayRun {
  id: number;
  group: PayGroup;
  year: number;
  month: number;
  status: PayRunStatus;
  headcount: number;
  grossTotal: number;
  deductionsTotal: number;
  netTotal: number;
  notes: string | null;
  computedAt: string | null;
  submittedAt: string | null;
  lockedAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface PayLine {
  code: string;
  label: string;
  kind: "EARNING" | "DEDUCTION";
  amount: number;
  source: LineSource;
  explanation: string;
}

export interface ItemSnapshot {
  gross: number;
  deductions: number;
  net: number;
  lines: PayLine[];
  attendance: {
    workingDays: number;
    presentDays: number;
    fullDays: number;
    halfDays: number;
    absentDays: number;
    lopDays: number;
    perDaySalary: number;
  };
  payType: "SALARY" | "COMMISSION";
  monthlySalary: number;
  commission: { jobs: number; percentage: number | null } | null;
  structureName: string | null;
  payoutMethod: "BANK" | "UPI" | "CASH";
  payee: { accountName: string | null; accountNumber: string | null; ifsc: string | null; upiId: string | null };
  warnings: string[];
  /** `at`: when it was earned or charged; missing on runs calculated before it was recorded. */
  walletEntries: { id: number; kind: "INCENTIVE" | "PENALTY"; label: string; amount: number; at?: string | null }[];
  info: { code: string | null; hub: string | null; city: string | null; role: string | null };
  /** Staff days that cost pay; missing on runs calculated before it was recorded. */
  unpaidDays?: UnpaidDay[];
}

export interface UnpaidDay {
  day: string;
  what: "half" | "absent" | "half absent" | "unpaid leave" | "late";
  /** The unpaid part of the day: 1 or 0.5. */
  share: number;
}

export type CoverLeaveType = "CASUAL" | "SICK" | "PAID" | "COMP_OFF";
export interface LeaveLeft {
  type: CoverLeaveType;
  allotted: number;
  used: number;
  left: number;
}

export interface PayRunItem {
  id: number;
  subjectType: PayGroup;
  subjectId: number;
  name: string;
  status: "INCLUDED" | "HELD";
  /** Where this person's pay stands; cities are reviewed and locked on their own. */
  stage: "DRAFT" | "IN_REVIEW" | "LOCKED";
  holdReason: string | null;
  gross: number;
  deductions: number;
  net: number;
  previousNet: number | null;
  variancePercent: number | null;
  warnings: string[];
  payslipId: number | null;
  paidAt: string | null;
  paymentRef: string | null;
  snapshot: ItemSnapshot | null;
}

export interface PayRunAdjustment {
  id: number;
  subjectType: PayGroup;
  subjectId: number;
  kind: "EARNING" | "DEDUCTION";
  label: string;
  amount: number;
  note: string | null;
  createdAt: string;
}

export interface PayRunDetail {
  run: PayRun;
  config: PayrollConfig;
  /** Each city in view and where its pay stands. */
  cities: { city: string; people: number; status: PayRunStatus }[];
  items: PayRunItem[];
  adjustments: PayRunAdjustment[];
  notOnPayroll: { subjectId: number; name: string; code: string | null; reason: string }[];
  previous: PayRun | null;
  summary: { included: number; held: number; withWarnings: number; paid: number; lop: number; adjustmentsTotal: number };
  audit: { id: number; action: string; detail: string | null; actorName: string | null; createdAt: string; subjectId: number | null }[];
}

export interface PayrollOverview {
  year: number;
  month: number;
  config: PayrollConfig;
  runs: { staff: PayRun | null; heroes: PayRun | null };
  headcount: {
    staff: { onPayroll: number; total: number };
    heroes: { onPayroll: number; total: number; salary: number; commission: number };
  };
  monthlyCommitted: number;
  trend: { year: number; month: number; staff: number; heroes: number }[];
  attention: { staffWithoutSalary: number; heroesWithoutSalary: number; staffWithoutPayee: number; heroesWithoutPayee: number; noWeeklyOff?: boolean };
  recentRuns: PayRun[];
}

export interface PayProfile {
  onPayroll: boolean;
  structureId: number | null;
  payoutMethod: "BANK" | "UPI" | "CASH" | null;
  pfEnabled: boolean;
  esiEnabled: boolean;
  ptEnabled: boolean;
}

export interface PayrollPerson {
  subjectType: PayGroup;
  subjectId: number;
  name: string;
  code: string | null;
  hub: string | null;
  city: string | null;
  role: string | null;
  designation: string | null;
  photoUrl: string | null;
  joiningDate: string | null;
  payType: "SALARY" | "COMMISSION";
  monthlySalary: number;
  commissionPercentage: number | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  upiId: string | null;
  profile: PayProfile;
  payoutMethod: "BANK" | "UPI" | "CASH";
  structureName: string | null;
  payable: boolean;
  hasBank: boolean;
  hasUpi: boolean;
  lastPayslip: { net: number; month: number; year: number } | null;
  revisionCount: number;
}

export interface CompensationRevision {
  id: number;
  effectiveFrom: string;
  payType: "SALARY" | "COMMISSION";
  monthlySalary: number | null;
  commissionPercentage: number | null;
  previousSalary: number | null;
  reason: string | null;
  createdAt: string;
}

export interface StructureComponent {
  name: string;
  type: "ALLOWANCE" | "DEDUCTION";
  calc: "FIXED" | "PERCENT_OF_BASE";
  value: number;
}

export interface SalaryStructure {
  id: number;
  name: string;
  description: string | null;
  appliesTo: PayGroup | null;
  components: StructureComponent[];
  isActive: boolean;
  assignedCount: number;
}

export interface CostBreakdown {
  run: PayRun;
  byHub: { key: string; people: number; gross: number; net: number }[];
  byCity: { key: string; people: number; gross: number; net: number }[];
  byRole: { key: string; people: number; gross: number; net: number }[];
  bySource: { source: LineSource; earnings: number; deductions: number }[];
}

const d = <T>(p: Promise<{ data: { data: T } }>) => p.then((r) => r.data.data);

export const getPayrollConfig = () => d<PayrollConfig>(apiClient.get("/payroll/hub/config"));
export const savePayrollConfig = (config: Partial<PayrollConfig>) => d<PayrollConfig>(apiClient.put("/payroll/hub/config", config));
// `cityId` narrows a read to the people working in that city (payroll-city.tsx).
export const getPayrollOverview = (year: number, month: number, cityId?: number) =>
  d<PayrollOverview>(apiClient.get("/payroll/hub/overview", { params: { year, month, cityId } }));

export const listPayRuns = (year?: number, cityId?: number) =>
  d<PayRun[]>(apiClient.get("/payroll/hub/runs", { params: { year, cityId } }));
export const openPayRun = (group: PayGroup, year: number, month: number) =>
  d<PayRun>(apiClient.post("/payroll/hub/runs", { group, year, month }));
export const getPayRun = (id: number, cityId?: number) =>
  d<PayRunDetail>(apiClient.get(`/payroll/hub/runs/${id}`, { params: { cityId } }));
// Recalculate, review, lock and unlock move only the city in `cityId`; without
// it, every city the viewer covers.
export const recalculatePayRun = (id: number, cityId?: number) =>
  d<{ calculated: number; failures: { name: string; reason: string }[] }>(apiClient.post(`/payroll/hub/runs/${id}/recalculate`, undefined, { params: { cityId } }));
export const submitPayRun = (id: number, cityId?: number) => d(apiClient.post(`/payroll/hub/runs/${id}/submit`, undefined, { params: { cityId } }));
/** Remove a run so its month can be generated again. Approvers; a locked run, super admin only. */
export const deletePayRun = (id: number, cityId?: number) =>
  d<{ deleted: boolean; payslipsRemoved: number }>(apiClient.delete(`/payroll/hub/runs/${id}`, { params: { cityId } }));
export const reopenPayRun = (id: number, cityId?: number) => d(apiClient.post(`/payroll/hub/runs/${id}/reopen`, undefined, { params: { cityId } }));
export const lockPayRun = (id: number, cityId?: number) =>
  d<{ payslips: number }>(apiClient.post(`/payroll/hub/runs/${id}/lock`, undefined, { params: { cityId } }));
export const markPayRunPaid = (id: number, body: { itemIds?: number[]; paymentRef?: string; unpaid?: boolean }, cityId?: number) =>
  d<{ remaining: number }>(apiClient.post(`/payroll/hub/runs/${id}/pay`, body, { params: { cityId } }));
export const updatePayRunNotes = (id: number, notes: string) => d(apiClient.patch(`/payroll/hub/runs/${id}/notes`, { notes }));
export const addPayRunAdjustment = (
  id: number,
  body: { subjectId: number; kind: "EARNING" | "DEDUCTION"; label: string; amount: number; note?: string },
) => d(apiClient.post(`/payroll/hub/runs/${id}/adjustments`, body));
export const removePayRunAdjustment = (id: number, adjustmentId: number) =>
  d(apiClient.delete(`/payroll/hub/runs/${id}/adjustments/${adjustmentId}`));
/** A commission hero's month priced at another rate (nothing is saved). */
export interface CommissionAtRate {
  percentage: number;
  jobs: number;
  current: number;
  atRate: number;
  difference: number;
  unknownRate: number;
  byRate: { rate: number; jobs: number; amount: number }[];
}
export const getCommissionAtRate = (id: number, itemId: number, percentage: number) =>
  d<CommissionAtRate>(apiClient.get(`/payroll/hub/runs/${id}/items/${itemId}/commission-at-rate`, { params: { percentage } }));
export const holdPayRunItem = (id: number, itemId: number, held: boolean, reason?: string) =>
  d(apiClient.patch(`/payroll/hub/runs/${id}/items/${itemId}/hold`, { held, reason }));
/** A staff member's leave left this leave year, for covering an unpaid day in the run. */
export const getLeaveLeft = (id: number, itemId: number) =>
  d<LeaveLeft[]>(apiClient.get(`/payroll/hub/runs/${id}/items/${itemId}/leave`));
/** Puts one unpaid day against that leave: an approved leave is written and the person recalculated. */
export const coverDayWithLeave = (id: number, itemId: number, day: string, type: CoverLeaveType) =>
  d<{ leaveId: number; days: number }>(apiClient.post(`/payroll/hub/runs/${id}/items/${itemId}/leave`, { day, type }));
export interface TierCorrectionDay {
  heroId: number;
  name: string;
  day: string;
  kept: { target: number; amount: number };
  removed: { id: number; target: number; amount: number }[];
  locked: { id: number; target: number; amount: number }[];
  excess: number;
  lockedExcess: number;
}
/** Hero runs: days that paid more than one tier bonus, and what correcting them takes back. */
export const getTierCorrection = (id: number) =>
  d<{ days: TierCorrectionDay[]; heroes: number; excess: number; lockedExcess: number }>(apiClient.get(`/payroll/hub/runs/${id}/tier-correction`));
export const applyTierCorrection = (id: number) =>
  d<{ removed: number; excess: number; heroes: number }>(apiClient.post(`/payroll/hub/runs/${id}/tier-correction`));
export const getCostBreakdown = (id: number, cityId?: number) =>
  d<CostBreakdown>(apiClient.get(`/payroll/hub/runs/${id}/breakdown`, { params: { cityId } }));

async function download(url: string, fallbackName: string, params?: Record<string, unknown>) {
  const response = await apiClient.get(url, { responseType: "blob", params });
  const disposition = String(response.headers["content-disposition"] ?? "");
  const name = /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? fallbackName;
  const href = URL.createObjectURL(response.data as Blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
  URL.revokeObjectURL(href);
}
export const downloadBankFile = (id: number, cityId?: number) =>
  download(`/payroll/hub/runs/${id}/bank-file`, "payout.csv", { cityId });
export const downloadRegister = (id: number, cityId?: number) =>
  download(`/payroll/hub/runs/${id}/register`, "register.xlsx", { cityId });
export const downloadPayslip = (payslipId: number) => download(`/payroll/payslips/${payslipId}/pdf`, "payslip.pdf");
export const downloadMyPayslip = (payslipId: number) => download(`/hra/me/payslips/${payslipId}/pdf`, "payslip.pdf");

export const listPayrollPeople = (group: PayGroup, cityId?: number) =>
  d<PayrollPerson[]>(apiClient.get("/payroll/hub/people", { params: { group, cityId } }));
export const updatePayProfile = (group: PayGroup, subjectId: number, body: Partial<PayProfile> & { notes?: string }) =>
  d(apiClient.patch(`/payroll/hub/people/${group}/${subjectId}/profile`, body));
export const listRevisions = (group: PayGroup, subjectId: number) =>
  d<CompensationRevision[]>(apiClient.get(`/payroll/hub/people/${group}/${subjectId}/revisions`));
export const createRevision = (
  group: PayGroup,
  subjectId: number,
  body: { effectiveFrom: string; payType: "SALARY" | "COMMISSION"; monthlySalary?: number; commissionPercentage?: number; reason?: string },
) => d(apiClient.post(`/payroll/hub/people/${group}/${subjectId}/revisions`, body));
export const deleteRevision = (id: number) => d(apiClient.delete(`/payroll/hub/revisions/${id}`));

export const listStructures = () => d<SalaryStructure[]>(apiClient.get("/payroll/hub/structures"));
export const saveStructure = (
  id: number | null,
  body: Partial<Pick<SalaryStructure, "name" | "description" | "appliesTo" | "components" | "isActive">>,
) => d(id ? apiClient.patch(`/payroll/hub/structures/${id}`, body) : apiClient.post("/payroll/hub/structures", body));

export interface MyPay {
  enabled: boolean;
  employee?: { id: number; name: string; employeeCode: string | null; designation: string | null };
  monthlySalary?: number;
  structureName?: string | null;
  breakup?: { label: string; kind: "EARNING" | "DEDUCTION"; amount: number }[];
  payout?: { method: string; account: string | null; upiId: string | null };
  revisions?: { effectiveFrom: string; monthlySalary: number | null; previousSalary: number | null; reason: string | null }[];
  payslips?: {
    id: number; month: number; year: number; gross: number; deductions: number; net: number;
    workingDays: number; presentDays: number;
    lines: { name: string; type: "ALLOWANCE" | "DEDUCTION"; amount: number; explanation?: string }[];
  }[];
}
export const getMyPay = () => d<MyPay>(apiClient.get("/hra/me/pay"));
