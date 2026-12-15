"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Button, Card, Drawer, Empty, Form, Input, InputNumber, Modal, Segmented, Select, Skeleton, Space, Switch, Tag, Typography,
} from "antd";
import {
  AppstoreOutlined, CalendarOutlined, ClockCircleOutlined, CoffeeOutlined, DeleteOutlined, GiftOutlined, PlusOutlined,
  ScheduleOutlined, StopOutlined,
} from "@ant-design/icons";
import { useAccess } from "@/features/access/hooks/use-access";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { IncentiveView } from "@/features/incentives/components/incentive-view";
import { PenaltyRulesView } from "@/features/penalty-rules/components/penalty-rules-view";
import { WorkScheduleView } from "@/features/settings/components/work-schedule-view";
import { LunchBreakView } from "@/features/settings/components/lunch-break-view";
import { HraHolidaysView } from "@/features/hra/components/holidays-view";
import { LeaveQuotasView } from "@/features/leave-balance/components/leave-quotas-view";
import { listStructures, saveStructure, type PayGroup, type SalaryStructure, type StructureComponent } from "../services/payroll-hub-service";
import { SectionTitle, money } from "./shared";

const { Text } = Typography;

export type PolicyKey ="schedule" | "lunch" | "holidays" | "incentives" | "penalty" | "quotas";

const POLICIES: { key: PolicyKey; access: string; title: string; icon: React.ReactNode; color: string; summary: string; view: React.ReactNode }[] = [
  { key: "schedule", access: "/hra/payroll#schedule", title: "Work schedules", icon: <ClockCircleOutlined />, color: "#2563eb",
    summary: "Shifts and who works them. A hero without a schedule cannot punch in.", view: <WorkScheduleView hideHeader /> },
  { key: "holidays", access: "/hra/payroll#holidays", title: "Holidays & weekly offs", icon: <CalendarOutlined />, color: "#7c3aed",
    summary: "Weekly offs and public holidays by state. For staff these are paid days, not loss of pay.", view: <HraHolidaysView hideHeader /> },
  { key: "lunch", access: "/hra/payroll#lunch", title: "Lunch break", icon: <CoffeeOutlined />, color: "#0891b2",
    summary: "When heroes can take lunch and how long it lasts.", view: <LunchBreakView hideHeader /> },
  { key: "incentives", access: "/hra/payroll#incentives", title: "Incentive plans", icon: <GiftOutlined />, color: "#16a34a",
    summary: "Automatic incentives, revenue tiers and overtime. Paid through hero payroll.", view: <IncentiveView hideHeader /> },
  { key: "penalty", access: "/hra/payroll#penalty", title: "Penalty rules", icon: <StopOutlined />, color: "#dc2626",
    summary: "Hero: late arrivals, cancellations and the like, deducted through payroll. Staff: rules set by the super admin.", view: <PenaltyRulesView hideHeader /> },
  { key: "quotas", access: "/hra/leaves#quotas", title: "Leave quotas", icon: <ScheduleOutlined />, color: "#d97706",
    summary: "Leave allowed per year by type and role. Paid leave is a paid day in payroll.", view: <LeaveQuotasView hideHeader /> },
];

/** Everything set once and used by every pay run, one card each. */
export function PoliciesSection({ canManageStructures, initialPolicy }: { canManageStructures: boolean; initialPolicy?: PolicyKey }) {
  const { canView } = useAccess();
  const [open, setOpen] = useState<PolicyKey | null>(initialPolicy ?? null);
  const cards = POLICIES.filter((p) => canView(p.access));
  const active = POLICIES.find((p) => p.key === open);

  return (
    <div>
      <SectionTitle title="Policies" subtitle="The rules every pay run follows. Change them here; the next calculation picks them up." />
      {canManageStructures ? <StructuresPanel /> : null}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12, marginTop: canManageStructures ? 16 : 0 }}>
        {cards.map((p) => (
          <Card key={p.key} size="small" hoverable onClick={() => setOpen(p.key)} styles={{ body: { padding: 16 } }}>
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <div style={{ width: 40, height: 40, borderRadius: 11, display: "grid", placeItems: "center", background: `${p.color}1f`, color: p.color, fontSize: 18, flexShrink: 0 }}>
                {p.icon}
              </div>
              <div>
                <Text strong>{p.title}</Text>
                <div><Text type="secondary" style={{ fontSize: 12.5 }}>{p.summary}</Text></div>
                <Button type="link" style={{ padding: 0, height: "auto", marginTop: 6 }}>Open</Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
      <Drawer open={Boolean(active)} onClose={() => setOpen(null)} width="min(1100px, 100vw)" title={active?.title} destroyOnHidden>
        {active?.view}
      </Drawer>
    </div>
  );
}

// ── Salary structures ───────────────────────────────────────────────────────

function StructuresPanel() {
  const { data = [], isLoading } = useQuery({ queryKey: ["salary-structures"], queryFn: listStructures });
  const [editing, setEditing] = useState<SalaryStructure | "new" | null>(null);

  return (
    <Card
      size="small"
      title={<span><AppstoreOutlined /> Salary structures</span>}
      extra={<Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")}>New structure</Button>}
    >
      <Text type="secondary" style={{ display: "block", marginBottom: 12, fontSize: 12.5 }}>
        A structure is a template of allowances and deductions worked out from the salary: say HRA 40% of basic, conveyance ₹1,600.
        Assign it to people under People → Payroll settings.
      </Text>
      {isLoading ? <Skeleton active paragraph={{ rows: 2 }} /> : data.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No structures yet" />
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 10 }}>
          {data.map((s) => (
            <Card key={s.id} size="small" hoverable onClick={() => setEditing(s)} style={{ opacity: s.isActive ? 1 : 0.55 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <Text strong>{s.name}</Text>
                <Space size={4}>
                  {s.appliesTo ? <Tag style={{ margin: 0 }}>{s.appliesTo === "EMPLOYEE" ? "Staff" : "Heroes"}</Tag> : null}
                  {!s.isActive ? <Tag style={{ margin: 0 }}>Off</Tag> : null}
                </Space>
              </div>
              <div style={{ marginTop: 6 }}>
                {s.components.slice(0, 4).map((c) => (
                  <div key={c.name} style={{ fontSize: 12.5, display: "flex", justifyContent: "space-between" }}>
                    <span>{c.type === "DEDUCTION" ? "−" : "+"} {c.name}</span>
                    <Text type="secondary">{c.calc === "PERCENT_OF_BASE" ? `${c.value}% of base` : money(c.value)}</Text>
                  </div>
                ))}
                {s.components.length > 4 ? <Text type="secondary" style={{ fontSize: 12 }}>+{s.components.length - 4} more</Text> : null}
                {s.components.length === 0 ? <Text type="secondary" style={{ fontSize: 12 }}>No components</Text> : null}
              </div>
              <Text type="secondary" style={{ fontSize: 12 }}>{s.assignedCount} {s.assignedCount === 1 ? "person" : "people"}</Text>
            </Card>
          ))}
        </div>
      )}
      <StructureEditor structure={editing} onClose={() => setEditing(null)} />
    </Card>
  );
}

function StructureEditor({ structure, onClose }: { structure: SalaryStructure | "new" | null; onClose: () => void }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<{ name: string; description?: string; appliesTo: PayGroup | "ANY"; isActive: boolean; components: StructureComponent[] }>();
  const existing = structure && structure !== "new" ? structure : null;
  const save = useMutation({
    mutationFn: (v: { name: string; description?: string; appliesTo: PayGroup | "ANY"; isActive: boolean; components: StructureComponent[] }) =>
      saveStructure(existing?.id ?? null, {
        name: v.name,
        description: v.description ?? null,
        appliesTo: v.appliesTo === "ANY" ? null : v.appliesTo,
        isActive: v.isActive,
        components: (v.components ?? []).filter((c) => c?.name),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["salary-structures"] });
      void message.success("Structure saved");
      onClose();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save the structure")),
  });

  return (
    <Modal
      open={Boolean(structure)}
      onCancel={onClose}
      title={existing ? `Edit ${existing.name}` : "New salary structure"}
      okText="Save"
      onOk={() => form.submit()}
      confirmLoading={save.isPending}
      width={680}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        preserve={false}
        initialValues={{
          name: existing?.name ?? "",
          description: existing?.description ?? "",
          appliesTo: existing?.appliesTo ?? "ANY",
          isActive: existing?.isActive ?? true,
          components: existing?.components ?? [{ name: "HRA", type: "ALLOWANCE", calc: "PERCENT_OF_BASE", value: 40 }],
        }}
        onFinish={(v) => save.mutate(v)}
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 160px 90px", gap: 8 }}>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}><Input placeholder="e.g. Standard staff" maxLength={100} /></Form.Item>
          <Form.Item name="appliesTo" label="For">
            <Select options={[{ value: "ANY", label: "Anyone" }, { value: "EMPLOYEE", label: "Staff" }, { value: "HERO", label: "Heroes" }]} />
          </Form.Item>
          <Form.Item name="isActive" label="Active" valuePropName="checked"><Switch /></Form.Item>
        </div>
        <Form.Item name="description" label="Description"><Input placeholder="Optional" /></Form.Item>
        <Text strong>Components</Text>
        <Form.List name="components">
          {(fields, { add, remove }) => (
            <div style={{ marginTop: 8 }}>
              {fields.map((field) => (
                <div key={field.key} style={{ display: "grid", gridTemplateColumns: "1fr 130px 150px 110px 32px", gap: 6, alignItems: "start" }}>
                  <Form.Item name={[field.name, "name"]} rules={[{ required: true, message: "Name" }]} style={{ marginBottom: 8 }}>
                    <Input placeholder="Name" />
                  </Form.Item>
                  <Form.Item name={[field.name, "type"]} style={{ marginBottom: 8 }}>
                    <Select options={[{ value: "ALLOWANCE", label: "Allowance" }, { value: "DEDUCTION", label: "Deduction" }]} />
                  </Form.Item>
                  <Form.Item name={[field.name, "calc"]} style={{ marginBottom: 8 }}>
                    <Segmented options={[{ label: "₹", value: "FIXED" }, { label: "% of base", value: "PERCENT_OF_BASE" }]} />
                  </Form.Item>
                  <Form.Item name={[field.name, "value"]} rules={[{ required: true, message: "Value" }]} style={{ marginBottom: 8 }}>
                    <InputNumber min={0} style={{ width: "100%" }} />
                  </Form.Item>
                  <Button icon={<DeleteOutlined />} type="text" danger onClick={() => remove(field.name)} />
                </div>
              ))}
              <Button icon={<PlusOutlined />} onClick={() => add({ name: "", type: "ALLOWANCE", calc: "FIXED", value: 0 })}>Add component</Button>
            </div>
          )}
        </Form.List>
      </Form>
    </Modal>
  );
}
