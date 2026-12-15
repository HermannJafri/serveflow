"use client";

import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, Empty, Skeleton, Typography } from "antd";
import {
  ArrowRightOutlined, BankOutlined, CalendarOutlined, RiseOutlined, TeamOutlined, UserOutlined, WarningOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from "recharts";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { getPayrollOverview, openPayRun, type PayGroup, type PayRun } from "../services/payroll-hub-service";
import { usePayrollCity } from "./payroll-city";
import { Kpi, RunStatusTag, SectionTitle, kpiGrid, money, monthLabel } from "./shared";

const { Text } = Typography;

/**
 * Payroll home: where this month stands for staff and heroes, what the last
 * six cost, and what has to be fixed before anyone can be paid.
 */
export function OverviewSection({
  month, onOpenRun, onGoPeople, onGoPolicies,
}: {
  month: Dayjs;
  onOpenRun: (id: number) => void;
  onGoPeople: (group: PayGroup) => void;
  onGoPolicies?: () => void;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const cityId = usePayrollCity();
  const { data, isLoading, isError } = useQuery({
    queryKey: ["payroll-overview", month.year(), month.month() + 1, cityId],
    queryFn: () => getPayrollOverview(month.year(), month.month() + 1, cityId),
  });

  const start = useMutation({
    mutationFn: (group: PayGroup) => openPayRun(group, month.year(), month.month() + 1),
    onSuccess: (run) => {
      void qc.invalidateQueries({ queryKey: ["payroll-overview"] });
      void qc.invalidateQueries({ queryKey: ["pay-runs"] });
      onOpenRun(run.id);
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not start the pay run")),
  });

  const trend = useMemo(
    () => (data?.trend ?? []).map((t) => ({ name: monthLabel(t.year, t.month, "MMM"), Staff: t.staff, Heroes: t.heroes })),
    [data],
  );

  if (isError) return <Alert type="error" showIcon message="Could not load payroll overview" />;
  if (isLoading || !data) return <Skeleton active paragraph={{ rows: 10 }} />;

  const total = (data.runs.staff?.netTotal ?? 0) + (data.runs.heroes?.netTotal ?? 0);
  const last = data.trend[data.trend.length - 2];
  const lastTotal = last ? last.staff + last.heroes : 0;
  const a = data.attention;
  const people = (group: PayGroup) => () => onGoPeople(group);
  const attention = [
    a.noWeeklyOff && onGoPolicies
      ? { text: "No weekly off is set, so a Sunday a staff member does not work counts as loss of pay. Add it under Holidays & weekly offs.", fix: onGoPolicies }
      : null,
    a.staffWithoutSalary ? { text: `${a.staffWithoutSalary} staff have no salary set, so are not on payroll`, fix: people("EMPLOYEE") } : null,
    a.heroesWithoutSalary ? { text: `${a.heroesWithoutSalary} salaried heroes have no salary set`, fix: people("HERO") } : null,
    a.staffWithoutPayee ? { text: `${a.staffWithoutPayee} staff on payroll have no bank account or UPI`, fix: people("EMPLOYEE") } : null,
    a.heroesWithoutPayee ? { text: `${a.heroesWithoutPayee} heroes on payroll have no bank account or UPI`, fix: people("HERO") } : null,
  ].filter(Boolean) as { text: string; fix: () => void }[];

  // Pay is run on a finished month; the server refuses one still under way.
  const monthOver = month.isBefore(dayjs().startOf("month"), "month");
  const runCard = (group: PayGroup, run: PayRun | null) => (
    <Card size="small" styles={{ body: { padding: 16 } }} style={{ height: "100%" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {group === "EMPLOYEE" ? <UserOutlined /> : <TeamOutlined />}
          <Text strong>{group === "EMPLOYEE" ? "Staff payroll" : "Hero payroll"}</Text>
        </div>
        {run ? <RunStatusTag status={run.status} /> : <Text type="secondary">Not started</Text>}
      </div>
      {run ? (
        <>
          <div style={{ fontSize: 26, fontWeight: 700 }}>{money(run.netTotal)}</div>
          <Text type="secondary">
            Net pay · {run.headcount} {run.headcount === 1 ? "person" : "people"} · gross {money(run.grossTotal)}
          </Text>
          <div style={{ marginTop: 12 }}>
            <Button type="primary" icon={<ArrowRightOutlined />} onClick={() => onOpenRun(run.id)}>
              {run.status === "DRAFT" ? "Continue" : run.status === "IN_REVIEW" ? "Review" : run.status === "LOCKED" ? "Pay out" : "Open"}
            </Button>
          </div>
        </>
      ) : (
        <>
          <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
            {monthOver
              ? `${monthLabel(month.year(), month.month() + 1)} has no pay run yet. Starting one calculates everyone on payroll from attendance, components and incentives.`
              : `${monthLabel(month.year(), month.month() + 1)} is not over yet. Its pay run can be started from ${month.add(1, "month").startOf("month").format("D MMM")}, once the month's attendance and incentives are all in.`}
          </Text>
          <Button type="primary" disabled={!monthOver} loading={start.isPending && start.variables === group} onClick={() => start.mutate(group)}>
            Start {monthLabel(month.year(), month.month() + 1, "MMM")} pay run
          </Button>
        </>
      )}
    </Card>
  );

  return (
    <div>
      <SectionTitle
        title={`Payroll · ${monthLabel(month.year(), month.month() + 1)}`}
        subtitle={`Salaries are paid on the ${data.config.payDay}${ordinal(data.config.payDay)} of the following month`}
      />

      <div style={kpiGrid}>
        <Kpi icon={<BankOutlined />} label="This month (net)" value={money(total)} hint={total ? "From this month's pay runs" : "Start a pay run to calculate"} color="#7c3aed" />
        <Kpi
          icon={<RiseOutlined />}
          label="Last month (net)"
          value={money(lastTotal)}
          hint={total && lastTotal ? `${total >= lastTotal ? "+" : ""}${Math.round(((total - lastTotal) / lastTotal) * 100)}% this month` : "Staff and heroes"}
          color="#0891b2"
        />
        <Kpi icon={<CalendarOutlined />} label="Monthly salary committed" value={money(data.monthlyCommitted)} hint="Fixed salaries of everyone on payroll" color="#16a34a" />
        <Kpi
          icon={<UserOutlined />}
          label="Staff on payroll"
          value={`${data.headcount.staff.onPayroll} / ${data.headcount.staff.total}`}
          hint="With a salary and on payroll"
          color="#2563eb"
          onClick={() => onGoPeople("EMPLOYEE")}
        />
        <Kpi
          icon={<TeamOutlined />}
          label="Heroes on payroll"
          value={`${data.headcount.heroes.onPayroll} / ${data.headcount.heroes.total}`}
          hint={`${data.headcount.heroes.salary} salary · ${data.headcount.heroes.commission} commission`}
          color="#d97706"
          onClick={() => onGoPeople("HERO")}
        />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16, marginBottom: 16 }}>
        {runCard("EMPLOYEE", data.runs.staff)}
        {runCard("HERO", data.runs.heroes)}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <Card size="small" title="Payroll cost, last 6 months" styles={{ body: { padding: "12px 8px 4px" } }}>
          {trend.some((t) => t.Staff || t.Heroes) ? (
            <div style={{ width: "100%", height: 260 }}>
              <ResponsiveContainer>
                <BarChart data={trend} margin={{ left: 8, right: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.25)" />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={(v: number) => `₹${Math.round(v / 1000)}k`} />
                  <ChartTooltip formatter={(v) => money(Number(v))} />
                  <Legend />
                  <Bar dataKey="Staff" stackId="a" fill="#7c3aed" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="Heroes" stackId="a" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No payroll yet in the last six months" />
          )}
        </Card>

        <Card size="small" title={<span><WarningOutlined style={{ color: "#d97706" }} /> Needs attention</span>}>
          {attention.length === 0 ? (
            <Text type="secondary">Nothing to fix: everyone on payroll has a salary and somewhere to be paid.</Text>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {attention.map((row) => (
                <div key={row.text} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <Text>{row.text}</Text>
                  <Button size="small" type="link" onClick={row.fix}>Fix</Button>
                </div>
              ))}
            </div>
          )}
          <div style={{ marginTop: 16 }}>
            <Text strong>Recent pay runs</Text>
            {data.recentRuns.length === 0 ? (
              <div><Text type="secondary">None yet.</Text></div>
            ) : (
              data.recentRuns.slice(0, 6).map((run) => (
                <div
                  key={run.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenRun(run.id)}
                  onKeyDown={(e) => e.key === "Enter" && onOpenRun(run.id)}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))", cursor: "pointer" }}
                >
                  <span>{monthLabel(run.year, run.month, "MMM YYYY")} · {run.group === "EMPLOYEE" ? "Staff" : "Heroes"}</span>
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <Text strong>{money(run.netTotal)}</Text>
                    <RunStatusTag status={run.status} />
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

function ordinal(n: number) {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  return ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
}

export const thisMonth = () => dayjs().startOf("month");
