"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Avatar, Button, Card, InputNumber, Modal, Space, Typography, type TableProps } from "antd";
import { CheckOutlined, CloseOutlined, UserOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { listHeroLeaves, reviewHeroLeave, type HeroLeave } from "../services/hero-hra-service";

const { Title, Text } = Typography;

export function WeekendLeaveRequestsView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [approveTarget, setApproveTarget] = useState<HeroLeave | null>(null);
  const [penaltyAmount, setPenaltyAmount] = useState<number | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["weekend-leave-requests"],
    queryFn: () => listHeroLeaves({ requestedByHero: true, status: "PENDING", limit: 200 }),
  });

  const reviewMut = useMutation({
    mutationFn: ({ id, status, penaltyAmount }: { id: number; status: "APPROVED" | "REJECTED"; penaltyAmount?: number }) =>
      reviewHeroLeave(id, status, undefined, penaltyAmount),
    onSuccess: () => {
      void message.success("Request updated");
      setApproveTarget(null);
      setPenaltyAmount(null);
      void qc.invalidateQueries({ queryKey: ["weekend-leave-requests"] });
    },
    onError: () => void message.error("Update failed"),
  });

  const requests = data?.leaves ?? [];

  const reject = (leave: HeroLeave) => {
    Modal.confirm({
      title: "Reject weekend leave request?",
      content: `${leave.hero?.name ?? `Hero #${leave.heroId}`} — ${dayjs(leave.fromDate).format("DD MMM YYYY")}`,
      okText: "Reject",
      okButtonProps: { danger: true },
      onOk: () => reviewMut.mutate({ id: leave.id, status: "REJECTED" }),
    });
  };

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
    {
      title: "Date",
      width: 140,
      render: (_, l) => (
        <span>
          {dayjs(l.fromDate).format("ddd, DD MMM YYYY")}
        </span>
      ),
    },
    { title: "Reason", dataIndex: "reason", ellipsis: true },
    {
      title: "Requested",
      width: 130,
      render: (_, l) => <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(l.createdAt).fromNow()}</Text>,
    },
    {
      title: "Actions",
      width: 200,
      render: (_, l) => (
        <Space>
          <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => { setApproveTarget(l); setPenaltyAmount(null); }}>
            Approve
          </Button>
          <Button size="small" danger icon={<CloseOutlined />} onClick={() => reject(l)}>
            Reject
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <div>
      {!hideHeader && (
        <div style={{ marginBottom: 20 }}>
          <Title level={3} style={{ margin: 0 }}>Weekend Leave Requests</Title>
          <Text type="secondary">Heroes requesting a Saturday or Sunday off — approving requires setting a penalty amount.</Text>
        </div>
      )}

      <Card>
        <DataTable<HeroLeave>
          rowKey="id"
          loading={isLoading}
          dataSource={requests}
          columns={columns}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          size="middle"
          locale={{ emptyText: "No pending weekend leave requests" }}
        />
      </Card>

      <Modal
        title="Approve Weekend Leave"
        open={!!approveTarget}
        onCancel={() => { setApproveTarget(null); setPenaltyAmount(null); }}
        onOk={() => approveTarget && penaltyAmount != null && reviewMut.mutate({ id: approveTarget.id, status: "APPROVED", penaltyAmount })}
        confirmLoading={reviewMut.isPending}
        okText="Approve"
        okButtonProps={{ disabled: penaltyAmount == null || penaltyAmount < 0 }}
      >
        <p>
          <Text strong>{approveTarget?.hero?.name ?? "Hero"}</Text><br />
          {approveTarget && dayjs(approveTarget.fromDate).format("dddd, DD MMM YYYY")}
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
          <Text type="secondary">Reason: </Text>{approveTarget?.reason}
        </p>
        <Text strong style={{ display: "block", marginBottom: 6 }}>Penalty amount (₹) *</Text>
        <InputNumber
          min={0}
          style={{ width: "100%" }}
          prefix="₹"
          placeholder="e.g. 300"
          value={penaltyAmount}
          onChange={setPenaltyAmount}
        />
        <Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 6 }}>
          Required — deducted from the hero&apos;s wallet once approved.
        </Text>
      </Modal>
    </div>
  );
}
