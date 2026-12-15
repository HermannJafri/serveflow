"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DataTable } from "@/components/shared/data-table";
import { App, Avatar, Button, Card, Modal, Space, Tag, Typography, type TableProps } from "antd";
import { CheckOutlined, CloseOutlined, UserOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { listOffDayWorkRequests, reviewOffDayWorkRequest, type OffDayWorkRequest } from "../services/hero-hra-service";

dayjs.extend(relativeTime);

const { Title, Text } = Typography;

export function OffDayWorkRequestsView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["off-day-work-requests"],
    queryFn: () => listOffDayWorkRequests({ status: "PENDING" }),
  });

  const reviewMut = useMutation({
    mutationFn: ({ id, action }: { id: number; action: "APPROVE" | "REJECT" }) =>
      reviewOffDayWorkRequest(id, action),
    onSuccess: (_, { action }) => {
      void message.success(action === "APPROVE" ? "Request approved" : "Request rejected");
      void qc.invalidateQueries({ queryKey: ["off-day-work-requests"] });
    },
    onError: () => void message.error("Update failed"),
  });

  const reject = (req: OffDayWorkRequest) => {
    Modal.confirm({
      title: "Reject off-day work request?",
      content: `${req.hero?.name ?? `Hero #${req.heroId}`} — ${dayjs(req.date).format("ddd, DD MMM YYYY")}`,
      okText: "Reject",
      okButtonProps: { danger: true },
      onOk: () => reviewMut.mutate({ id: req.id, action: "REJECT" }),
    });
  };

  const columns: TableProps<OffDayWorkRequest>["columns"] = [
    {
      title: "Hero",
      render: (_, r) => (
        <Space>
          <Avatar size={36} src={r.hero?.profilePhotoUrl ?? undefined} icon={<UserOutlined />} />
          <div>
            <Text strong style={{ fontSize: 13 }}>{r.hero?.name ?? `Hero #${r.heroId}`}</Text>
            <div>
              <Text type="secondary" style={{ fontSize: 11 }}>
                {r.hero?.phone}{r.hero?.hub?.name && ` · ${r.hero.hub.name}`}
              </Text>
            </div>
          </div>
        </Space>
      ),
    },
    {
      title: "Date",
      width: 160,
      render: (_, r) => (
        <span>
          <Tag color="orange">{dayjs(r.date).format("ddd").toUpperCase()}</Tag>
          {dayjs(r.date).format("DD MMM YYYY")}
        </span>
      ),
    },
    { title: "Reason", dataIndex: "reason", ellipsis: true },
    {
      title: "Requested",
      width: 130,
      render: (_, r) => <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(r.createdAt).fromNow()}</Text>,
    },
    {
      title: "Actions",
      width: 200,
      render: (_, r) => (
        <Space>
          <Button
            size="small"
            type="primary"
            icon={<CheckOutlined />}
            loading={reviewMut.isPending}
            onClick={() => reviewMut.mutate({ id: r.id, action: "APPROVE" })}
          >
            Approve
          </Button>
          <Button
            size="small"
            danger
            icon={<CloseOutlined />}
            loading={reviewMut.isPending}
            onClick={() => reject(r)}
          >
            Reject
          </Button>
        </Space>
      ),
    },
  ];

  const requests = data?.requests ?? [];

  return (
    <div>
      {!hideHeader && (
        <div style={{ marginBottom: 20 }}>
          <Title level={3} style={{ margin: 0 }}>Off-Day Work Requests</Title>
          <Text type="secondary">
            Heroes requesting to work on their weekly off day — approve to allow check-in, reject to block it.
          </Text>
        </div>
      )}

      <Card>
        <DataTable<OffDayWorkRequest>
          rowKey="id"
          loading={isLoading}
          dataSource={requests}
          columns={columns}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          size="middle"
          locale={{ emptyText: "No pending off-day work requests" }}
        />
      </Card>
    </div>
  );
}
