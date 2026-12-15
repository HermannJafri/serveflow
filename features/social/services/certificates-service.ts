import apiClient from "@/services/api/client";

export interface HeroCertificate {
  id: number;
  heroId: number;
  title: string;
  description: string | null;
  fileUrl: string;
  fileType: "IMAGE" | "PDF";
  thumbnailUrl: string | null;
  issuedDate: string | null;
  validUntil: string | null;
  isActive: boolean;
  createdAt: string;
  hero?: { id: number; name: string | null; phone: string };
  createdBy?: { name: string };
}

export interface CreateCertificatePayload {
  heroId: number;
  title: string;
  description?: string;
  issuedDate?: string;
  validUntil?: string;
  file: File;
}

function toFormData(p: CreateCertificatePayload) {
  const fd = new FormData();
  fd.append("heroId", String(p.heroId));
  fd.append("title", p.title);
  if (p.description) fd.append("description", p.description);
  if (p.issuedDate) fd.append("issuedDate", p.issuedDate);
  if (p.validUntil) fd.append("validUntil", p.validUntil);
  fd.append("file", p.file);
  return fd;
}

export const certificatesService = {
  list: (heroId?: number) =>
    apiClient.get<{ data: HeroCertificate[] }>("/certificates", { params: heroId ? { heroId } : {} })
      .then((r) => r.data.data),
  create: (payload: CreateCertificatePayload) =>
    apiClient.post<{ data: HeroCertificate }>("/certificates", toFormData(payload), {
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data.data),
  update: (id: number, payload: Partial<{ title: string; description: string; issuedDate: string; validUntil: string; isActive: boolean }>) =>
    apiClient.patch<{ data: HeroCertificate }>(`/certificates/${id}`, payload).then((r) => r.data.data),
  remove: (id: number) => apiClient.delete(`/certificates/${id}`),
};
