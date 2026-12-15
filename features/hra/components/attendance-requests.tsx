"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Avatar, Button, Card, Input, Modal, Popconfirm, Space, Tag, Typography, type TableProps } from "antd";
import { CheckOutlined, CloseOutlined, UserOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { DataTable } from "@/components/shared/data-table";
import { AttendanceRequestHistory } from "./attendance-request-history";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { decideAttendanceRequest, listAttendanceRequests, type AttendanceRequest } from "../services/hero-hra-service";

dayjs.extend(relativeTime);

const { Text } = Typography;

const KIND: Record<AttendanceRequest["kind"], { label: string; color: string; confirm: string; detail: string }> = {
  EARLY_PUNCH_OUT: {
    label: "Leave early",
    color: "orange",
    confirm: "Punch this hero out now?",
    detail: "Today will count as a half day.",
  },
  PUNCH_IN_AGAIN: {
    label: "Punch in again",
    color: "blue",
    confirm: "Let this hero punch in again?",
    detail: "They can punch in until the shift ends; the time away is not counted as work.",
  },
  LATE_PUNCH_IN: {
    label: "Punch in late",
    color: "red",
    confirm: "Let this hero punch in late?",
    detail: "Today will count as a half day. Rejected, the day is absent.",
  },
};

/**
 * What heroes have asked the office about their day, with a reason: to punch
 * out before the shift ends (approved: punched out now, a half day), to punch
 * in again after punching out (approved: they may punch in again), or to punch
 * in after the late cut-off (approved: they may punch in, a half day).
 */
export function AttendanceRequests() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState<AttendanceRequest | null>(null);
  const [note, setNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["attendance-requests"],
    queryFn: () => listAttendanceRequests("PENDING"),
    refetchInterval: 30_000,
  });

  const decide = useMutation({
    mutationFn: (v: { id: number; decision: "APPROVE" | "REJECT"; note?: string }) =>
      decideAttendanceRequest(v.id, v.decision, v.note),
    onSuccess: (_, v) => {
      void message.success(v.decision === "APPROVE" ? "Request approved" : "Request rejected");
      setRejecting(null);
      setNote("");
      void queryClient.invalidateQueries({ queryKey: ["attendance-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["hero-attendance"] });
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not update the request"), 6),
  });

  const requests = data ?? [];

  const columns: TableProps<AttendanceRequest>["columns"] = [
    {
      title: "Hero",
      render: (_, r) => (
        <Space>
          <Avatar size={32} src={r.hero?.profilePhotoUrl ?? undefined} icon={<UserOutlined />} />
          <div>
            <Text strong style={{ fontSize: 13 }}>{r.hero?.name ?? `Hero #${r.heroId}`}</Text>
            <div>
              <Text type="secondary" style={{ fontSize: 11 }}>
                {r.hero?.phone}{r.hero?.hub?.name ? ` · ${r.hero.hub.name}` : ""}
              </Text>
            </div>
          </div>
        </Space>
      ),
    },
    {
      title: "Asks to",
      width: 140,
      render: (_, r) => <Tag color={KIND[r.kind].color}>{KIND[r.kind].label}</Tag>,
    },
    {
      title: "Day",
      width: 170,
      render: (_, r) =>
        r.kind === "LATE_PUNCH_IN" ? (
          <Text type="secondary" style={{ fontSize: 12 }}>Not punched in yet</Text>
        ) : (
          <Space direction="vertical" size={0}>
            <Text style={{ fontSize: 12 }}>
              In {r.checkedInAt ? dayjs(r.checkedInAt).format("HH:mm") : "—"}
              {r.checkedOutAt ? ` · Out ${dayjs(r.checkedOutAt).format("HH:mm")}` : ""}
            </Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Shift ends {r.shiftEndsAt ? dayjs(r.shiftEndsAt).format("HH:mm") : "—"}
            </Text>
          </Space>
        ),
    },
    { title: "Reason", dataIndex: "reason" },
    {
      title: "Asked",
      width: 110,
      render: (_, r) => <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(r.createdAt).fromNow()}</Text>,
    },
    {
      title: "",
      width: 210,
      render: (_, r) => (
        <Space>
          <Popconfirm
            title={KIND[r.kind].confirm}
            description={KIND[r.kind].detail}
            okText="Approve"
            onConfirm={() => decide.mutate({ id: r.id, decision: "APPROVE" })}
          >
            <Button size="small" type="primary" icon={<CheckOutlined />} loading={decide.isPending}>
              Approve
            </Button>
          </Popconfirm>
          <Button size="small" danger icon={<CloseOutlined />} onClick={() => setRejecting(r)}>
            Reject
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <>
    <Card
      size="small"
      style={{ marginBottom: 16 }}
      title={
        <Space>
          <span>Attendance requests</span>
          {requests.length > 0 && <Tag color="orange">{requests.length} waiting</Tag>}
        </Space>
      }
    >
      {requests.length === 0 && !isLoading ? (
        <Text type="secondary" style={{ fontSize: 12 }}>
          Nothing waiting. Before the shift ends a hero can punch out only through a request approved here (a
          half day), and after punching out they can punch in again only the same way.
        </Text>
      ) : (
        <DataTable<AttendanceRequest>
          rowKey="id"
          loading={isLoading}
          dataSource={requests}
          columns={columns}
          pagination={false}
          size="small"
        />
      )}

      <Modal
        title={rejecting ? `Reject — ${KIND[rejecting.kind].label.toLowerCase()}` : "Reject"}
        open={rejecting != null}
        okText="Reject"
        okButtonProps={{ danger: true, loading: decide.isPending }}
        onCancel={() => { setRejecting(null); setNote(""); }}
        onOk={() => rejecting && decide.mutate({ id: rejecting.id, decision: "REJECT", note: note.trim() || undefined })}
        destroyOnHidden
      >
        <Space direction="vertical" style={{ width: "100%" }}>
          <Text type="secondary" style={{ fontSize: 12 }}>
            The note is sent to {rejecting?.hero?.name ?? "the hero"}.
          </Text>
          <Input.TextArea
            rows={3}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Reason (optional)"
          />
        </Space>
      </Modal>
    </Card>
    <AttendanceRequestHistory />
    </>
  );
}
