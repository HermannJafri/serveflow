"use client";

import { Card, Tag, Tooltip, Typography } from "antd";
import dayjs from "dayjs";
import type { LineSource, PayGroup, PayRunStatus } from "../services/payroll-hub-service";

const { Text } = Typography;

export const money = (value: number | null | undefined, digits = 0) =>
  value == null ? "—" : `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: 2 })}`;

export const monthLabel = (year: number, month: number, format = "MMMM YYYY") =>
  dayjs(`${year}-${String(month).padStart(2, "0")}-01`).format(format);

export const groupLabel = (group: PayGroup) => (group === "EMPLOYEE" ? "Staff" : "Heroes");

/** One colour per stage, everywhere a pay run's state is shown. */
export const RUN_STATUS: Record<PayRunStatus, { label: string; color: string; hint: string }> = {
  DRAFT: { label: "Draft", color: "default", hint: "Being prepared: recalculate, adjust and hold freely" },
  IN_REVIEW: { label: "In review", color: "processing", hint: "Sent for approval; figures are frozen" },
  LOCKED: { label: "Locked", color: "purple", hint: "Approved: payslips written, ready to pay" },
  PAID: { label: "Paid", color: "success", hint: "Everyone included has been paid" },
};

export function RunStatusTag({ status }: { status: PayRunStatus }) {
  const meta = RUN_STATUS[status];
  return (
    <Tooltip title={meta.hint}>
      <Tag color={meta.color} style={{ margin: 0 }}>{meta.label}</Tag>
    </Tooltip>
  );
}

export const SOURCE_META: Record<LineSource, { label: string; color: string }> = {
  BASE: { label: "Salary", color: "blue" },
  COMMISSION: { label: "Commission", color: "blue" },
  LOP: { label: "Attendance", color: "orange" },
  COMPONENT: { label: "Profile", color: "cyan" },
  STRUCTURE: { label: "Structure", color: "geekblue" },
  WALLET: { label: "Wallet", color: "gold" },
  ADJUSTMENT: { label: "Adjustment", color: "magenta" },
  STATUTORY: { label: "Statutory", color: "volcano" },
};

export function Kpi({
  icon, label, value, hint, color = "#7c3aed", onClick, active,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  color?: string;
  onClick?: () => void;
  active?: boolean;
}) {
  return (
    <Card
      size="small"
      hoverable={Boolean(onClick)}
      onClick={onClick}
      styles={{ body: { padding: 14 } }}
      style={{ height: "100%", borderColor: active ? color : undefined, boxShadow: active ? `0 0 0 1px ${color}` : undefined }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div
          style={{
            width: 40, height: 40, borderRadius: 11, display: "grid", placeItems: "center",
            background: `${color}1f`, color, fontSize: 18, flexShrink: 0,
          }}
        >
          {icon}
        </div>
        <div style={{ minWidth: 0 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>{label}</Text>
          <div style={{ fontSize: 21, fontWeight: 650, lineHeight: 1.2, whiteSpace: "nowrap" }}>{value}</div>
          {hint ? <Text type="secondary" style={{ fontSize: 11.5 }}>{hint}</Text> : null}
        </div>
      </div>
    </Card>
  );
}

export function SectionTitle({ title, subtitle, extra }: { title: string; subtitle?: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
      <div>
        <div style={{ fontSize: 18, fontWeight: 650 }}>{title}</div>
        {subtitle ? <Text type="secondary">{subtitle}</Text> : null}
      </div>
      {extra ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{extra}</div> : null}
    </div>
  );
}

export const kpiGrid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
  gap: 12,
  marginBottom: 16,
};
