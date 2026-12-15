import apiClient from "@/services/api/client";

/**
 * Admin → Social Posts → Push Notifications: the notifications the
 * system sends by itself (GET/PUT/DELETE /notifications/templates), and the
 * ones sent by hand (POST /social/push).
 */

export type NotificationAudience = "HERO" | "CUSTOMER";

export interface TemplateVariable {
  name: string;
  description: string;
  example: string;
  required?: boolean;
}

export interface NotificationTemplate {
  key: string;
  audience: NotificationAudience;
  group: string;
  label: string;
  /** When it goes out. */
  when: string;
  /** The default words. */
  title: string;
  body: string;
  variables: TemplateVariable[];
  canDisable: boolean;
  /** PUSH: a phone notification with these words. APP: the app writes it itself. */
  delivery: "PUSH" | "APP";
  note?: string;
  current: { title: string; body: string; enabled: boolean };
  changed: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

/** Mirrors the server's limits (notification-template.service.ts). */
export const TEMPLATE_TITLE_MAX = 120;
export const TEMPLATE_BODY_MAX = 480;

export function listNotificationTemplates(audience: NotificationAudience): Promise<NotificationTemplate[]> {
  return apiClient
    .get<{ data: NotificationTemplate[] }>("/notifications/templates", { params: { audience } })
    .then((r) => r.data.data);
}

export function saveNotificationTemplate(
  key: string,
  payload: { title: string; body: string; enabled: boolean },
): Promise<NotificationTemplate> {
  return apiClient
    .put<{ data: NotificationTemplate }>(`/notifications/templates/${encodeURIComponent(key)}`, payload)
    .then((r) => r.data.data);
}

export function resetNotificationTemplate(key: string): Promise<NotificationTemplate> {
  return apiClient
    .delete<{ data: NotificationTemplate }>(`/notifications/templates/${encodeURIComponent(key)}`)
    .then((r) => r.data.data);
}

export type BroadcastAudience = "ALL" | "CITY" | "CITIES" | "HUB";

/** Which customers, within the cities chosen (backend social/push-audience.ts). */
export type CustomerSegment = "NEVER_BOOKED" | "BOOKED_BEFORE" | "INACTIVE_30D" | "NEW_7D";

export const SEGMENT_OPTIONS: { value: CustomerSegment | "ALL"; label: string }[] = [
  { value: "ALL", label: "All of them" },
  { value: "NEVER_BOOKED", label: "Never booked" },
  { value: "BOOKED_BEFORE", label: "Have booked before" },
  { value: "INACTIVE_30D", label: "Not opened the app in 30 days" },
  { value: "NEW_7D", label: "Joined in the last 7 days" },
];

export interface PushLog {
  id: number;
  title: string;
  body: string;
  imageUrl: string | null;
  target: NotificationAudience;
  audience: BroadcastAudience | "SPECIFIC";
  audienceId: number | null;
  /** The city, the cities (comma-separated) or the hub. */
  audienceName: string | null;
  segment?: CustomerSegment | null;
  segmentLabel?: string | null;
  /** The customer app screen a tap opens. */
  route?: string | null;
  /** Phones Firebase accepted it for. */
  sentCount: number;
  failedCount: number;
  /** People it was sent to. 0 on broadcasts from before this was kept. */
  recipientCount: number;
  /** Taps reported by the app — only newer app versions report them. */
  openedCount: number;
  /**
   * Customers who used the app within two hours of the send, tapped or not.
   * Null for heroes and for older broadcasts.
   */
  appOpenedCount: number | null;
  sentBy: string | null;
  createdAt: string;
}

export function listPushHistory(
  target: NotificationAudience,
  page = 1,
  pageSize = 20,
): Promise<{ total: number; page: number; pageSize: number; items: PushLog[] }> {
  return apiClient
    .get<{ data: { total: number; page: number; pageSize: number; items: PushLog[] } | PushLog[] }>(
      "/social/push/history",
      { params: { target, page, pageSize } },
    )
    .then((r) => {
      const data = r.data.data;
      // A backend from before paging answers with the latest 50 as a list.
      return Array.isArray(data) ? { total: data.length, page: 1, pageSize: data.length, items: data } : data;
    });
}

/** Who and where, as the send and the preview both take it. */
export interface BroadcastReach {
  target: NotificationAudience;
  audience: BroadcastAudience;
  /** HUB: the hub. */
  audienceId?: number;
  /** CITIES: the cities. */
  cityIds?: number[];
  segment?: CustomerSegment;
  /** Customers: the app screen a tap opens. */
  route?: string;
}

export interface BroadcastPreview {
  people: number;
  phones: number;
  byCity: { cityId: number | null; city: string | null; people: number }[];
}

/** Who a notification would reach, before it is sent. */
export function previewBroadcast(reach: BroadcastReach): Promise<BroadcastPreview> {
  return apiClient.post<{ data: BroadcastPreview }>("/social/push/preview", reach).then((r) => r.data.data);
}

export interface PushReport {
  id: number;
  title: string;
  body: string;
  target: NotificationAudience;
  route: string | null;
  createdAt: string;
  recipients: number;
  phones: number;
  delivered: number;
  failed: number;
  opened: number;
  /** Customers only: used the app within 2 hours of the send. */
  appOpened: number | null;
  byCity: { cityId: number | null; city: string | null; recipients: number; opened: number; appOpened: number | null }[];
  people: { name: string | null; phone: string | null; city: string | null; openedAt: string | null; appOpened: boolean | null }[];
  /** How many of the recipients are in `people` (at most 5000). */
  peopleListed: number;
}

/** One broadcast in full: reach, taps, city by city, and who it went to. */
export function getPushReport(id: number): Promise<PushReport> {
  return apiClient.get<{ data: PushReport }>(`/social/push/${id}/report`).then((r) => r.data.data);
}

export function sendBroadcast(input: BroadcastReach & {
  title: string;
  body: string;
  image?: File;
}): Promise<{ sent: number; failed: number; targets: number; recipients?: number }> {
  const form = new FormData();
  form.append("target", input.target);
  form.append("title", input.title);
  form.append("body", input.body);
  form.append("audience", input.audience);
  if (input.audienceId) form.append("audienceId", String(input.audienceId));
  if (input.cityIds?.length) form.append("cityIds", input.cityIds.join(","));
  if (input.segment) form.append("segment", input.segment);
  if (input.route) form.append("route", input.route);
  if (input.image) form.append("image", input.image);
  return apiClient
    .post<{ data: { sent: number; failed: number; targets: number; recipients?: number } }>("/social/push", form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data.data);
}
