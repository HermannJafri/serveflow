import apiClient from "@/services/api/client";

export type LegacyContentType = "BANNER" | "BLOG_POST" | "PAGE" | "FAQ" | "TESTIMONIAL" | "CONTACT_MESSAGE";

export interface LegacyContentItem {
  id: number;
  contentType: LegacyContentType;
  title: string | null;
  body: string | null;
  rawFields: Record<string, unknown>;
  sourceTable: string;
  sourceId: number;
  importedAt: string;
}

export const legacyContentService = {
  list: (contentType?: LegacyContentType) =>
    apiClient
      .get<{ data: LegacyContentItem[] }>("/legacy-content", { params: contentType ? { contentType } : undefined })
      .then((r) => r.data.data),
};
