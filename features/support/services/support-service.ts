import apiClient from "@/services/api/client";

export interface SupportMessage {
  id: number;
  threadId: number;
  senderType: "HERO" | "CUSTOMER" | "ADMIN";
  senderAdminId: number | null;
  text: string;
  /** A picture sent with the message (a customer's screenshot); the text may then be empty. */
  imageUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface SupportThread {
  id: number;
  heroId: number | null;
  customerId: number | null;
  participantType?: "HERO" | "CUSTOMER";
  ticketNo?: string;
  subject: string | null;
  status: "OPEN" | "CLOSED";
  lastMessageAt: string;
  lastMessage: string | null;
  unreadByAdmin: number;
  unreadByHero: number;
  unreadByCustomer: number;
  /**
   * The last word in the thread was theirs, so it is waiting on us.
   *
   * Distinct from unreadByAdmin, which opening the thread clears: a
   * conversation somebody read and did not answer is still pending.
   * Absent from an older backend, which is read as not pending.
   */
  awaitingReply?: boolean;
  closedAt: string | null;
  createdAt: string;
  hero: { id: number; name: string | null; phone: string; profilePhotoUrl: string | null; jobRoles?: { id: number; name: string }[] } | null;
  customer: { id: number; name: string | null; phone: string; profilePhotoUrl: string | null } | null;
  /**
   * The booking the ticket is about, present only on a single-thread fetch
   * (getThread) — the one named in the subject if the customer app started
   * the ticket from that booking's screen, else the customer's most recent
   * one as the best available context. Never set for a hero's own ticket.
   */
  booking?: { id: number; bookingNo: string; city: { id: number; name: string } | null } | null;
  messages?: SupportMessage[];
}

export const supportService = {
  listThreads: (status?: "OPEN" | "CLOSED") =>
    apiClient.get<{ data: SupportThread[] }>("/support/threads", { params: status ? { status } : {} })
      .then((r) => r.data.data),
  /**
   * `pending` is the badge's number: open threads whose last message is
   * theirs. `unread` is kept for an older backend that sends only that.
   */
  unreadCount: () =>
    apiClient
      .get<{ data: { unread: number; pending?: number } }>("/support/unread-count")
      .then((r) => r.data.data),
  getThread: (id: number) =>
    apiClient.get<{ data: SupportThread }>(`/support/threads/${id}`).then((r) => r.data.data),
  sendMessage: (id: number, text: string) =>
    apiClient.post<{ data: SupportMessage }>(`/support/threads/${id}/messages`, { text }).then((r) => r.data.data),
  markRead: (id: number) => apiClient.patch(`/support/threads/${id}/read`),
  closeThread: (id: number) => apiClient.patch(`/support/threads/${id}/close`),
  reopenThread: (id: number) => apiClient.patch(`/support/threads/${id}/reopen`),
  deleteThread: (id: number) => apiClient.delete(`/support/threads/${id}`),
};
