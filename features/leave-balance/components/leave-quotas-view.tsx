"use client";

import {
  App, Button, Card, Col, Empty, Form, InputNumber, Popconfirm, Row, Select,
  Space, Tag, Typography, type TableProps,
} from "antd";
import { DeleteOutlined, PlusOutlined } from "@ant-design/icons";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  deleteQuota, listQuotas, upsertQuota,
  type DashboardRoleKey, type LeaveQuota, type LeaveQuotaScope, type LeaveType,
} from "../services/leave-balance-service";
import { listRoles } from "@/features/employees/services/employees-service";

const { Title, Text } = Typography;

/** Shown when the role list cannot be read, so the form still works. */
const BUILT_IN_ROLES: DashboardRoleKey[] = ["SUPER_ADMIN", "ADMIN", "HR", "OPERATIONS"];
// The two kinds of leave a quota is set for. Unpaid leave needs no allowance,
// and the others are not in use.
const TYPE_OPTIONS: { value: LeaveType; label: string }[] = [
  { value: "CASUAL", label: "Casual" },
  { value: "SICK", label: "Sick" },
];

export function LeaveQuotasView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm();

  const { data: quotas = [] } = useQuery({
    queryKey: ["leave-quotas"],
    queryFn:  listQuotas,
  });
  // Every role there is, made under Access control included — a quota is
  // matched to an employee by their role's name, so a role missing from this
  // list is a role nobody could give leave to.
  const { data: roles } = useQuery({ queryKey: ["roles"], queryFn: listRoles });
  const roleOptions = [...new Set([
    ...(roles?.map((role) => role.name) ?? BUILT_IN_ROLES),
    ...quotas.map((q) => q.roleKey).filter((key): key is DashboardRoleKey => !!key),
  ])].map((name) => ({ value: name, label: name }));

  const upsertMut = useMutation({
    mutationFn: (vals: { scope: LeaveQuotaScope; roleKey?: string | null; type: LeaveType; daysPerYear: number }) =>
      upsertQuota(vals),
    onSuccess: () => {
      void message.success("Quota saved");
      form.resetFields();
      void qc.invalidateQueries({ queryKey: ["leave-quotas"] });
    },
    onError: () => void message.error("Failed to save"),
  });

  const delMut = useMutation({
    mutationFn: (id: number) => deleteQuota(id),
    onSuccess: () => {
      void message.success("Removed");
      void qc.invalidateQueries({ queryKey: ["leave-quotas"] });
    },
  });

  const cols: TableProps<LeaveQuota>["columns"] = [
    {
      title: "Applies to",
      render: (_, q) => (
        <Space>
          <Tag color={q.scope === "ALL_HEROES" ? "purple" : "blue"}>
            {q.scope === "ALL_HEROES" ? "All Heroes" : q.roleKey ? `Role: ${q.roleKey}` : "All staff"}
          </Tag>
        </Space>
      ),
    },
    { title: "Leave Type", dataIndex: "type", render: (t: string) => <Tag>{t}</Tag> },
    { title: "Days / Year", dataIndex: "daysPerYear", align: "right" as const,
      render: (n: number) => <Text strong>{n}</Text> },
    {
      title: "",
      align: "right" as const,
      render: (_, q) => (
        <Popconfirm title="Remove this quota?" onConfirm={() => delMut.mutate(q.id)}>
          <Button type="link" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  const scope: LeaveQuotaScope | undefined = Form.useWatch("scope", form);

  return (
    <div>
      {!hideHeader && (
        <>
          <Title level={3} style={{ marginBottom: 8 }}>Leave Quotas</Title>
          <Text type="secondary">
            Annual leave-day allowances per role / for all heroes. When you approve a leave request, the balance is deducted from the appropriate quota.
          </Text>
        </>
      )}

      <Row gutter={16} style={{ marginTop: hideHeader ? 0 : 16 }}>
        <Col xs={24} md={9}>
          <Card title={<><PlusOutlined /> Add / Update Quota</>}>
            <Form form={form} layout="vertical" onFinish={(v) => upsertMut.mutate(v as never)}
              initialValues={{ scope: "DASHBOARD_ROLE", daysPerYear: 12 }}>
              <Form.Item name="scope" label="Applies to" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: "DASHBOARD_ROLE", label: "Dashboard staff (by role)" },
                    { value: "ALL_HEROES",     label: "All heroes" },
                  ]}
                />
              </Form.Item>
              {scope === "DASHBOARD_ROLE" && (
                <Form.Item
                  name="roleKey"
                  label="Role (optional)"
                  extra="Leave empty for all staff. A role with its own quota uses that one instead."
                >
                  <Select showSearch allowClear placeholder="All staff" options={roleOptions} />
                </Form.Item>
              )}
              <Form.Item name="type" label="Leave Type" rules={[{ required: true }]}>
                <Select options={TYPE_OPTIONS} />
              </Form.Item>
              <Form.Item name="daysPerYear" label="Days per year" rules={[{ required: true }]}>
                <InputNumber min={0} max={365} style={{ width: "100%" }} />
              </Form.Item>
              <Form.Item style={{ marginBottom: 0 }}>
                <Button type="primary" htmlType="submit" loading={upsertMut.isPending} block>Save Quota</Button>
              </Form.Item>
            </Form>
          </Card>
        </Col>

        <Col xs={24} md={15}>
          <Card title="Current Quotas">
            {quotas.length === 0 ? <Empty description="No quotas configured yet" /> :
              <DataTable rowKey="id" size="middle" pagination={false} columns={cols} dataSource={quotas} />}
          </Card>
        </Col>
      </Row>
    </div>
  );
}
