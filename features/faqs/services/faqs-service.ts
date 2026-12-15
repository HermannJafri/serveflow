import apiClient from "@/services/api/client";

export interface Faq {
  id: number;
  category: string | null;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  createdBy?: { name: string };
}

export const faqsService = {
  list: () => apiClient.get<{ data: Faq[] }>("/faqs").then((r) => r.data.data),
  create: (payload: { category?: string; question: string; answer: string; sortOrder?: number; isActive?: boolean }) =>
    apiClient.post<{ data: Faq }>("/faqs", payload).then((r) => r.data.data),
  update: (id: number, payload: Partial<{ category: string | null; question: string; answer: string; sortOrder: number; isActive: boolean }>) =>
    apiClient.patch<{ data: Faq }>(`/faqs/${id}`, payload).then((r) => r.data.data),
  remove: (id: number) => apiClient.delete(`/faqs/${id}`),
};
