"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Avatar, Card, Input, Select, Space, Tag, Tooltip, Typography, type TableProps } from "antd";
import { UserOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { listAttendanceRequests, type AttendanceRequest } from "../services/hero-hra-service";

const { Text } = Typography;

const KIND_LABEL: Record<AttendanceRequest["kind"], string> = {
  EARLY_PUNCH_OUT: "Leave early",
  PUNCH_IN_AGAIN: "Punch in again",
  LATE_PUNCH_IN: "Punch in late",
};

const STATUS: Record<Exclude<AttendanceRequest["status"], "PENDING">, { label: string; color: string; hint: string }> = {
  APPROVED: { label: "Approved", color: "green", hint: "Approved; the hero has not used it yet." },
  USED: { label: "Approved · used", color: "green", hint: "Approved, and the hero punched in on it." },
  REJECTED: { label: "Rejected", color: "red", hint: "Rejected at the office." },
  CANCELLED: { label: "Withdrawn", color: "default", hint: "The hero withdrew it, or the day ended before anyone decided." },
};

type StatusFilter = "ALL" | keyof typeof STATUS;

/** "15 Oct, 10:18 am" in India time. */
function when(iso: string | null | undefined): string {
  return iso ? dayjs(iso).format("D MMM, h:mm a") : "—";
}

/**
 * Every request that has been answered, newest first, with who answered it
 * and when: the office's record of who approved or rejected what. The latest
 * 200 requests (the server's limit).
 */
export function AttendanceRequestHistory() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");

  const { data, isLoading } = useQuery({
    queryKey: ["attendance-requests", "history"],
    queryFn: () => listAttendanceRequests("ALL"),
  });

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (data ?? []).filter((r) => {
      if (r.status === "PENDING") return false; // those are in the panel above
      if (status !== "ALL" && r.status !== status) return false;
      if (!needle) return true;
      return [r.hero?.name, r.hero?.phone, r.decidedBy?.name, r.reason].some((v) => v?.toLowerCase().includes(needle));
    });
  }, [data, search, status]);

  const columns: TableProps<AttendanceRequest>["columns"] = [
    {
      title: "Hero",
      render: (_, r) => (
        <Space>
          <Avatar size={28} src={r.hero?.profilePhotoUrl ?? undefined} icon={<UserOutlined />} />
          <div>
            <Text strong style={{ fontSize: 13 }}>{r.hero?.name ?? `Hero #${r.heroId}`}</Text>
            <div><Text type="secondary" style={{ fontSize: 11 }}>{r.hero?.phone}</Text></div>
          </div>
        </Space>
      ),
    },
    { title: "Asked to", width: 130, render: (_, r) => KIND_LABEL[r.kind] },
    { title: "Reason", dataIndex: "reason" },
    {
      title: "Asked",
      width: 140,
      render: (_, r) => <Text style={{ fontSize: 12 }}>{when(r.createdAt)}</Text>,
    },
    {
      title: "Result",
      width: 140,
      render: (_, r) => {
        const s = STATUS[r.status as keyof typeof STATUS];
        return s ? <Tooltip title={s.hint}><Tag color={s.color} style={{ marginInlineEnd: 0 }}>{s.label}</Tag></Tooltip> : <Tag>{r.status}</Tag>;
      },
    },
    {
      title: "Decided by",
      width: 190,
      render: (_, r) =>
        r.decidedById == null && !r.decidedBy ? (
          <Text type="secondary" style={{ fontSize: 12 }}>—</Text>
        ) : (
          <div>
            <Text strong style={{ fontSize: 13 }}>{r.decidedBy?.name ?? `Staff #${r.decidedById}`}</Text>
            <div><Text type="secondary" style={{ fontSize: 11 }}>{when(r.decidedAt)}</Text></div>
          </div>
        ),
    },
    {
      title: "Note",
      width: 180,
      render: (_, r) => (r.decisionNote ? <Text style={{ fontSize: 12 }}>{r.decisionNote}</Text> : <Text type="secondary">—</Text>),
    },
  ];

  return (
    <Card
      size="small"
      style={{ marginBottom: 16 }}
      title="Request history"
      extra={
        <Space wrap>
          <Select<StatusFilter>
            size="small"
            value={status}
            style={{ width: 150 }}
            onChange={setStatus}
            options={[
              { value: "ALL", label: "All results" },
              { value: "APPROVED", label: "Approved" },
              { value: "USED", label: "Approved · used" },
              { value: "REJECTED", label: "Rejected" },
              { value: "CANCELLED", label: "Withdrawn" },
            ]}
          />
          <Input.Search
            size="small"
            allowClear
            placeholder="Hero, phone or who decided"
            style={{ width: 220 }}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Space>
      }
    >
      <DataTable<AttendanceRequest>
        rowKey="id"
        loading={isLoading}
        dataSource={rows}
        columns={columns}
        size="small"
        pagination={{ pageSize: 10, hideOnSinglePage: true, showSizeChanger: false }}
        locale={{ emptyText: "No answered requests match." }}
      />
    </Card>
  );
}
