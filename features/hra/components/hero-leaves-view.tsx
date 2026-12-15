"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Avatar, Button, Card, Input, Modal, Select, Space, Tag, Typography, type TableProps } from "antd";
import { CheckOutlined, CloseOutlined, FileTextOutlined, UserOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { listHeroLeaves, reviewHeroLeave, type HeroLeave } from "../services/hero-hra-service";

const { Title, Text } = Typography;

const STATUS_COLOR: Record<HeroLeave["status"], string> = {
  PENDING:   "orange",
  APPROVED:  "green",
  REJECTED:  "red",
  CANCELLED: "default",
};

export function HeroLeavesView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<HeroLeave["status"] | undefined>("PENDING");
  const [reviewTarget, setReviewTarget] = useState<{ leave: HeroLeave; status: "APPROVED" | "REJECTED" } | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["hero-leaves-admin", statusFilter],
    queryFn:  () => listHeroLeaves({ status: statusFilter, limit: 200 }),
  });

  const reviewMut = useMutation({
    mutationFn: ({ id, status, note }: { id: number; status: "APPROVED" | "REJECTED"; note: string }) =>
      reviewHeroLeave(id, status, note),
    onSuccess: () => {
      void message.success("Leave updated");
      setReviewTarget(null);
      setReviewNote("");
      void qc.invalidateQueries({ queryKey: ["hero-leaves-admin"] });
    },
    onError: () => void message.error("Review failed"),
  });

  const leaves = data?.leaves ?? [];

  const columns: TableProps<HeroLeave>["columns"] = [
    {
      title: "Hero",
      render: (_, l) => (
        <Space>
          <Avatar size={36} src={l.hero?.profilePhotoUrl ?? undefined} icon={<UserOutlined />} />
          <div>
            <Text strong style={{ fontSize: 13 }}>{l.hero?.name ?? `Hero #${l.heroId}`}</Text>
            <div>
              <Text type="secondary" style={{ fontSize: 11 }}>
                {l.hero?.phone}{l.hero?.hub?.name && ` · ${l.hero.hub.name}`}
              </Text>
            </div>
          </div>
        </Space>
      ),
    },
    { title: "Type", dataIndex: "type", width: 100, render: (t: string) => <Tag>{t}</Tag> },
    {
      title: "Period",
      width: 200,
      render: (_, l) => (
        <span>
          {dayjs(l.fromDate).format("DD MMM")} → {dayjs(l.toDate).format("DD MMM YYYY")}
          {l.isHalfDay && <Tag color="purple" style={{ marginLeft: 6 }}>Half day</Tag>}
        </span>
      ),
    },
    {
      title: "Days",
      dataIndex: "totalDays",
      width: 60,
      align: "center",
      render: (d: number) => <Text strong>{d}</Text>,
    },
    { title: "Reason", dataIndex: "reason", ellipsis: true },
    {
      title: "Proof",
      width: 90,
      render: (_, l) =>
        l.proofUrl ? (
          <Button
            size="small"
            icon={<FileTextOutlined />}
            href={l.proofUrl}
            target="_blank"
          >
            View
          </Button>
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>-</Text>
        ),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 110,
      render: (s: HeroLeave["status"]) => <Tag color={STATUS_COLOR[s]}>{s}</Tag>,
    },
    {
      title: "Actions",
      width: 220,
      render: (_, l) => l.status === "PENDING" ? (
        <Space>
          <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => setReviewTarget({ leave: l, status: "APPROVED" })}>Approve</Button>
          <Button size="small" danger icon={<CloseOutlined />} onClick={() => setReviewTarget({ leave: l, status: "REJECTED" })}>Reject</Button>
        </Space>
      ) : (
        <Text type="secondary" style={{ fontSize: 11 }}>
          {l.reviewedBy?.name ? `By ${l.reviewedBy.name}` : "—"}
          {l.reviewedAt && ` · ${dayjs(l.reviewedAt).fromNow()}`}
        </Text>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        {!hideHeader && (
          <div>
            <Title level={3} style={{ margin: 0 }}>Hero Leave Requests</Title>
            <Text type="secondary">Approve or reject leave requests submitted from the hero app</Text>
          </div>
        )}
        <Select
          allowClear
          placeholder="Filter by status"
          style={{ width: 180 }}
          value={statusFilter}
          onChange={setStatusFilter}
          options={["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => ({ label: s, value: s }))}
        />
      </div>

      <Card>
        <DataTable<HeroLeave>
          rowKey="id"
          loading={isLoading}
          dataSource={leaves}
          columns={columns}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          size="middle"
        />
      </Card>

      <Modal
        title={reviewTarget?.status === "APPROVED" ? "Approve Hero Leave" : "Reject Hero Leave"}
        open={!!reviewTarget}
        onCancel={() => { setReviewTarget(null); setReviewNote(""); }}
        onOk={() => reviewTarget && reviewMut.mutate({ id: reviewTarget.leave.id, status: reviewTarget.status, note: reviewNote })}
        confirmLoading={reviewMut.isPending}
        okText={reviewTarget?.status === "APPROVED" ? "Approve" : "Reject"}
        okButtonProps={{ danger: reviewTarget?.status === "REJECTED" }}
      >
        <p>
          <Text strong>{reviewTarget?.leave.hero?.name ?? "Hero"}</Text> · {reviewTarget?.leave.type}<br />
          {reviewTarget && `${dayjs(reviewTarget.leave.fromDate).format("DD MMM")} → ${dayjs(reviewTarget.leave.toDate).format("DD MMM YYYY")} (${reviewTarget.leave.totalDays} day${reviewTarget.leave.totalDays !== 1 ? "s" : ""})`}
        </p>
        <p
          style={{
            background: "var(--ant-color-fill-alter)",
            padding: 10,
            borderRadius: 6,
            fontSize: 13,
            color: "var(--ant-color-text)",
          }}
        >
          <Text type="secondary">Reason: </Text>{reviewTarget?.leave.reason}
        </p>
        {reviewTarget?.leave.proofUrl && (
          <p>
            <Button icon={<FileTextOutlined />} href={reviewTarget.leave.proofUrl} target="_blank">
              Open attached proof
            </Button>
          </p>
        )}
        <Input.TextArea
          rows={3}
          placeholder="Optional review note for the hero"
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
        />
      </Modal>
    </div>
  );
}
