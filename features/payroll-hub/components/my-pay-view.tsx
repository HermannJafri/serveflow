"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, Card, Drawer, Empty, Result, Skeleton, Tag, Timeline, Typography } from "antd";
import { BankOutlined, CalendarOutlined, DownloadOutlined, RiseOutlined, WalletOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { downloadMyPayslip, getMyPay, type MyPay } from "../services/payroll-hub-service";
import { Kpi, SectionTitle, kpiGrid, money, monthLabel } from "./shared";

const { Text } = Typography;

type Slip = NonNullable<MyPay["payslips"]>[number];

/** An employee's own pay: what they earn, how it is made up, and every payslip. */
export function MyPayView() {
  const { message } = App.useApp();
  const { data, isLoading, isError } = useQuery({ queryKey: ["my-pay"], queryFn: getMyPay });
  const [slip, setSlip] = useState<Slip | null>(null);

  if (isLoading) return <Skeleton active paragraph={{ rows: 8 }} />;
  if (isError || !data) return <Result status="warning" title="Your pay could not be loaded" subTitle="Try again in a moment." />;
  if (!data.enabled) return <Result status="info" title="My Pay is not switched on" subTitle="Ask HR for your payslips." />;

  const breakup = data.breakup ?? [];
  const earnings = breakup.filter((b) => b.kind === "EARNING" && b.amount > 0);
  const deductions = breakup.filter((b) => b.kind === "DEDUCTION" && b.amount > 0);
  const gross = earnings.reduce((s, b) => s + b.amount, 0);
  const takeHome = gross - deductions.reduce((s, b) => s + b.amount, 0);
  const payslips = data.payslips ?? [];
  const last = payslips[0];
  const payout = data.payout;

  const download = async (id: number) => {
    try { await downloadMyPayslip(id); } catch (err) { void message.error(getApiErrorMessage(err, "Could not download the payslip")); }
  };

  return (
    <div>
      <SectionTitle
        title="My Pay"
        subtitle={[data.employee?.name, data.employee?.designation, data.employee?.employeeCode].filter(Boolean).join(" · ")}
      />

      <div style={kpiGrid}>
        <Kpi label="Monthly salary" value={money(data.monthlySalary)} icon={<WalletOutlined />} />
        <Kpi label="Expected take-home" value={money(takeHome)} icon={<RiseOutlined />} hint="Before loss of pay and one-off items" />
        <Kpi label="Last paid" value={last ? money(last.net) : "—"} icon={<CalendarOutlined />} color="#16a34a" hint={last ? monthLabel(last.year, last.month) : "No payslip yet"} />
        <Kpi
          label="Paid to"
          value={payout?.method === "BANK" ? (payout.account ?? "Bank") : payout?.method === "UPI" ? (payout.upiId ?? "UPI") : "Cash"}
          icon={<BankOutlined />}
          hint={payout?.method === "BANK" ? "Bank account" : payout?.method === "UPI" ? "UPI" : "Ask HR to add your bank details"}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, marginBottom: 16 }}>
        <Card size="small" title={<span>Salary breakup {data.structureName ? <Tag style={{ marginLeft: 6 }}>{data.structureName}</Tag> : null}</span>}>
          {earnings.map((b) => (
            <Row key={`e-${b.label}`} label={b.label} value={money(b.amount)} />
          ))}
          <Row label="Gross" value={money(gross)} strong />
          {deductions.map((b) => (
            <Row key={`d-${b.label}`} label={b.label} value={`−${money(b.amount)}`} danger />
          ))}
          <Row label="Take-home" value={money(takeHome)} strong />
        </Card>

        <Card size="small" title="Pay history">
          {(data.revisions ?? []).length === 0 ? (
            <Text type="secondary">No changes recorded yet.</Text>
          ) : (
            <Timeline
              items={(data.revisions ?? []).map((r) => ({
                color: dayjs(r.effectiveFrom).isAfter(dayjs()) ? "gray" : "green",
                children: (
                  <div>
                    <Text strong>{r.monthlySalary != null ? money(r.monthlySalary) : "Changed"}</Text>
                    {r.previousSalary != null ? <Text type="secondary"> from {money(r.previousSalary)}</Text> : null}
                    <div><Text type="secondary" style={{ fontSize: 12 }}>From {dayjs(r.effectiveFrom).format("DD MMM YYYY")}{r.reason ? ` · ${r.reason}` : ""}</Text></div>
                  </div>
                ),
              }))}
            />
          )}
        </Card>
      </div>

      <Card size="small" title="Payslips">
        {payslips.length === 0 ? <Empty description="No payslips yet" /> : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
            {payslips.map((p) => (
              <Card key={p.id} size="small" hoverable onClick={() => setSlip(p)}>
                <Text type="secondary">{monthLabel(p.year, p.month)}</Text>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{money(p.net)}</div>
                <Text type="secondary" style={{ fontSize: 12 }}>{p.presentDays} of {p.workingDays} days paid</Text>
              </Card>
            ))}
          </div>
        )}
      </Card>

      <Drawer
        open={Boolean(slip)}
        onClose={() => setSlip(null)}
        title={slip ? `Payslip · ${monthLabel(slip.year, slip.month)}` : ""}
        width="min(520px, 100vw)"
        extra={slip ? <Button icon={<DownloadOutlined />} onClick={() => void download(slip.id)}>PDF</Button> : null}
      >
        {slip ? (
          <>
            <Row label="Days paid" value={`${slip.presentDays} of ${slip.workingDays}`} />
            <Row
              label="Basic for the days paid"
              value={money(slip.gross - slip.lines.filter((l) => l.type === "ALLOWANCE").reduce((s, l) => s + l.amount, 0))}
            />
            {slip.lines.map((l, i) => (
              <div key={`${l.name}-${i}`} style={{ padding: "8px 0", borderBottom: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <Text>{l.name}</Text>
                  <Text type={l.type === "DEDUCTION" ? "danger" : undefined}>{l.type === "DEDUCTION" ? "−" : "+"}{money(l.amount)}</Text>
                </div>
                {l.explanation ? <Text type="secondary" style={{ fontSize: 12 }}>{l.explanation}</Text> : null}
              </div>
            ))}
            <Row label="Gross" value={money(slip.gross)} strong />
            <Row label="Deductions" value={`−${money(slip.deductions)}`} danger />
            <Row label="Net pay" value={money(slip.net)} strong />
          </>
        ) : null}
      </Drawer>
    </div>
  );
}

function Row({ label, value, strong, danger }: { label: string; value: string; strong?: boolean; danger?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "7px 0", borderBottom: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))" }}>
      <Text strong={strong}>{label}</Text>
      <Text strong={strong} type={danger ? "danger" : undefined}>{value}</Text>
    </div>
  );
}
