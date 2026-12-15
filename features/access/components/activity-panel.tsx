"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Table, Tag, Tooltip, type TableProps } from "antd";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { getAccessCatalog, listAccessAudit, type AccessAuditRow } from "../services/access-service";

dayjs.extend(relativeTime);

const TARGET_LABEL: Record<string, { label: string; color: string }> = {
  ROLE: { label: "Role", color: "purple" },
  USER: { label: "Person", color: "blue" },
  SYSTEM: { label: "System", color: "default" },
};

/** Who changed which access, when — every role and person change. */
export function ActivityPanel() {
  const [page, setPage] = useState(1);
  const auditQ = useQuery({
    queryKey: ["access", "audit", page],
    queryFn: () => listAccessAudit({ page, limit: 20 }),
    placeholderData: keepPreviousData,
  });
  const catalogQ = useQuery({ queryKey: ["access", "catalog"], queryFn: getAccessCatalog, staleTime: 5 * 60_000 });
  const labelOf = useMemo(() => {
    const map = new Map((catalogQ.data ?? []).map((node) => [node.key, node.label]));
    return (key: string) => map.get(key) ?? key;
  }, [catalogQ.data]);

  const columns: TableProps<AccessAuditRow>["columns"] = [
    {
      title: "When",
      dataIndex: "createdAt",
      width: 170,
      render: (value: string) => (
        <Tooltip title={dayjs(value).format("D MMM YYYY, h:mm:ss A")}>
          <span>{dayjs(value).fromNow()}</span>
        </Tooltip>
      ),
    },
    {
      title: "By",
      key: "actor",
      width: 180,
      render: (_, row) => row.actor ? <span>{row.actor.name}<span className="access-muted"> · {row.actor.username}</span></span> : <span className="access-muted">System</span>,
    },
    {
      title: "What changed",
      key: "summary",
      render: (_, row) => {
        const target = TARGET_LABEL[row.targetType] ?? { label: row.targetType, color: "default" };
        return (
          <span className="access-audit-summary">
            <Tag color={target.color}>{target.label}</Tag>
            {row.summary}
          </span>
        );
      },
    },
  ];

  const hasDetail = (row: AccessAuditRow) =>
    !!row.details && (
      (row.details.added?.length ?? 0) > 0 ||
      (row.details.removed?.length ?? 0) > 0 ||
      (row.details.overrides?.allow?.length ?? 0) > 0 ||
      (row.details.overrides?.deny?.length ?? 0) > 0
    );

  return (
    <Table<AccessAuditRow>
      rowKey="id"
      size="middle"
      loading={auditQ.isFetching && !auditQ.data}
      dataSource={auditQ.data?.rows ?? []}
      columns={columns}
      scroll={{ x: 800 }}
      expandable={{
        rowExpandable: hasDetail,
        expandedRowRender: (row) => (
          <div className="access-audit-detail">
            <KeyList title="Added" tone="success" keys={row.details?.added ?? row.details?.overrides?.allow ?? []} labelOf={labelOf} />
            <KeyList title="Removed" tone="error" keys={row.details?.removed ?? row.details?.overrides?.deny ?? []} labelOf={labelOf} />
          </div>
        ),
      }}
      pagination={{
        current: page,
        pageSize: 20,
        total: auditQ.data?.total ?? 0,
        onChange: setPage,
        showSizeChanger: false,
        hideOnSinglePage: true,
      }}
      locale={{ emptyText: "No access changes yet" }}
    />
  );
}

function KeyList({ title, tone, keys, labelOf }: { title: string; tone: "success" | "error"; keys: string[]; labelOf: (key: string) => string }) {
  if (keys.length === 0) return null;
  return (
    <div className="access-audit-keys">
      <span className="access-audit-keys-title">{title}</span>
      <span className="access-scope-chips">
        {keys.map((key) => (
          <Tooltip key={key} title={key}>
            <Tag color={tone}>{labelOf(key)}</Tag>
          </Tooltip>
        ))}
      </span>
    </div>
  );
}
