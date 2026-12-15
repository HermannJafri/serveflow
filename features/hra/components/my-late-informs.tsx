"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Card, DatePicker, Empty, Form, Input, List, Modal, Popconfirm, Tag, Typography } from "antd";
import { ClockCircleOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { cancelMyLateInform, createMyLateInform, getMyLateInforms, type AttendanceMonth, type LateInform } from "../services/hra-service";

const { Text } = Typography;

const STATUS: Record<LateInform["status"], { color: string; label: string }> = {
  PENDING: { color: "gold", label: "Waiting" },
  APPROVED: { color: "green", label: "Approved — not counted" },
  REJECTED: { color: "red", label: "Not approved" },
  CANCELLED: { color: "default", label: "Withdrawn" },
};

/**
 * My Attendance → telling the office in advance that you will be late. An
 * approved day's late arrival is not counted against the month's free late
 * days and never becomes LOP. Also says where this month stands under the
 * late-arrivals rule, when it is on.
 */
export function MyLateInformsCard({ month }: { month?: AttendanceMonth }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ date: Dayjs; reason: string }>();
  const informs = useQuery({ queryKey: ["my-late-informs"], queryFn: getMyLateInforms });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["my-late-informs"] });
    void queryClient.invalidateQueries({ queryKey: ["my-attendance"] });
  };
  const create = useMutation({
    mutationFn: (values: { date: Dayjs; reason: string }) =>
      createMyLateInform({ date: values.date.format("YYYY-MM-DD"), reason: values.reason.trim() }),
    onSuccess: () => {
      void message.success("Sent — the office will approve or reject it");
      setOpen(false);
      form.resetFields();
      refresh();
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not send it")),
  });
  const cancel = useMutation({
    mutationFn: cancelMyLateInform,
    onSuccess: () => { void message.success("Withdrawn"); refresh(); },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not withdraw it")),
  });

  const rule = month?.lateRule;
  const freeLeft = rule ? Math.max(0, rule.freeLateDaysPerMonth - rule.counted) : null;

  return (
    <Card
      size="small"
      title={<span><ClockCircleOutlined /> Running late?</span>}
      extra={<Button size="small" type="primary" onClick={() => { form.setFieldsValue({ date: dayjs() }); setOpen(true); }}>Inform late</Button>}
      style={{ marginTop: 16 }}
    >
      {rule?.enabled ? (
        <Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 8 }}>
          Late is a punch-in more than {rule.graceMinutes} minutes after your shift starts. {rule.freeLateDaysPerMonth} late days a month
          are free — {freeLeft} left this month{rule.lop > 0 ? `, and ${rule.lop} late day${rule.lop === 1 ? " is" : "s are"} LOP` : ""}.
          Each late day after them is a whole day of loss of pay. Tell us in advance: once approved, that day is not counted.
        </Text>
      ) : (
        <Text type="secondary" style={{ display: "block", fontSize: 12, marginBottom: 8 }}>
          Going to be late? Tell the office in advance with the reason.
        </Text>
      )}
      <List<LateInform>
        size="small"
        loading={informs.isLoading}
        dataSource={(informs.data ?? []).slice(0, 6)}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing sent yet" /> }}
        renderItem={(row) => (
          <List.Item
            actions={row.status === "PENDING"
              ? [
                  <Popconfirm key="cancel" title="Withdraw this?" onConfirm={() => cancel.mutate(row.id)}>
                    <Button size="small" type="link" danger>Withdraw</Button>
                  </Popconfirm>,
                ]
              : undefined}
          >
            <div style={{ minWidth: 0 }}>
              <Text strong style={{ fontSize: 13 }}>{dayjs(row.informDate).format("ddd, D MMM")}</Text>{" "}
              <Tag color={STATUS[row.status].color} style={{ marginLeft: 6 }}>{STATUS[row.status].label}</Tag>
              <div><Text type="secondary" style={{ fontSize: 12 }}>{row.reason}{row.decisionNote ? ` — ${row.decisionNote}` : ""}</Text></div>
            </div>
          </List.Item>
        )}
      />

      <Modal
        open={open}
        title="Inform the office you will be late"
        okText="Send"
        confirmLoading={create.isPending}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
      >
        <Form form={form} layout="vertical" onFinish={(values) => create.mutate(values)}>
          <Form.Item name="date" label="Day" rules={[{ required: true, message: "Pick the day" }]}>
            <DatePicker
              style={{ width: "100%" }}
              format="ddd, D MMM YYYY"
              disabledDate={(d) => d.isBefore(dayjs(), "day") || d.isAfter(dayjs().add(30, "day"), "day")}
            />
          </Form.Item>
          <Form.Item name="reason" label="Why" rules={[{ required: true, min: 5, message: "Write the reason in a few words" }]}>
            <Input.TextArea rows={3} maxLength={500} placeholder="e.g. Doctor's appointment in the morning" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}
