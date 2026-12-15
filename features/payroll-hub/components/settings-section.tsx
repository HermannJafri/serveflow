"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, InputNumber, Skeleton, Switch, Typography } from "antd";
import { SaveOutlined } from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { getPayrollConfig, savePayrollConfig, type PayrollConfig } from "../services/payroll-hub-service";
import { SectionTitle } from "./shared";

const { Text } = Typography;

type FeatureKey = keyof PayrollConfig["features"];

const FEATURE_GROUPS: { title: string; items: { key: FeatureKey; label: string; hint: string }[] }[] = [
  {
    title: "Calculation",
    items: [
      { key: "attendanceLop", label: "Loss of pay from attendance", hint: "Take unpaid days (absent, half days) off the salary. Off: everyone is paid the full month." },
      { key: "paidOffDays", label: "Weekly offs, holidays and paid leave are paid (staff)", hint: "Off: every staff day without a check-in counts as unpaid, the old way." },
      { key: "personComponents", label: "Per-person allowances & deductions", hint: "Pay the allowances and deductions set on each person's profile." },
      { key: "structures", label: "Salary structures", hint: "Add the components of the structure a person is assigned." },
      { key: "roundNet", label: "Round net pay to the rupee", hint: "Net pay without paise." },
    ],
  },
  {
    title: "Heroes",
    items: [
      { key: "heroIncentives", label: "Pay incentives through payroll", hint: "Incentives earned in the month are added to the hero's pay." },
      { key: "heroPenalties", label: "Deduct penalties through payroll", hint: "Penalties in the month are taken off the hero's pay." },
    ],
  },
  {
    title: "Pay runs",
    items: [
      { key: "adjustments", label: "Adjustments", hint: "Allow one-off bonuses and recoveries inside a pay run." },
      { key: "approvalRequired", label: "Approval needed to lock", hint: "Only a super admin (or someone given 'Approve & lock pay runs') can lock. Off: whoever runs payroll can lock." },
    ],
  },
  {
    title: "Statutory & self-service",
    items: [
      { key: "statutory", label: "PF, ESI and professional tax", hint: "Deduct them for the people they are switched on for (People → Payroll settings)." },
      { key: "selfService", label: "Employees see their own pay", hint: "My Pay and the salary slips on My Attendance. Off: hidden from employees." },
    ],
  },
];

/** Every payroll switch and number, for a super admin. */
export function SettingsSection({ canEdit }: { canEdit: boolean }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["payroll-config"], queryFn: getPayrollConfig });
  // Unsaved edits; null means the form shows what is saved.
  const [edits, setEdits] = useState<PayrollConfig | null>(null);
  const draft = edits ?? data ?? null;
  const setDraft = (change: (c: PayrollConfig) => PayrollConfig) =>
    setEdits((e) => {
      const base = e ?? data;
      return base ? change(base) : e;
    });

  const save = useMutation({
    mutationFn: (config: PayrollConfig) => savePayrollConfig(config),
    onSuccess: (saved) => {
      qc.setQueryData(["payroll-config"], saved);
      setEdits(null);
      void qc.invalidateQueries({ queryKey: ["payroll-overview"] });
      void message.success("Payroll settings saved. Draft pay runs pick them up when recalculated.");
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save settings")),
  });

  if (isLoading || !draft) return <Skeleton active paragraph={{ rows: 10 }} />;
  const dirty = JSON.stringify(draft) !== JSON.stringify(data);
  const setFeature = (key: FeatureKey, value: boolean) => setDraft((d) => ({ ...d, features: { ...d.features, [key]: value } }));
  const setStat = (key: keyof PayrollConfig["statutory"], value: number | null) =>
    setDraft((d) => ({ ...d, statutory: { ...d.statutory, [key]: value ?? 0 } }));

  const number = (label: string, value: number, onChange: (v: number | null) => void, props: { suffix?: string; prefix?: string; min?: number; max?: number; step?: number } = {}) => (
    <div>
      <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
      <InputNumber value={value} onChange={onChange} disabled={!canEdit} style={{ width: "100%" }} {...props} />
    </div>
  );

  return (
    <div>
      <SectionTitle
        title="Payroll settings"
        subtitle="Switch any part of payroll on or off. Changes apply to draft pay runs when they are recalculated; locked runs never change."
        extra={canEdit ? (
          <Button type="primary" icon={<SaveOutlined />} disabled={!dirty} loading={save.isPending} onClick={() => save.mutate(draft)}>Save changes</Button>
        ) : null}
      />
      {!canEdit ? <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Only a super admin can change payroll settings." /> : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: 16 }}>
        {FEATURE_GROUPS.map((group) => (
          <Card key={group.title} size="small" title={group.title}>
            {group.items.map((item) => (
              <div key={item.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))" }}>
                <div>
                  <Text strong>{item.label}</Text>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>{item.hint}</Text></div>
                </div>
                <Switch checked={draft.features[item.key]} disabled={!canEdit} onChange={(v) => setFeature(item.key, v)} />
              </div>
            ))}
          </Card>
        ))}

        <Card size="small" title="Statutory rates">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {number("PF rate (employee)", draft.statutory.pfRate, (v) => setStat("pfRate", v), { suffix: "%", min: 0, max: 100, step: 0.5 })}
            {number("PF wage ceiling", draft.statutory.pfWageCeiling, (v) => setStat("pfWageCeiling", v), { prefix: "₹", min: 0 })}
            {number("ESI rate (employee)", draft.statutory.esiRate, (v) => setStat("esiRate", v), { suffix: "%", min: 0, max: 100, step: 0.05 })}
            {number("ESI applies up to gross", draft.statutory.esiGrossLimit, (v) => setStat("esiGrossLimit", v), { prefix: "₹", min: 0 })}
            {number("Professional tax / month", draft.statutory.ptAmount, (v) => setStat("ptAmount", v), { prefix: "₹", min: 0 })}
            {number("PT from gross of", draft.statutory.ptGrossThreshold, (v) => setStat("ptGrossThreshold", v), { prefix: "₹", min: 0 })}
          </div>
          {!draft.features.statutory ? <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>Statutory is switched off; these rates are kept for when it is on.</Text> : null}
        </Card>

        <Card size="small" title="Schedule & alerts">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {number("Pay day (of next month)", draft.payDay, (v) => setDraft((d) => ({ ...d, payDay: v ?? 7 })), { min: 1, max: 28 })}
            {number("Flag net pay change above", draft.varianceAlertPercent, (v) => setDraft((d) => ({ ...d, varianceAlertPercent: v ?? 20 })), { suffix: "%", min: 1, max: 500 })}
          </div>
        </Card>
      </div>
    </div>
  );
}
