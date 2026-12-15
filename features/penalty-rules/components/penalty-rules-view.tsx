"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Button, Card, Col, Empty, Form, InputNumber, List, Modal, Row, Space,
  Spin, Switch, Tabs, Tag, Typography,
} from "antd";
import { EditOutlined, SafetyCertificateOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import {
  getPenaltiesMaster, listPenaltyRules, setPenaltiesMaster, updatePenaltyRule,
  type PenaltyRule, type PenaltyRuleUpdate,
} from "../services/penalty-rules-service";
import { RulesMasterSwitch } from "@/components/shared/rules-master-switch";
import { StaffPenaltyRules } from "./staff-penalty-rules";

dayjs.extend(relativeTime);

const { Title, Text } = Typography;

// Which numeric fields are meaningful for each rule, in display order.
const RULE_FIELDS: Record<string, Array<"graceMinutes" | "windowDays" | "minAssignments" | "maxRate" | "amount">> = {
  lateArrival:            ["graceMinutes", "amount"],
  overtime:               ["graceMinutes", "amount"],
  cancelAfterAccept:      ["amount"],
  frequentRejection:      ["windowDays", "minAssignments", "maxRate", "amount"],
  weekendLeave:           ["amount"],
  lastMomentCancellation: ["graceMinutes", "amount"],
  weekendAbsence:         ["amount"],
  absent:                 ["amount"],
};

const FIELD_LABEL: Record<string, string> = {
  graceMinutes:   "Grace period (minutes)",
  windowDays:     "Rolling window (days)",
  minAssignments: "Minimum assignments before evaluating",
  maxRate:        "Rejection rate threshold (%)",
  amount:         "Penalty amount (₹)",
};

// Per-rule overrides where the generic FIELD_LABEL text above doesn't fit —
// e.g. "graceMinutes" means something different for lastMomentCancellation
// (a lead-time window) than it does for lateArrival/overtime (a tolerance).
const FIELD_LABEL_OVERRIDE: Record<string, Partial<Record<string, string>>> = {
  lastMomentCancellation: { graceMinutes: "Window (minutes before booking)" },
  weekendAbsence: { amount: "Penalty per absent day (₹)" },
  absent: { amount: "Penalty per absent day (₹)" },
};

function fieldLabel(ruleKey: string, field: string): string {
  return FIELD_LABEL_OVERRIDE[ruleKey]?.[field] ?? FIELD_LABEL[field];
}

export function PenaltyRulesView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<PenaltyRule | null>(null);
  const [form] = Form.useForm();

  const { data: rules = [], isLoading } = useQuery({
    queryKey: ["penalty-rules"],
    queryFn: listPenaltyRules,
  });

  const toggleMut = useMutation({
    mutationFn: (vars: { id: number; enabled: boolean }) => updatePenaltyRule(vars.id, { enabled: vars.enabled }),
    onSuccess: () => {
      void message.success("Updated");
      void qc.invalidateQueries({ queryKey: ["penalty-rules"] });
    },
    onError: () => void message.error("Failed to update"),
  });

  const saveMut = useMutation({
    mutationFn: (vars: { id: number; payload: PenaltyRuleUpdate }) => updatePenaltyRule(vars.id, vars.payload),
    onSuccess: () => {
      void message.success("Rule updated");
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ["penalty-rules"] });
    },
    onError: () => void message.error("Failed to update rule"),
  });

  const openEdit = (rule: PenaltyRule) => {
    setEditing(rule);
    form.setFieldsValue({
      graceMinutes: rule.graceMinutes,
      windowDays: rule.windowDays,
      minAssignments: rule.minAssignments,
      maxRate: rule.maxRate != null ? Math.round(rule.maxRate * 100) : null,
      amount: rule.amount,
    });
  };

  const submitEdit = (values: Record<string, number | null>) => {
    if (!editing) return;
    const fields = RULE_FIELDS[editing.ruleKey] ?? [];
    const payload: PenaltyRuleUpdate = {};
    for (const f of fields) {
      const v = values[f];
      if (v == null) continue;
      if (f === "maxRate") payload.maxRate = v / 100;
      else payload[f] = v;
    }
    saveMut.mutate({ id: editing.id, payload });
  };

  const heroRules = (
    <div>
      <div>
        <RulesMasterSwitch
          queryKey="penalties-master"
          title="Penalties"
          onText="The automatic penalty rules below are charged as work happens, each by its own switch."
          offText="No penalty is charged automatically, whatever each rule's own switch says. Their settings are kept, penalties already charged stay, and a penalty issued by hand still works."
          load={getPenaltiesMaster}
          save={setPenaltiesMaster}
        />
      </div>

      <div>
        {isLoading ? (
          <div style={{ textAlign: "center", padding: 60 }}><Spin size="large" /></div>
        ) : rules.length === 0 ? (
          <Empty description="No penalty rules found" />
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
                      loading={toggleMut.isPending && toggleMut.variables?.id === rule.id}
                      onChange={(checked) => toggleMut.mutate({ id: rule.id, enabled: checked })}
                    />
                  }
                >
                  <Text type="secondary" style={{ fontSize: 12 }}>{rule.description}</Text>
                  <div style={{ marginTop: 12 }}>
                    <Space direction="vertical" size={4} style={{ width: "100%" }}>
                      {rule.graceMinutes != null && (
                        <Row justify="space-between"><Col><Text type="secondary" style={{ fontSize: 12 }}>Grace</Text></Col><Col><Text>{rule.graceMinutes} min</Text></Col></Row>
                      )}
                      {rule.windowDays != null && (
                        <Row justify="space-between"><Col><Text type="secondary" style={{ fontSize: 12 }}>Window</Text></Col><Col><Text>{rule.windowDays} days</Text></Col></Row>
                      )}
                      {rule.minAssignments != null && (
                        <Row justify="space-between"><Col><Text type="secondary" style={{ fontSize: 12 }}>Min. assignments</Text></Col><Col><Text>{rule.minAssignments}</Text></Col></Row>
                      )}
                      {rule.maxRate != null && (
                        <Row justify="space-between"><Col><Text type="secondary" style={{ fontSize: 12 }}>Threshold</Text></Col><Col><Text>{Math.round(rule.maxRate * 100)}%</Text></Col></Row>
                      )}
                      <Row justify="space-between">
                        <Col><Text type="secondary" style={{ fontSize: 12 }}>Amount</Text></Col>
                        <Col><Tag color="red">₹{Number(rule.amount).toLocaleString("en-IN")}</Tag></Col>
                      </Row>
                    </Space>
                  </div>
                  <Button
                    type="link" size="small" icon={<EditOutlined />}
                    style={{ marginTop: 8, padding: 0 }}
                    onClick={() => openEdit(rule)}
                  >
                    Edit
                  </Button>
                  <div style={{ marginTop: 4 }}>
                    <Text type="secondary" style={{ fontSize: 11 }}>Updated {dayjs(rule.updatedAt).fromNow()}</Text>
                  </div>
                </Card>
              </List.Item>
            )}
          />
        )}
      </div>
    </div>
  );

  return (
    <div>
      {!hideHeader && (
        <>
          <Title level={3} style={{ marginBottom: 4 }}>
            <SafetyCertificateOutlined /> Penalty Rules
          </Title>
          <Text type="secondary">
            Control the leniency, grace periods, and amounts behind every automatic hero penalty.
            Turning a rule off stops it from firing — it does not delete past penalties already issued.
          </Text>
        </>
      )}

      <Tabs
        style={{ marginTop: hideHeader ? 0 : 12 }}
        items={[
          { key: "hero", label: "Hero", children: heroRules },
          { key: "staff", label: "Staff", children: <StaffPenaltyRules /> },
        ]}
      />

      <Modal
        title={editing ? `Edit — ${editing.label}` : "Edit rule"}
        open={!!editing}
        onCancel={() => setEditing(null)}
        onOk={() => form.submit()}
        confirmLoading={saveMut.isPending}
        destroyOnHidden
      >
        {editing && (
          <Form form={form} layout="vertical" onFinish={submitEdit}>
            {(RULE_FIELDS[editing.ruleKey] ?? []).map((field) => (
              <Form.Item
                key={field}
                name={field}
                label={fieldLabel(editing.ruleKey, field)}
                rules={[{ required: true, message: "Required" }]}
              >
                <InputNumber
                  min={field === "maxRate" ? 1 : 0}
                  max={field === "maxRate" ? 100 : undefined}
                  style={{ width: "100%" }}
                  prefix={field === "amount" ? "₹" : undefined}
                  suffix={field === "maxRate" ? "%" : undefined}
                />
              </Form.Item>
            ))}
          </Form>
        )}
      </Modal>
    </div>
  );
}
