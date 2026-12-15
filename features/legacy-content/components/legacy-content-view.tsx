"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { Card, Select, Space, Tag, Typography, Modal } from "antd";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import {
  legacyContentService,
  type LegacyContentItem,
  type LegacyContentType,
} from "../services/legacy-content-service";

const { Text, Paragraph } = Typography;

const TYPE_LABELS: Record<LegacyContentType, string> = {
  BANNER: "Banner",
  BLOG_POST: "Blog Post",
  PAGE: "Page",
  FAQ: "FAQ",
  TESTIMONIAL: "Testimonial",
  CONTACT_MESSAGE: "Contact Message",
};

const TYPE_COLORS: Record<LegacyContentType, string> = {
  BANNER: "blue",
  BLOG_POST: "purple",
  PAGE: "geekblue",
  FAQ: "gold",
  TESTIMONIAL: "green",
  CONTACT_MESSAGE: "default",
};

export function LegacyContentView() {
  const [contentType, setContentType] = useState<LegacyContentType | undefined>();
  const [detail, setDetail] = useState<LegacyContentItem | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["legacy-content", contentType],
    queryFn: () => legacyContentService.list(contentType),
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <Card size="small">
        <Space>
          <Text>Filter by type:</Text>
          <Select
            allowClear
            placeholder="All types"
            style={{ width: 220 }}
            value={contentType}
            onChange={setContentType}
            options={Object.entries(TYPE_LABELS).map(([value, label]) => ({ value, label }))}
          />
        </Space>
      </Card>

      <DataTable
        rowKey="id"
        loading={isLoading}
        dataSource={items}
        onRow={(record) => ({ onClick: () => setDetail(record), style: { cursor: "pointer" } })}
        columns={[
          {
            title: "Type",
            key: "contentType",
            render: (_, r) => <Tag color={TYPE_COLORS[r.contentType]}>{TYPE_LABELS[r.contentType]}</Tag>,
            filters: Object.entries(TYPE_LABELS).map(([value, text]) => ({ value, text })),
            onFilter: (value, r) => r.contentType === value,
          },
          {
            title: "Title",
            key: "title",
            render: (_, r) => r.title || <Text type="secondary">—</Text>,
          },
          {
            title: "Preview",
            key: "body",
            render: (_, r) => (
              <Text type="secondary" ellipsis style={{ maxWidth: 400, display: "block" }}>
                {r.body ? r.body.replace(/<[^>]+>/g, " ").slice(0, 140) : "—"}
              </Text>
            ),
          },
          {
            title: "Source",
            key: "source",
            render: (_, r) => (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {r.sourceTable}#{r.sourceId}
              </Text>
            ),
          },
          {
            title: "Imported",
            key: "importedAt",
            render: (_, r) => (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {dayjs(r.importedAt).format("DD MMM YYYY")}
              </Text>
            ),
          },
        ]}
        pagination={{ pageSize: 20 }}
      />

      <Modal
        title={detail ? `${TYPE_LABELS[detail.contentType]} — ${detail.title ?? `#${detail.sourceId}`}` : ""}
        open={!!detail}
        onCancel={() => setDetail(null)}
        footer={null}
        width={640}
      >
        {detail && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {detail.body && (
              <Paragraph style={{ whiteSpace: "pre-wrap" }}>{detail.body}</Paragraph>
            )}
            <div>
              <Text strong>Raw source fields</Text>
              <pre style={{ background: "rgba(128,128,128,0.08)", padding: 12, borderRadius: 6, fontSize: 12, overflowX: "auto" }}>
                {JSON.stringify(detail.rawFields, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
