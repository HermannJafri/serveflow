import apiClient from "@/services/api/client";

export type SocialCategory = "HIGHLIGHT" | "CELEBRATION";

export type SocialMediaType = "IMAGE" | "VIDEO";

export interface SocialPost {
  id: number;
  category: SocialCategory;
  mediaType: SocialMediaType;
  title: string;
  body: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
  heroName: string | null;
  heroId: number | null;
  isPublished: boolean;
  createdAt: string;
  createdBy?: { name: string };
}

export interface CreatePostPayload {
  category: SocialCategory;
  title: string;
  body?: string;
  heroName?: string;
  heroId?: number;
  isPublished?: boolean;
  image?: File;
}

function buildFormData(payload: Omit<CreatePostPayload, "image"> & { image?: File }) {
  const fd = new FormData();
  fd.append("category", payload.category);
  fd.append("title", payload.title);
  if (payload.body) fd.append("body", payload.body);
  if (payload.heroName) fd.append("heroName", payload.heroName);
  if (payload.heroId != null) fd.append("heroId", String(payload.heroId));
  fd.append("isPublished", String(payload.isPublished ?? true));
  if (payload.image) fd.append("image", payload.image);
  return fd;
}

export const socialService = {
  list: () => apiClient.get<{ data: SocialPost[] }>("/social").then((r) => r.data.data),

  create: (payload: CreatePostPayload) =>
    apiClient
      .post<{ data: SocialPost }>("/social", buildFormData(payload), {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data.data),

  update: (id: number, payload: Partial<CreatePostPayload>) =>
    apiClient
      .patch<{ data: SocialPost }>(`/social/${id}`, buildFormData(payload as CreatePostPayload), {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data.data),

  remove: (id: number) => apiClient.delete(`/social/${id}`),

  togglePublish: (id: number, isPublished: boolean) =>
    apiClient
      .patch<{ data: SocialPost }>(`/social/${id}`, buildFormData({ category: "HIGHLIGHT", title: "", isPublished }), {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data.data),
};
