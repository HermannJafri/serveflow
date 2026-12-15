"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Button, Card, Col, Empty, Form, Input, InputNumber, List, Modal, Popconfirm, Row,
  Space, Spin, Switch, Tag, Typography,
} from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import {
  createStaffPenaltyRule, deleteStaffPenaltyRule, listStaffPenaltyRules, updateStaffPenaltyRule,
  type StaffPenaltyRule, type StaffPenaltyRuleInput,
} from "../services/penalty-rules-service";
import { useAccess } from "@/features/access/hooks/use-access";
import { getApiErrorMessage } from "@/lib/utils/errors";

dayjs.extend(relativeTime);

const { Text } = Typography;

/**
 * Penalty rules for office staff. Hero rules are fixed and fired by the code;
 * these are whatever the super admin writes down, so only they can add, edit,
 * switch or delete one. Everyone else with this page sees them read-only.
 */
export function StaffPenaltyRules() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { isSuperAdmin } = useAccess();
  // null: closed; "new": adding; a rule: editing that rule.
  const [editing, setEditing] = useState<StaffPenaltyRule | "new" | null>(null);
  const [form] = Form.useForm<StaffPenaltyRuleInput>();

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ["staff-penalty-rules"],
    queryFn: listStaffPenaltyRules,
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ["staff-penalty-rules"] });

  const saveMut = useMutation({
    mutationFn: (values: StaffPenaltyRuleInput) =>
      editing && editing !== "new"
        ? updateStaffPenaltyRule(editing.id, values)
        : createStaffPenaltyRule(values),
    onSuccess: () => {
      void message.success(editing === "new" ? "Rule added" : "Rule updated");
      setEditing(null);
      refresh();
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Could not save the rule")),
  });

  const toggleMut = useMutation({
    mutationFn: (vars: { id: number; enabled: boolean }) => updateStaffPenaltyRule(vars.id, { enabled: vars.enabled }),
    onSuccess: refresh,
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Failed to update")),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => deleteStaffPenaltyRule(id),
    onSuccess: () => {
      void message.success("Rule deleted");
      refresh();
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Could not delete the rule")),
  });

  const openNew = () => {
    form.resetFields();
    setEditing("new");
  };
  const openEdit = (rule: StaffPenaltyRule) => {
    form.setFieldsValue({ label: rule.label, description: rule.description, amount: Number(rule.amount) });
    setEditing(rule);
  };

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }} gutter={[12, 12]}>
        <Col flex="auto">
          <Text type="secondary">
            Rules for office staff, set by the super admin. Turning one off keeps it for later; deleting it removes it from this list.
          </Text>
        </Col>
        {isSuperAdmin && (
          <Col>
            <Button type="primary" icon={<PlusOutlined />} onClick={openNew}>
              Add staff rule
            </Button>
          </Col>
        )}
      </Row>

      {!isSuperAdmin && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Only the super admin can add or change staff penalty rules."
        />
      )}

      {isLoading ? (
        <div style={{ textAlign: "center", padding: 60 }}><Spin size="large" /></div>
      ) : rules.length === 0 ? (
        <Empty description={isSuperAdmin ? "No staff penalty rules yet. Add the first one." : "No staff penalty rules yet"} />
      ) : (
        <List
          grid={{ gutter: 16, xs: 1, sm: 1, md: 2, lg: 2, xl: 3 }}
          dataSource={rules}
          renderItem={(rule) => (
            <List.Item>
              <Card
                size="small"
                title={<Text strong style={{ fontSize: 14 }}>{rule.label}</Text>}
                extra={
                  <Switch
                    checked={rule.enabled}
                    size="small"
                    disabled={!isSuperAdmin}
                    loading={toggleMut.isPending && toggleMut.variables?.id === rule.id}
                    onChange={(checked) => toggleMut.mutate({ id: rule.id, enabled: checked })}
                  />
                }
              >
                {rule.description && <Text type="secondary" style={{ fontSize: 12 }}>{rule.description}</Text>}
                <Row justify="space-between" style={{ marginTop: 12 }}>
                  <Col><Text type="secondary" style={{ fontSize: 12 }}>Amount</Text></Col>
                  <Col><Tag color="red">₹{Number(rule.amount).toLocaleString("en-IN")}</Tag></Col>
                </Row>
                {isSuperAdmin && (
                  <Space style={{ marginTop: 8 }}>
                    <Button type="link" size="small" icon={<EditOutlined />} style={{ padding: 0 }} onClick={() => openEdit(rule)}>
                      Edit
                    </Button>
                    <Popconfirm
                      title="Delete this rule?"
                      okText="Delete"
                      okButtonProps={{ danger: true }}
                      onConfirm={() => deleteMut.mutate(rule.id)}
                    >
                      <Button type="link" size="small" danger icon={<DeleteOutlined />} style={{ padding: 0 }}>
                        Delete
                      </Button>
                    </Popconfirm>
                  </Space>
                )}
                <div style={{ marginTop: 4 }}>
                  <Text type="secondary" style={{ fontSize: 11 }}>Updated {dayjs(rule.updatedAt).fromNow()}</Text>
                </div>
              </Card>
            </List.Item>
          )}
        />
      )}

      <Modal
        title={editing === "new" ? "Add staff penalty rule" : "Edit staff penalty rule"}
        open={editing !== null}
        onCancel={() => setEditing(null)}
        onOk={() => form.submit()}
        okText={editing === "new" ? "Add rule" : "Save"}
        confirmLoading={saveMut.isPending}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={(values) => saveMut.mutate(values)}>
          <Form.Item name="label" label="Rule name" rules={[{ required: true, whitespace: true, message: "Give the rule a name" }]}>
            <Input maxLength={150} placeholder="e.g. Late to the office" />
          </Form.Item>
          <Form.Item name="description" label="What it is for">
            <Input.TextArea rows={2} maxLength={500} placeholder="e.g. Punching in more than 15 minutes after shift start" />
          </Form.Item>
          <Form.Item name="amount" label="Penalty amount (₹)" rules={[{ required: true, message: "Required" }]}>
            <InputNumber min={1} prefix="₹" style={{ width: "100%" }} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
