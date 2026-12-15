import apiClient from "@/services/api/client";

/** The numeric knobs a rule can have. Each rule reads only some of them. */
export type IncentiveRuleField =
  | "amount"
  | "minMinutesEarly"
  | "withinSeconds"
  | "graceMinutes"
  | "ratePerHour"
  | "windowDays"
  | "topN";

export interface IncentiveRuleValues {
  enabled: boolean;
  amount: number | null;
  minMinutesEarly: number | null;
  withinSeconds: number | null;
  graceMinutes: number | null;
  ratePerHour: number | null;
  windowDays: number | null;
  topN: number | null;
}

/** A stored rule: the common one (no state) or one state's replacement for it. */
export interface IncentiveRule extends IncentiveRuleValues {
  id: number;
  ruleKey: string;
  stateId: number | null;
  state: { id: number; name: string; code: string } | null;
  updatedAt: string;
}

/** What the backend knows about each rule it can run, independent of any row. */
export interface IncentiveRuleCatalogEntry {
  ruleKey: string;
  label: string;
  description: string;
  fields: IncentiveRuleField[];
  /** Paid in equal shares to everyone who worked the booking. */
  splitAcrossTeam: boolean;
}

export interface IncentiveRulesResponse {
  rules: IncentiveRule[];
  states: { id: number; name: string; code: string }[];
  catalog: IncentiveRuleCatalogEntry[];
}

export type IncentiveRuleUpdate = Partial<IncentiveRuleValues>;

export const listIncentiveRules = () =>
  apiClient
    .get<{ data: IncentiveRulesResponse }>("/incentive-rules")
    .then((r) => r.data.data);

export const updateIncentiveRule = (id: number, payload: IncentiveRuleUpdate) =>
  apiClient
    .patch<{ data: IncentiveRule }>(`/incentive-rules/${id}`, payload)
    .then((r) => r.data.data);

/** A state's own version of a rule. Unset values start from the common rule. */
export const createIncentiveRuleOverride = (
  payload: { ruleKey: string; stateId: number } & IncentiveRuleUpdate,
) =>
  apiClient
    .post<{ data: IncentiveRule }>("/incentive-rules", payload)
    .then((r) => r.data.data);

/** Removes a state's version, so the state goes back to the common rule. */
export const deleteIncentiveRule = (id: number) =>
  apiClient.delete(`/incentive-rules/${id}`).then(() => undefined);

/** The switch over every automatic incentive rule and revenue tier plan. */
export const getIncentivesMaster = () =>
  apiClient
    .get<{ data: { enabled: boolean } }>("/incentive-rules/master")
    .then((r) => r.data.data);

export const setIncentivesMaster = (enabled: boolean) =>
  apiClient
    .put<{ data: { enabled: boolean } }>("/incentive-rules/master", { enabled })
    .then((r) => r.data.data);
