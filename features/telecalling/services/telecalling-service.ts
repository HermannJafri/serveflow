import apiClient from "@/services/api/client";
import type { ApiResponse } from "@/types";
import type {
  Agent, AssignMode, Audience, CallPayload, Campaign, CampaignDetail, CampaignStatus, CustomerFilters, CustomerPreview,
  Lead, LeadCall, MyLeadsPage, MyView, Person, SheetPreview, TeamReport, TelecallingMeta,
} from "../types";

const data = <T,>(r: { data: ApiResponse<T> }) => r.data.data as T;

export const getMeta = () => apiClient.get<ApiResponse<TelecallingMeta>>("/telecalling/meta").then(data);
export const listStates = () => apiClient.get<ApiResponse<Person[]>>("/telecalling/states").then(data);
export const listAgents = () => apiClient.get<ApiResponse<Agent[]>>("/telecalling/agents").then(data);

/** Each telecaller's calls, outcomes and bookings over India days `from`..`to` (managers only). */
export const getTeamReport = (from: string, to: string, stateId?: number) =>
  apiClient
    .get<ApiResponse<TeamReport>>("/telecalling/report", { params: { from, to, ...(stateId ? { stateId } : {}) } })
    .then(data);
export const listServices = () => apiClient.get<ApiResponse<Person[]>>("/telecalling/services").then(data);
export const listCities = (stateId?: number | null) =>
  apiClient.get<ApiResponse<(Person & { stateId: number })[]>>("/telecalling/cities", { params: stateId ? { stateId } : undefined }).then(data);

/** How many customers the filters take, and the first few of them. */
export const previewCustomers = (filters: CustomerFilters & { stateId: number | null }) =>
  apiClient.post<ApiResponse<CustomerPreview>>("/telecalling/customers/preview", filters).then(data);

/** A customer campaign topped up with the customers who match it now. */
export const syncCampaign = (id: number) =>
  apiClient.post<ApiResponse<{ added: number }>>(`/telecalling/campaigns/${id}/sync`).then((r) => r.data);

/** The file read back row by row. Nothing is saved. */
export function previewSheet(file: File): Promise<SheetPreview> {
  const form = new FormData();
  form.append("file", file);
  return apiClient
    .post<ApiResponse<SheetPreview>>("/telecalling/import/preview", form, { headers: { "Content-Type": "multipart/form-data" } })
    .then(data);
}

export interface LeadRow { name: string; phone: string; city: string | null }

export const listCampaigns = () => apiClient.get<ApiResponse<Campaign[]>>("/telecalling/campaigns").then(data);
export const getCampaign = (id: number) => apiClient.get<ApiResponse<CampaignDetail>>(`/telecalling/campaigns/${id}`).then(data);

export function createCampaign(payload: {
  name: string; audience: Audience; stateId: number | null; notes?: string; agentIds: number[];
  assignMode: AssignMode;
  source: "CUSTOMERS" | "EXCEL";
  leads?: LeadRow[];
  customerFilters?: CustomerFilters;
}) {
  return apiClient.post<ApiResponse<{ id: number; added: number }>>("/telecalling/campaigns", payload).then((r) => r.data);
}

export function updateCampaign(id: number, payload: { name?: string; status?: CampaignStatus; notes?: string | null; assignMode?: AssignMode }) {
  return apiClient.patch<ApiResponse<{ id: number }>>(`/telecalling/campaigns/${id}`, payload).then((r) => r.data);
}

export function addCampaignLeads(id: number, leads: LeadRow[]) {
  return apiClient.post<ApiResponse<{ added: number; skipped: number }>>(`/telecalling/campaigns/${id}/leads`, { leads }).then((r) => r.data);
}

/** One number typed in by hand; the lead it already was when the campaign has it. */
export function addOneLead(id: number, payload: { name?: string; phone: string; cityId: number | "OTHER"; city?: string; assignedToId?: number }) {
  return apiClient
    .post<ApiResponse<{ lead: Lead; existed: boolean }>>(`/telecalling/campaigns/${id}/leads/one`, payload)
    .then((r) => ({ message: r.data.message, data: r.data.data as { lead: Lead; existed: boolean } }));
}

/** Leads added on `addedOn` (India day) that nobody has called. Without confirm it only counts them. */
export function removeCampaignLeads(id: number, addedOn: string, confirm = false) {
  return apiClient
    .post<ApiResponse<{ count?: number; removed?: number; kept: number }>>(`/telecalling/campaigns/${id}/leads/remove`, { addedOn, confirm })
    .then((r) => r.data);
}

export function setCampaignAgents(id: number, userIds: number[]) {
  return apiClient.put<ApiResponse<{ agentIds: number[] }>>(`/telecalling/campaigns/${id}/agents`, { userIds }).then((r) => r.data);
}

export function listCampaignLeads(id: number, params: { page: number; pageSize: number; outcome?: string; assignedToId?: string; search?: string }) {
  return apiClient
    .get<ApiResponse<{ items: Lead[]; total: number; page: number; pageSize: number }>>(`/telecalling/campaigns/${id}/leads`, { params })
    .then(data);
}

export function listMyLeads(params: { view: MyView; page: number; pageSize: number; search?: string; campaignId?: number }) {
  return apiClient.get<ApiResponse<MyLeadsPage>>("/telecalling/my/leads", { params }).then(data);
}

export const listLeadCalls = (leadId: number) =>
  apiClient.get<ApiResponse<LeadCall[]>>(`/telecalling/leads/${leadId}/calls`).then(data);

export function logCall(leadId: number, payload: CallPayload) {
  return apiClient.post<ApiResponse<Lead>>(`/telecalling/leads/${leadId}/calls`, payload).then(data);
}
