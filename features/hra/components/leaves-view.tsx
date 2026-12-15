"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Tag, Typography, type TableProps, type UploadFile } from "antd";
import { CheckOutlined, CloseOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { cancelLeave, createLeave, listLeaves, reviewLeave, type Leave } from "../services/hra-service";
import { LeaveDatesFields, leaveDatesPayload, leaveLengthLabel, type LeaveDatesValues } from "./leave-dates-fields";
import { useLeaveApplyGate } from "./use-leave-eligibility";
import { LeaveProofField, LeaveProofLink, proofFile } from "./leave-proof";
import { getApiErrorMessage } from "@/lib/utils/errors";

const { Title, Text } = Typography;

const STATUS_COLOR: Record<Leave["status"], string> = {
  PENDING:   "orange",
  APPROVED:  "green",
  REJECTED:  "red",
  CANCELLED: "default",
};

const LEAVE_TYPES: Leave["type"][] = ["CASUAL", "SICK", "PAID", "UNPAID", "COMP_OFF"];

export function HraLeavesView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<Leave["status"] | undefined>();
  const [createOpen, setCreateOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{ leave: Leave; status: "APPROVED" | "REJECTED" } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [form] = Form.useForm();

  const { data, isLoading } = useQuery({
    queryKey: ["hra-leaves", statusFilter],
    queryFn:  () => listLeaves({ status: statusFilter, limit: 200 }),
  });

  const createMut = useMutation({
    mutationFn: (v: Parameters<typeof createLeave>[0]) => createLeave(v),
    onSuccess: () => {
      void message.success("Leave request submitted");
      setCreateOpen(false);
      form.resetFields();
      void qc.invalidateQueries({ queryKey: ["hra-leaves"] });
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not submit the leave request")),
  });
  const leaveGate = useLeaveApplyGate();

  const reviewMut = useMutation({
    mutationFn: ({ id, status, note }: { id: number; status: "APPROVED" | "REJECTED"; note: string }) => reviewLeave(id, status, note),
    onSuccess: () => {
      void message.success("Leave updated");
      setReviewTarget(null);
      setReviewNote("");
      void qc.invalidateQueries({ queryKey: ["hra-leaves"] });
    },
  });

  const cancelMut = useMutation({
    mutationFn: cancelLeave,
    onSuccess: () => {
      void message.success("Leave cancelled");
      void qc.invalidateQueries({ queryKey: ["hra-leaves"] });
    },
  });

  const leaves = data?.leaves ?? [];

  const columns: TableProps<Leave>["columns"] = [
    { title: "Employee", render: (_, l) => <Text strong>{l.user?.name ?? `#${l.userId}`}</Text> },
    {
      title: "Type",
      dataIndex: "type",
      width: 120,
      render: (t: string, l) => (
        <Space size={4} wrap>
          <Tag>{t}</Tag>
          {l.isHalfDay ? <Tag color="purple">Half day</Tag> : null}
        </Space>
      ),
    },
    { title: "From", dataIndex: "fromDate", width: 110, render: (d: string) => dayjs(d).format("DD MMM YYYY") },
    { title: "To",   dataIndex: "toDate",   width: 110, render: (d: string) => dayjs(d).format("DD MMM YYYY") },
    {
      title: "Days",
      width: 80,
      render: (_, l) => leaveLengthLabel(l),
    },
    {
      title: "Reason",
      ellipsis: true,
      render: (_, l) => (
        <div>
          <div style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{l.reason}</div>
          <LeaveProofLink url={l.proofUrl} />
        </div>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 110,
      render: (s: Leave["status"]) => <Tag color={STATUS_COLOR[s]}>{s}</Tag>,
    },
    {
      title: "Actions",
      width: 220,
      render: (_, l) => l.status === "PENDING" ? (
        <Space>
          <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => setReviewTarget({ leave: l, status: "APPROVED" })}>Approve</Button>
          <Button size="small" danger icon={<CloseOutlined />} onClick={() => setReviewTarget({ leave: l, status: "REJECTED" })}>Reject</Button>
          <Popconfirm title="Cancel this leave?" onConfirm={() => cancelMut.mutate(l.id)}>
            <Button size="small">Cancel</Button>
          </Popconfirm>
        </Space>
      ) : (
        <Text type="secondary" style={{ fontSize: 11 }}>
          {l.reviewedBy?.name && `${l.status === "APPROVED" ? "✓" : "✗"} ${l.reviewedBy.name}`}
        </Text>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        {!hideHeader && (
          <div>
            <Title level={3} style={{ margin: 0 }}>Leave Requests</Title>
            <Text type="secondary">Review and approve staff leave requests</Text>
          </div>
        )}
        <Space>
          <Select
            placeholder="Filter status"
            allowClear
            style={{ width: 160 }}
            value={statusFilter}
            onChange={setStatusFilter}
            options={["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => ({ label: s, value: s }))}
          />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => leaveGate.guard(() => setCreateOpen(true))}>New Leave Request</Button>
        </Space>
      </div>

      <Card>
        <DataTable<Leave> rowKey="id" loading={isLoading} dataSource={leaves} columns={columns} pagination={{ pageSize: 20, showSizeChanger: false }} />
      </Card>

      {/* New leave modal */}
      <Modal
        title="Request Leave"
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={createMut.isPending}
        okText="Submit"
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ duration: "FULL", ...(leaveGate.unpaidOnly ? { type: "UNPAID" } : {}) }}
          onFinish={(v: LeaveDatesValues & { type: Leave["type"]; reason: string; proof?: UploadFile[] }) => {
            createMut.mutate({
              type:     v.type,
              ...leaveDatesPayload(v),
              reason:   v.reason,
              proof:    proofFile(v.proof),
            });
          }}
        >
          {leaveGate.unpaidOnly && (
            <Alert type="info" showIcon style={{ marginBottom: 16 }} message={leaveGate.eligibility?.message ?? "Until six months with the company, only unpaid leave can be applied for."} />
          )}
          <Form.Item name="type" label="Leave Type" rules={[{ required: true }]}>
            <Select options={LEAVE_TYPES.filter((t) => !leaveGate.unpaidOnly || t === "UNPAID").map((t) => ({ label: t, value: t }))} />
          </Form.Item>
          <LeaveDatesFields />
          <Form.Item name="reason" label="Reason" rules={[{ required: true, min: 5 }]}>
            <Input.TextArea rows={3} placeholder="Reason for leave" />
          </Form.Item>
          <LeaveProofField />
        </Form>
      </Modal>

      {/* Review modal */}
      <Modal
        title={reviewTarget?.status === "APPROVED" ? "Approve Leave" : "Reject Leave"}
        open={!!reviewTarget}
        onCancel={() => { setReviewTarget(null); setReviewNote(""); }}
        onOk={() => reviewTarget && reviewMut.mutate({ id: reviewTarget.leave.id, status: reviewTarget.status, note: reviewNote })}
        confirmLoading={reviewMut.isPending}
        okText={reviewTarget?.status === "APPROVED" ? "Approve" : "Reject"}
        okButtonProps={{ danger: reviewTarget?.status === "REJECTED" }}
      >
        <p>
          <Text strong>{reviewTarget?.leave.user?.name}</Text> — {reviewTarget?.leave.type}<br />
          {reviewTarget && (reviewTarget.leave.isHalfDay
            ? `${dayjs(reviewTarget.leave.fromDate).format("DD MMM YYYY")} · half day`
            : `${dayjs(reviewTarget.leave.fromDate).format("DD MMM")} → ${dayjs(reviewTarget.leave.toDate).format("DD MMM YYYY")}`)}
        </p>
        <Input.TextArea rows={3} placeholder="Optional review note" value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} />
      </Modal>
    </div>
  );
}
