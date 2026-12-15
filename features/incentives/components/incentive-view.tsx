"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Button, Card, Col, Divider, Drawer, Empty, Form, InputNumber,
  Popconfirm, Row, Select, Space, Spin, Tabs, Tag, Tooltip, Typography,
} from "antd";
import {
  CopyOutlined, DeleteOutlined, EditOutlined, PlusOutlined, SaveOutlined, ThunderboltOutlined, TrophyOutlined,
} from "@ant-design/icons";
import {
  createIncentivePlan, deleteIncentivePlan, listIncentivePlans, updateIncentivePlan,
  type IncentivePlan, type IncentivePlanInput, type IncentiveTier,
} from "../services/incentives-service";
import { IncentiveRulesPanel } from "./incentive-rules-panel";
import { getIncentivesMaster, setIncentivesMaster } from "../services/incentive-rules-service";
import { RulesMasterSwitch } from "@/components/shared/rules-master-switch";
import { useAllowedTabs } from "@/features/access/hooks/use-access";

const { Title, Text, Paragraph } = Typography;

/* ─── Types ─────────────────────────────────────────────────────────── */

interface FormTier { targetRevenue: number | null; bonusAmount: number | null; label?: string }

interface GeneralFormValues {
  scope: "STATE" | "HUB";
  stateId?: number;
  hubId?: number;
  name: string;
}

interface OvertimeFormValues {
  scope: "STATE" | "HUB";
  stateId?: number;
  hubId?: number;
  name: string;
  overtimeRatePerHour: number;
}

/* ─── Main view ──────────────────────────────────────────────────────── */

export function IncentiveView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<"GENERAL" | "OVERTIME">("GENERAL");

  const { data, isLoading } = useQuery({ queryKey: ["incentive-plans"], queryFn: listIncentivePlans });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["incentive-plans"] });

  const plans = data?.plans ?? [];
  const states = data?.states ?? [];
  const hubs = data?.hubs ?? [];

  const generalPlans = plans.filter((p) => p.planType === "GENERAL");
  const overtimePlans = plans.filter((p) => p.planType === "OVERTIME");

  const deleteMutation = useMutation({
    mutationFn: deleteIncentivePlan,
    onSuccess: () => { void message.success("Plan removed"); invalidate(); },
    onError: () => void message.error("Failed to remove plan"),
  });

  const incentiveTabs = useAllowedTabs("/hra/payroll#incentives", [
          {
            key: "GENERAL",
            label: (
              <Space>
                <TrophyOutlined />
                General Incentive
                <Tag color="green" style={{ marginLeft: 4 }}>{generalPlans.length}</Tag>
              </Space>
            ),
            children: (
              <>
                <IncentiveRulesPanel />
                <Title level={5} style={{ marginBottom: 4 }}>Revenue tier plans</Title>
                <Paragraph type="secondary" style={{ marginBottom: 16 }}>
                  A bonus when a hero&apos;s completed work for the day reaches a target. A hub plan replaces its state&apos;s plan.
                </Paragraph>
                <PlanGrid
                  plans={generalPlans}
                  isLoading={isLoading}
                  planType="GENERAL"
                  states={states}
                  hubs={hubs}
                  onDelete={(id) => deleteMutation.mutate(id)}
                  deleting={deleteMutation.isPending}
                  onSuccess={invalidate}
                />
              </>
            ),
          },
          {
            key: "OVERTIME",
            label: (
              <Space>
                <ThunderboltOutlined />
                Overtime Incentive
                <Tag color="orange" style={{ marginLeft: 4 }}>{overtimePlans.length}</Tag>
              </Space>
            ),
            children: (
              <PlanGrid
                plans={overtimePlans}
                isLoading={isLoading}
                planType="OVERTIME"
                states={states}
                hubs={hubs}
                onDelete={(id) => deleteMutation.mutate(id)}
                deleting={deleteMutation.isPending}
                onSuccess={invalidate}
              />
            ),
          },
  ]);
  const shownTab = (incentiveTabs.some((item) => item.key === activeTab) ? activeTab : incentiveTabs[0]?.key ?? "GENERAL") as "GENERAL" | "OVERTIME";

  return (
    <div>
      {!hideHeader && (
        <Row align="middle" justify="space-between" style={{ marginBottom: 16 }}>
          <Col>
            <Title level={3} style={{ marginBottom: 4 }}>Incentive Plans</Title>
            <Paragraph type="secondary" style={{ marginBottom: 0 }}>
              Configure revenue-based bonus tiers and overtime rates by state or hub. Hub plan overrides state plan.
            </Paragraph>
          </Col>
        </Row>
      )}

      <RulesMasterSwitch
        queryKey="incentives-master"
        title="Incentives"
        onText="The automatic incentive rules and revenue tier plans below pay as work happens, each by its own switch."
        offText="No incentive is paid automatically — no rule and no tier plan applies, whatever its own switch says. Their settings are kept, bonuses already paid stay, and a bonus given by hand still works."
        load={getIncentivesMaster}
        save={setIncentivesMaster}
      />

      <Tabs
        activeKey={shownTab}
        onChange={(k) => setActiveTab(k as "GENERAL" | "OVERTIME")}
        tabBarExtraContent={
          shownTab === "GENERAL"
            ? <GeneralCreateButton states={states} hubs={hubs} onSuccess={invalidate} />
            : <OvertimeCreateButton states={states} hubs={hubs} onSuccess={invalidate} />
        }
        items={incentiveTabs}
      />
    </div>
  );
}

/* ─── Plan grid (shared between tabs) ───────────────────────────────── */

interface PlanGridProps {
  plans: IncentivePlan[];
  isLoading: boolean;
  planType: "GENERAL" | "OVERTIME";
  states: { id: number; name: string; code: string }[];
  hubs: { id: number; name: string; hasGeneralStatePlan: boolean; hasOvertimeStatePlan: boolean; city: { id: number; name: string; state: { id: number; name: string; code: string } } }[];
  onDelete: (id: number) => void;
  deleting: boolean;
  onSuccess: () => void;
}

function PlanGrid({ plans, isLoading, planType, states, hubs, onDelete, deleting, onSuccess }: PlanGridProps) {
  const emptyDesc = planType === "GENERAL"
    ? "No general incentive plans yet."
    : "No overtime incentive plans yet.";

  if (isLoading) return <div style={{ textAlign: "center", padding: 80 }}><Spin size="large" /></div>;

  if (plans.length === 0) return (
    <Empty style={{ padding: 60 }} description={<span>{emptyDesc}</span>} />
  );

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 16 }}>
      {plans.map((plan) => (
        <PlanCard
          key={plan.id}
          plan={plan}
          states={states}
          hubs={hubs}
          onDelete={() => onDelete(plan.id)}
          deleting={deleting}
          onSuccess={onSuccess}
        />
      ))}
    </div>
  );
}

/* ─── Create buttons (per tab, open respective drawers) ─────────────── */

function GeneralCreateButton({ states, hubs, onSuccess }: {
  states: { id: number; name: string; code: string }[];
  hubs: { id: number; name: string; hasGeneralStatePlan: boolean; hasOvertimeStatePlan: boolean; city: { id: number; name: string; state: { id: number; name: string; code: string } } }[];
  onSuccess: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>New Plan</Button>
      <GeneralDrawer open={open} onClose={() => setOpen(false)} states={states} hubs={hubs} onSuccess={() => { setOpen(false); onSuccess(); }} />
    </>
  );
}

function OvertimeCreateButton({ states, hubs, onSuccess }: {
  states: { id: number; name: string; code: string }[];
  hubs: { id: number; name: string; hasGeneralStatePlan: boolean; hasOvertimeStatePlan: boolean; city: { id: number; name: string; state: { id: number; name: string; code: string } } }[];
  onSuccess: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>New Plan</Button>
      <OvertimeDrawer open={open} onClose={() => setOpen(false)} states={states} hubs={hubs} onSuccess={() => { setOpen(false); onSuccess(); }} />
    </>
  );
}

/* ─── Plan card ─────────────────────────────────────────────────────── */

function PlanCard({ plan, states, hubs, onDelete, deleting, onSuccess }: {
  plan: IncentivePlan;
  states: { id: number; name: string; code: string }[];
  hubs: { id: number; name: string; hasGeneralStatePlan: boolean; hasOvertimeStatePlan: boolean; city: { id: number; name: string; state: { id: number; name: string; code: string } } }[];
  onDelete: () => void;
  deleting: boolean;
  onSuccess: () => void;
}) {
  const [editOpen, setEditOpen] = useState(false);
  // Copying opens a new plan with these tiers (or this rate), for another
  // state or hub: Ranchi's plan rolled out to the next city without retyping it.
  const [copyOpen, setCopyOpen] = useState(false);
  const isHub = plan.scope === "HUB";
  const locationName = isHub
    ? `${plan.hub?.name} — ${plan.hub?.city.name}, ${plan.hub?.city.state.code}`
    : `${plan.state?.name} (${plan.state?.code})`;

  const tierColumns = [
    { title: "Target (₹)", dataIndex: "targetRevenue", width: 110, render: (v: number) => <Text strong>₹{v.toLocaleString("en-IN")}</Text> },
    { title: "Bonus (₹)", dataIndex: "bonusAmount", width: 100, render: (v: number) => <Text style={{ color: "var(--jf-success)" }}>₹{v.toLocaleString("en-IN")}</Text> },
    { title: "Label", dataIndex: "label", render: (v: string) => v ? <Tag>{v}</Tag> : <Text type="secondary">—</Text> },
  ];

  return (
    <>
      <Card
        size="small"
        styles={{ body: { padding: 16 } }}
        style={{ borderTop: `4px solid ${isHub ? "#7c3aed" : "#2563eb"}`, borderRadius: 8 }}
      >
        <Space direction="vertical" size={10} style={{ width: "100%" }}>
          <Row justify="space-between" align="top">
            <Col flex="auto">
              <Space wrap size={4}>
                <Tag color={isHub ? "purple" : "blue"}>{isHub ? "Hub" : "State"}</Tag>
                {plan.overriddenBy.length > 0 && (
                  <Tooltip title={`Overridden for: ${plan.overriddenBy.join(", ")}`}>
                    <Tag color="orange">Partially overridden</Tag>
                  </Tooltip>
                )}
              </Space>
              <div style={{ marginTop: 4 }}>
                <Text strong style={{ fontSize: 15 }}>{plan.name}</Text>
                <div><Text type="secondary" style={{ fontSize: 12 }}>{locationName}</Text></div>
              </div>
            </Col>
            <Col>
              <Space size={0}>
                <Tooltip title="Copy to another state or hub">
                  <Button type="text" icon={<CopyOutlined />} onClick={() => setCopyOpen(true)} />
                </Tooltip>
                <Button type="text" icon={<EditOutlined />} onClick={() => setEditOpen(true)} />
                <Popconfirm title="Remove this incentive plan?" onConfirm={onDelete}>
                  <Button type="text" danger icon={<DeleteOutlined />} loading={deleting} />
                </Popconfirm>
              </Space>
            </Col>
          </Row>

          {plan.planType === "GENERAL" && (
            <DataTable<IncentiveTier>
              dataSource={plan.tiers}
              columns={tierColumns}
              pagination={false}
              size="small"
              rowKey={(_, i) => String(i)}
              style={{ marginTop: 4 }}
            />
          )}

          {plan.planType === "OVERTIME" && (
            <div style={{ background: "color-mix(in srgb, var(--jf-warning) 12%, transparent)", border: "1px solid color-mix(in srgb, var(--jf-warning) 40%, transparent)", borderRadius: 6, padding: "10px 14px" }}>
              <Space>
                <ThunderboltOutlined style={{ color: "var(--jf-warning)" }} />
                <Text style={{ fontSize: 13, color: "var(--jf-text)" }}>
                  Overtime bonus: <strong>₹{plan.overtimeRatePerHour}/hour</strong> beyond shift end
                </Text>
              </Space>
            </div>
          )}
        </Space>
      </Card>

      {plan.planType === "GENERAL" && (
        <>
          <GeneralDrawer
            open={editOpen}
            onClose={() => setEditOpen(false)}
            editing={plan}
            states={states}
            hubs={hubs}
            onSuccess={() => { setEditOpen(false); onSuccess(); }}
          />
          <GeneralDrawer
            open={copyOpen}
            onClose={() => setCopyOpen(false)}
            copyFrom={plan}
            states={states}
            hubs={hubs}
            onSuccess={() => { setCopyOpen(false); onSuccess(); }}
          />
        </>
      )}
      {plan.planType === "OVERTIME" && (
        <>
          <OvertimeDrawer
            open={editOpen}
            onClose={() => setEditOpen(false)}
            editing={plan}
            states={states}
            hubs={hubs}
            onSuccess={() => { setEditOpen(false); onSuccess(); }}
          />
          <OvertimeDrawer
            open={copyOpen}
            onClose={() => setCopyOpen(false)}
            copyFrom={plan}
            states={states}
            hubs={hubs}
            onSuccess={() => { setCopyOpen(false); onSuccess(); }}
          />
        </>
      )}
    </>
  );
}

/* ─── Shared scope selector ─────────────────────────────────────────── */

function ScopeFields({
  selectedScope,
  stateOptions,
  hubOptions,
  disabled,
}: {
  selectedScope: "STATE" | "HUB" | undefined;
  stateOptions: { value: number; label: string }[];
  hubOptions: { value: number; label: string }[];
  disabled: boolean;
}) {
  return (
    <Row gutter={12}>
      <Col xs={24} md={12}>
        <Form.Item name="scope" label="Apply to" rules={[{ required: true }]}>
          <Select disabled={disabled} options={[
            { value: "STATE", label: "State-wise" },
            { value: "HUB", label: "Specific hub" },
          ]} />
        </Form.Item>
      </Col>
      <Col xs={24} md={12}>
        {selectedScope === "STATE" && (
          <Form.Item name="stateId" label="State" rules={[{ required: true, message: "Select a state" }]}>
            <Select disabled={disabled} showSearch optionFilterProp="label" options={stateOptions} />
          </Form.Item>
        )}
        {selectedScope === "HUB" && (
          <Form.Item name="hubId" label="Hub" rules={[{ required: true, message: "Select a hub" }]}>
            <Select disabled={disabled} showSearch optionFilterProp="label" options={hubOptions} placeholder="🔁 = has state plan" />
          </Form.Item>
        )}
      </Col>
    </Row>
  );
}

/* ─── General incentive drawer ──────────────────────────────────────── */

interface GeneralDrawerProps {
  open: boolean;
  onClose: () => void;
  editing?: IncentivePlan | null;
  /** A plan whose tiers start a new one; the state or hub is left to pick. */
  copyFrom?: IncentivePlan | null;
  states: { id: number; name: string; code: string }[];
  hubs: { id: number; name: string; hasGeneralStatePlan: boolean; hasOvertimeStatePlan: boolean; city: { id: number; name: string; state: { id: number; name: string; code: string } } }[];
  onSuccess: () => void;
}

function GeneralDrawer({ open, onClose, editing, copyFrom, states, hubs, onSuccess }: GeneralDrawerProps) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<GeneralFormValues>();
  const [tiers, setTiers] = useState<FormTier[]>([{ targetRevenue: null, bonusAmount: null, label: "" }]);
  const [tierError, setTierError] = useState<string | null>(null);

  const selectedScope = Form.useWatch("scope", form);

  const stateOptions = states.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }));
  const hubOptions = hubs.map((h) => ({
    value: h.id,
    label: `${h.name} — ${h.city.name}, ${h.city.state.code}${h.hasGeneralStatePlan ? " 🔁" : ""}`,
  }));

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["incentive-plans"] });

  const saveMutation = useMutation({
    mutationFn: (payload: IncentivePlanInput) =>
      editing ? updateIncentivePlan(editing.id, payload) : createIncentivePlan(payload),
    onSuccess: () => {
      void message.success(editing ? "Plan updated" : "Plan created");
      invalidate();
      onSuccess();
    },
    onError: (err: Error) => void message.error(err.message || "Failed to save plan"),
  });

  // Populate form when editing changes or drawer opens
  const handleOpen = () => {
    if (editing) {
      setTiers(editing.tiers.map((t) => ({ targetRevenue: t.targetRevenue, bonusAmount: t.bonusAmount, label: t.label ?? "" })));
      form.setFieldsValue({
        scope: editing.scope,
        stateId: editing.stateId ?? undefined,
        hubId: editing.hubId ?? undefined,
        name: editing.name,
      });
    } else if (copyFrom) {
      setTiers(copyFrom.tiers.map((t) => ({ targetRevenue: t.targetRevenue, bonusAmount: t.bonusAmount, label: t.label ?? "" })));
      form.setFieldsValue({ scope: copyFrom.scope, stateId: undefined, hubId: undefined, name: `${copyFrom.name} (copy)` });
    } else {
      setTiers([{ targetRevenue: null, bonusAmount: null, label: "" }]);
      form.setFieldsValue({ scope: "STATE", stateId: undefined, hubId: undefined, name: "" });
    }
    setTierError(null);
  };

  const handleSave = async () => {
    const valid = tiers.every((t) => t.targetRevenue != null && t.bonusAmount != null && t.targetRevenue > 0 && t.bonusAmount > 0);
    if (!valid) { setTierError("Each tier must have a target revenue and bonus amount greater than 0"); return; }
    setTierError(null);
    try {
      const values = await form.validateFields();
      const payload: IncentivePlanInput = {
        planType: "GENERAL",
        scope: values.scope,
        stateId: values.scope === "STATE" ? values.stateId : undefined,
        hubId: values.scope === "HUB" ? values.hubId : undefined,
        name: values.name,
        overtimeRatePerHour: 0,
        tiers: tiers.map((t) => ({ targetRevenue: t.targetRevenue!, bonusAmount: t.bonusAmount!, label: t.label || undefined })),
      };
      saveMutation.mutate(payload);
    } catch { /* form validation error */ }
  };

  const addTier = () => setTiers((prev) => [...prev, { targetRevenue: null, bonusAmount: null, label: "" }]);
  const removeTier = (i: number) => setTiers((prev) => prev.filter((_, idx) => idx !== i));
  const updateTier = (i: number, field: keyof FormTier, value: number | string | null) =>
    setTiers((prev) => prev.map((t, idx) => idx === i ? { ...t, [field]: value } : t));

  return (
    <Drawer
      title={editing ? `Edit — ${editing.name}` : copyFrom ? `Copy of ${copyFrom.name} — pick where it applies` : "New General Incentive Plan"}
      open={open}
      onClose={onClose}
      afterOpenChange={(vis) => { if (vis) handleOpen(); }}
      width={580}
      destroyOnHidden
      extra={
        <Button type="primary" icon={<SaveOutlined />} loading={saveMutation.isPending} onClick={handleSave}>
          Save
        </Button>
      }
    >
      <Form form={form} layout="vertical">
        <Form.Item name="name" label="Plan name" rules={[{ required: true, message: "Enter a plan name" }]}>
          <input
            className="ant-input"
            placeholder="e.g. Bihar State Incentive, Patna Hub Bonus..."
            style={{ width: "100%", padding: "4px 11px", border: "1px solid var(--jf-border)", borderRadius: 6, fontSize: 14 }}
            onChange={(e) => form.setFieldValue("name", e.target.value)}
          />
        </Form.Item>

        <ScopeFields
          selectedScope={selectedScope}
          stateOptions={stateOptions}
          hubOptions={hubOptions}
          disabled={Boolean(editing)}
        />

        <Divider style={{ marginTop: 4 }}>
          <Text style={{ fontSize: 13 }}>Daily revenue tiers</Text>
        </Divider>
        <Text type="secondary" style={{ fontSize: 12, display: "block", marginBottom: 12 }}>
          Target = total booking revenue a hero must earn in a day. Hero earns the bonus of the highest tier they reach.
        </Text>

        {tiers.map((tier, i) => (
          <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 10 }}>
            <div style={{ flex: 1 }}>
              <Text style={{ fontSize: 11 }} type="secondary">Target revenue (₹)</Text>
              <InputNumber
                style={{ width: "100%", marginTop: 2 }}
                placeholder="5000"
                min={1}
                prefix="₹"
                value={tier.targetRevenue}
                onChange={(v) => updateTier(i, "targetRevenue", v)}
              />
            </div>
            <div style={{ flex: 1 }}>
              <Text style={{ fontSize: 11 }} type="secondary">Bonus amount (₹)</Text>
              <InputNumber
                style={{ width: "100%", marginTop: 2 }}
                placeholder="200"
                min={1}
                prefix="₹"
                value={tier.bonusAmount}
                onChange={(v) => updateTier(i, "bonusAmount", v)}
              />
            </div>
            <div style={{ flex: 1 }}>
              <Text style={{ fontSize: 11 }} type="secondary">Label (optional)</Text>
              <input
                className="ant-input"
                style={{ width: "100%", marginTop: 2, padding: "4px 8px", border: "1px solid var(--jf-border)", borderRadius: 6, fontSize: 13 }}
                placeholder="Starter, Target..."
                value={tier.label ?? ""}
                onChange={(e) => updateTier(i, "label", e.target.value)}
              />
            </div>
            <div style={{ paddingTop: 18 }}>
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                onClick={() => removeTier(i)}
                disabled={tiers.length === 1}
              />
            </div>
          </div>
        ))}

        {tierError && <Text type="danger" style={{ fontSize: 12 }}>{tierError}</Text>}

        <Button type="dashed" block icon={<PlusOutlined />} onClick={addTier} style={{ marginTop: 4 }}>
          Add tier
        </Button>
      </Form>
    </Drawer>
  );
}

/* ─── Overtime incentive drawer ─────────────────────────────────────── */

interface OvertimeDrawerProps {
  open: boolean;
  onClose: () => void;
  editing?: IncentivePlan | null;
  /** A plan whose rate starts a new one; the state or hub is left to pick. */
  copyFrom?: IncentivePlan | null;
  states: { id: number; name: string; code: string }[];
  hubs: { id: number; name: string; hasGeneralStatePlan: boolean; hasOvertimeStatePlan: boolean; city: { id: number; name: string; state: { id: number; name: string; code: string } } }[];
  onSuccess: () => void;
}

function OvertimeDrawer({ open, onClose, editing, copyFrom, states, hubs, onSuccess }: OvertimeDrawerProps) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<OvertimeFormValues>();

  const selectedScope = Form.useWatch("scope", form);

  const stateOptions = states.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }));
  const hubOptions = hubs.map((h) => ({
    value: h.id,
    label: `${h.name} — ${h.city.name}, ${h.city.state.code}${h.hasOvertimeStatePlan ? " 🔁" : ""}`,
  }));

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["incentive-plans"] });

  const saveMutation = useMutation({
    mutationFn: (payload: IncentivePlanInput) =>
      editing ? updateIncentivePlan(editing.id, payload) : createIncentivePlan(payload),
    onSuccess: () => {
      void message.success(editing ? "Plan updated" : "Plan created");
      invalidate();
      onSuccess();
    },
    onError: (err: Error) => void message.error(err.message || "Failed to save plan"),
  });

  const handleOpen = () => {
    if (editing) {
      form.setFieldsValue({
        scope: editing.scope,
        stateId: editing.stateId ?? undefined,
        hubId: editing.hubId ?? undefined,
        name: editing.name,
        overtimeRatePerHour: editing.overtimeRatePerHour || undefined,
      });
    } else if (copyFrom) {
      form.setFieldsValue({
        scope: copyFrom.scope,
        stateId: undefined,
        hubId: undefined,
        name: `${copyFrom.name} (copy)`,
        overtimeRatePerHour: copyFrom.overtimeRatePerHour || undefined,
      });
    } else {
      form.setFieldsValue({ scope: "STATE", stateId: undefined, hubId: undefined, name: "", overtimeRatePerHour: undefined });
    }
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const payload: IncentivePlanInput = {
        planType: "OVERTIME",
        scope: values.scope,
        stateId: values.scope === "STATE" ? values.stateId : undefined,
        hubId: values.scope === "HUB" ? values.hubId : undefined,
        name: values.name,
        overtimeRatePerHour: values.overtimeRatePerHour ?? 0,
        tiers: [],
      };
      saveMutation.mutate(payload);
    } catch { /* form validation error */ }
  };

  return (
    <Drawer
      title={editing ? `Edit — ${editing.name}` : copyFrom ? `Copy of ${copyFrom.name} — pick where it applies` : "New Overtime Incentive Plan"}
      open={open}
      onClose={onClose}
      afterOpenChange={(vis) => { if (vis) handleOpen(); }}
      width={520}
      destroyOnHidden
      extra={
        <Button type="primary" icon={<SaveOutlined />} loading={saveMutation.isPending} onClick={handleSave}>
          Save
        </Button>
      }
    >
      <Form form={form} layout="vertical">
        <div style={{ background: "color-mix(in srgb, var(--jf-warning) 12%, transparent)", border: "1px solid color-mix(in srgb, var(--jf-warning) 40%, transparent)", borderRadius: 8, padding: "10px 14px", marginBottom: 20 }}>
          <Space>
            <ThunderboltOutlined style={{ color: "var(--jf-warning)" }} />
            <Text style={{ fontSize: 13, color: "var(--jf-text)" }}>
              Heroes get a fixed bonus for every hour worked beyond their shift end time.
            </Text>
          </Space>
        </div>

        <Form.Item name="name" label="Plan name" rules={[{ required: true, message: "Enter a plan name" }]}>
          <input
            className="ant-input"
            placeholder="e.g. Bihar Overtime, Patna Hub Overtime..."
            style={{ width: "100%", padding: "4px 11px", border: "1px solid var(--jf-border)", borderRadius: 6, fontSize: 14 }}
            onChange={(e) => form.setFieldValue("name", e.target.value)}
          />
        </Form.Item>

        <ScopeFields
          selectedScope={selectedScope}
          stateOptions={stateOptions}
          hubOptions={hubOptions}
          disabled={Boolean(editing)}
        />

        <Divider style={{ marginTop: 4 }}>
          <Text style={{ fontSize: 13 }}>Overtime rate</Text>
        </Divider>

        <Form.Item
          name="overtimeRatePerHour"
          label="Bonus per extra hour (₹)"
          rules={[{ required: true, message: "Enter rate per hour" }]}
          extra="Amount added per hour for each hour the hero works beyond their shift end time."
        >
          <InputNumber min={1} prefix="₹" style={{ width: "100%" }} placeholder="50" />
        </Form.Item>
      </Form>
    </Drawer>
  );
}
