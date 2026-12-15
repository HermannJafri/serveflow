import apiClient from "@/services/api/client";

export interface TrainingVideo {
  id: number;
  categoryId: number;
  title: string;
  description: string | null;
  videoUrl: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  sortOrder: number;
  isPublished: boolean;
  createdAt: string;
  category: { id: number; name: string };
  createdBy?: { name: string };
}

export interface CreateTrainingPayload {
  categoryId: number;
  title: string;
  description?: string;
  video?: File;
  thumbnail?: File;
  durationSeconds?: number;
  sortOrder?: number;
  isPublished?: boolean;
}

function buildFormData(payload: Omit<CreateTrainingPayload, "video" | "thumbnail"> & { video?: File; thumbnail?: File }) {
  const fd = new FormData();
  fd.append("categoryId", String(payload.categoryId));
  fd.append("title", payload.title);
  if (payload.description) fd.append("description", payload.description);
  if (payload.durationSeconds != null) fd.append("durationSeconds", String(payload.durationSeconds));
  if (payload.sortOrder != null) fd.append("sortOrder", String(payload.sortOrder));
  fd.append("isPublished", String(payload.isPublished ?? true));
  if (payload.video) fd.append("video", payload.video);
  if (payload.thumbnail) fd.append("thumbnail", payload.thumbnail);
  return fd;
}

export const trainingService = {
  list: () =>
    apiClient.get<{ data: TrainingVideo[] }>("/training").then((r) => r.data.data),

  create: (payload: CreateTrainingPayload) =>
    apiClient
      .post<{ data: TrainingVideo }>("/training", buildFormData(payload), {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data.data),

  update: (id: number, payload: Partial<CreateTrainingPayload>) =>
    apiClient
      .patch<{ data: TrainingVideo }>(`/training/${id}`, buildFormData(payload as CreateTrainingPayload), {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data.data),

  remove: (id: number) => apiClient.delete(`/training/${id}`),

  togglePublish: (id: number, isPublished: boolean, categoryId: number, title: string) =>
    apiClient
      .patch<{ data: TrainingVideo }>(`/training/${id}`, buildFormData({ categoryId, title, isPublished }), {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data.data),
};
