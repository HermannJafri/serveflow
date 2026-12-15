"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Button, Card, Empty, Form, InputNumber, List, Modal, Popconfirm,
  Select, Space, Spin, Switch, Tag, Tooltip, Typography,
} from "antd";
import { EditOutlined, RollbackOutlined, TeamOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import {
  createIncentiveRuleOverride, deleteIncentiveRule, listIncentiveRules, updateIncentiveRule,
  type IncentiveRule, type IncentiveRuleCatalogEntry, type IncentiveRuleField, type IncentiveRuleUpdate,
} from "../services/incentive-rules-service";

dayjs.extend(relativeTime);

const { Title, Text } = Typography;

type Unit = "rupees" | "rupeesPerHour" | "minutes" | "seconds" | "days" | "count";

const FIELD_META: Record<IncentiveRuleField, { label: string; unit: Unit; min: number }> = {
  amount:          { label: "Bonus amount",                       unit: "rupees",        min: 1 },
  minMinutesEarly: { label: "At least this many minutes early",   unit: "minutes",       min: 0 },
  withinSeconds:   { label: "Accepted within",                    unit: "seconds",       min: 1 },
  graceMinutes:    { label: "Grace after shift end",              unit: "minutes",       min: 0 },
  ratePerHour:     { label: "Rate per hour",                      unit: "rupeesPerHour", min: 1 },
  windowDays:      { label: "Ranking window",                     unit: "days",          min: 1 },
  topN:            { label: "Top heroes paid in each city",       unit: "count",         min: 1 },
};

function formatValue(field: IncentiveRuleField, value: number | null): string {
  if (value == null) return "—";
  switch (FIELD_META[field].unit) {
    case "rupees":        return `₹${value.toLocaleString("en-IN")}`;
    case "rupeesPerHour": return `₹${value.toLocaleString("en-IN")}/hr`;
    case "minutes":       return `${value} min`;
    case "seconds":       return `${value} s`;
    case "days":          return `${value} days`;
    case "count":         return String(value);
  }
}

function errorText(error: unknown, fallback: string): string {
  const message = (error as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  return typeof message === "string" && message.length > 0 ? message : fallback;
}

/** "COMMON" for the rules every state gets, or a state's id. */
type Scope = "COMMON" | number;

/** Where the values on a card come from, for the scope being looked at. */
type Source = "COMMON" | "STATE" | "INHERITED";

interface Editing {
  entry: IncentiveRuleCatalogEntry;
  rule: IncentiveRule | null;
  source: Source;
}

/**
 * The automatic incentives — the ones the backend pays by itself when a hero
 * accepts fast, arrives or finishes early, or works overtime — with their
 * amounts, thresholds and on/off switch, for every state at once or per state.
 */
export function IncentiveRulesPanel() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [scope, setScope] = useState<Scope>("COMMON");
  const [editing, setEditing] = useState<Editing | null>(null);
  const [form] = Form.useForm();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["incentive-rules"],
    queryFn: listIncentiveRules,
  });
  const invalidate = () => void qc.invalidateQueries({ queryKey: ["incentive-rules"] });

  const rules = useMemo(() => data?.rules ?? [], [data]);
  const states = data?.states ?? [];
  const catalog = data?.catalog ?? [];

  const overrideCount = useMemo(() => {
    const counts = new Map<number, number>();
    for (const rule of rules) {
      if (rule.stateId != null) counts.set(rule.stateId, (counts.get(rule.stateId) ?? 0) + 1);
    }
    return counts;
  }, [rules]);

  const stateName = scope === "COMMON" ? null : states.find((s) => s.id === scope)?.name ?? "this state";

  const commonRule = (key: string) => rules.find((r) => r.ruleKey === key && r.stateId == null) ?? null;
  const stateRule = (key: string, stateId: number) =>
    rules.find((r) => r.ruleKey === key && r.stateId === stateId) ?? null;

  const inForce = (entry: IncentiveRuleCatalogEntry): { rule: IncentiveRule | null; source: Source } => {
    if (scope === "COMMON") return { rule: commonRule(entry.ruleKey), source: "COMMON" };
    const own = stateRule(entry.ruleKey, scope);
    return own ? { rule: own, source: "STATE" } : { rule: commonRule(entry.ruleKey), source: "INHERITED" };
  };

  const onSaved = (text: string) => {
    void message.success(text);
    setEditing(null);
    invalidate();
  };

  const updateMut = useMutation({
    mutationFn: (vars: { id: number; payload: IncentiveRuleUpdate }) => updateIncentiveRule(vars.id, vars.payload),
    onSuccess: () => onSaved("Rule updated"),
    onError: (e) => void message.error(errorText(e, "Failed to update the rule")),
  });

  const createMut = useMutation({
    mutationFn: createIncentiveRuleOverride,
    onSuccess: () => onSaved(`Saved for ${stateName ?? "the state"}`),
    onError: (e) => void message.error(errorText(e, "Failed to save the state rule")),
  });

  const deleteMut = useMutation({
    mutationFn: deleteIncentiveRule,
    onSuccess: () => onSaved("Back to the common rule"),
    onError: (e) => void message.error(errorText(e, "Failed to reset the rule")),
  });

  // Changing a rule while looking at a state that still uses the common one
  // gives that state its own copy — the common rule, and every other state,
  // stay as they were.
  const save = (entry: IncentiveRuleCatalogEntry, rule: IncentiveRule | null, source: Source, payload: IncentiveRuleUpdate) => {
    if (scope !== "COMMON" && source !== "STATE") {
      createMut.mutate({ ruleKey: entry.ruleKey, stateId: scope, ...payload });
    } else if (rule) {
      updateMut.mutate({ id: rule.id, payload });
    }
  };

  const openEdit = (entry: IncentiveRuleCatalogEntry, rule: IncentiveRule | null, source: Source) => {
    setEditing({ entry, rule, source });
    const values: Record<string, number | null> = {};
    for (const field of entry.fields) values[field] = rule?.[field] ?? null;
    form.setFieldsValue(values);
  };

  const submitEdit = (values: Record<string, number | null>) => {
    if (!editing) return;
    const payload: IncentiveRuleUpdate = {};
    for (const field of editing.entry.fields) {
      const v = values[field];
      if (v != null) payload[field] = v;
    }
    save(editing.entry, editing.rule, editing.source, payload);
  };

  const busy = updateMut.isPending || createMut.isPending || deleteMut.isPending;

  return (
    <Card size="small" style={{ marginBottom: 24 }}>
      <Space direction="vertical" size={4} style={{ width: "100%" }}>
        <Title level={5} style={{ margin: 0 }}>Automatic incentive rules</Title>
        <Text type="secondary" style={{ fontSize: 13 }}>
          Paid by the system as work happens — no one has to approve them. Common rules apply in every state;
          pick a state to give it its own amounts or switch a rule off there. Changes reach the next booking
          within a minute. Turning a rule off does not take back bonuses already paid.
        </Text>
        <Select<Scope>
          value={scope}
          onChange={setScope}
          style={{ width: 320, marginTop: 8 }}
          options={[
            { value: "COMMON", label: "All states — common rules" },
            ...states.map((s) => {
              const n = overrideCount.get(s.id) ?? 0;
              return { value: s.id, label: n > 0 ? `${s.name} · ${n} own rule${n === 1 ? "" : "s"}` : s.name };
            }),
          ]}
        />
      </Space>

      <div style={{ marginTop: 16 }}>
        {isLoading ? (
          <div style={{ textAlign: "center", padding: 40 }}><Spin /></div>
        ) : isError ? (
          <Alert type="error" showIcon message={errorText(error, "Could not load the incentive rules")} />
        ) : catalog.length === 0 ? (
          <Empty description="No incentive rules" />
        ) : (
          <List
            grid={{ gutter: 16, xs: 1, sm: 1, md: 2, lg: 2, xl: 3 }}
            dataSource={catalog}
            renderItem={(entry) => {
              const { rule, source } = inForce(entry);
              const enabled = rule?.enabled ?? false;
              return (
                <List.Item>
                  <Card
                    size="small"
                    title={
                      <Space size={6} wrap>
                        <Text strong style={{ fontSize: 14 }}>{entry.label}</Text>
                        {entry.splitAcrossTeam && (
                          <Tooltip title="On a job worked by several heroes, paid in equal shares to all of them">
                            <Tag icon={<TeamOutlined />} style={{ marginInlineEnd: 0 }}>Split</Tag>
                          </Tooltip>
                        )}
                      </Space>
                    }
                    extra={
                      <Switch
                        size="small"
                        checked={enabled}
                        disabled={!rule || busy}
                        onChange={(checked) => save(entry, rule, source, { enabled: checked })}
                      />
                    }
                  >
                    <Text type="secondary" style={{ fontSize: 12 }}>{entry.description}</Text>
                    <div style={{ marginTop: 12 }}>
                      <Space direction="vertical" size={4} style={{ width: "100%" }}>
                        {entry.fields.map((field) => (
                          <div key={field} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                            <Text type="secondary" style={{ fontSize: 12 }}>{FIELD_META[field].label}</Text>
                            {field === "amount" || field === "ratePerHour" ? (
                              <Tag color="green" style={{ marginInlineEnd: 0 }}>{formatValue(field, rule?.[field] ?? null)}</Tag>
                            ) : (
                              <Text>{formatValue(field, rule?.[field] ?? null)}</Text>
                            )}
                          </div>
                        ))}
                      </Space>
                    </div>
                    <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                      {source === "COMMON" && <Tag color="blue">Common rule</Tag>}
                      {source === "STATE" && <Tag color="purple">{stateName} rule</Tag>}
                      {source === "INHERITED" && <Tag>Using the common rule</Tag>}
                      {!enabled && <Tag color="default">Off</Tag>}
                    </div>
                    <Space size={4} style={{ marginTop: 6 }}>
                      {entry.fields.length > 0 && (
                        <Button
                          type="link" size="small" icon={<EditOutlined />} style={{ padding: 0 }}
                          disabled={!rule || busy}
                          onClick={() => openEdit(entry, rule, source)}
                        >
                          {source === "INHERITED" ? `Set for ${stateName}` : "Edit"}
                        </Button>
                      )}
                      {source === "STATE" && rule && (
                        <Popconfirm
                          title="Go back to the common rule?"
                          description={`${stateName} will use the common ${entry.label.toLowerCase()} rule again.`}
                          okText="Reset"
                          onConfirm={() => deleteMut.mutate(rule.id)}
                        >
                          <Button type="link" size="small" icon={<RollbackOutlined />} style={{ padding: 0 }} disabled={busy}>
                            Reset to common
                          </Button>
                        </Popconfirm>
                      )}
                    </Space>
                    {rule && (
                      <div style={{ marginTop: 4 }}>
                        <Text type="secondary" style={{ fontSize: 11 }}>Updated {dayjs(rule.updatedAt).fromNow()}</Text>
                      </div>
                    )}
                  </Card>
                </List.Item>
              );
            }}
          />
        )}
      </div>

      <Modal
        title={editing ? `${editing.entry.label}${stateName ? ` — ${stateName}` : " — all states"}` : "Edit rule"}
        open={!!editing}
        onCancel={() => setEditing(null)}
        onOk={() => form.submit()}
        confirmLoading={updateMut.isPending || createMut.isPending}
        okText="Save"
        destroyOnHidden
      >
        {editing && (
          <Form form={form} layout="vertical" onFinish={submitEdit}>
            {editing.source === "INHERITED" && (
              <Alert
                type="info" showIcon style={{ marginBottom: 16 }}
                message={`Saving gives ${stateName} its own version of this rule. Other states keep the common one.`}
              />
            )}
            {editing.entry.fields.map((field) => (
              <Form.Item
                key={field}
                name={field}
                label={FIELD_META[field].label}
                rules={[{ required: true, message: "Required" }]}
              >
                <InputNumber
                  min={FIELD_META[field].min}
                  precision={field === "amount" || field === "ratePerHour" ? 2 : 0}
                  style={{ width: "100%" }}
                  prefix={FIELD_META[field].unit === "rupees" || FIELD_META[field].unit === "rupeesPerHour" ? "₹" : undefined}
                  suffix={{ rupees: undefined, rupeesPerHour: "/hr", minutes: "min", seconds: "s", days: "days", count: undefined }[FIELD_META[field].unit]}
                />
              </Form.Item>
            ))}
          </Form>
        )}
      </Modal>
    </Card>
  );
}
