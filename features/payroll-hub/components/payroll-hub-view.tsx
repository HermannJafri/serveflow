"use client";

import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { DatePicker, Empty, Segmented, Select, Skeleton } from "antd";
import {
  BarChartOutlined, DashboardOutlined, FileDoneOutlined, SafetyCertificateOutlined, SettingOutlined, TeamOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { useAccess } from "@/features/access/hooks/use-access";
import apiClient from "@/services/api/client";
import { getPayrollConfig, type PayGroup } from "../services/payroll-hub-service";
import { OverviewSection, thisMonth } from "./overview-section";
import { PayRunsSection } from "./pay-runs-section";
import { PayRunDetail } from "./pay-run-detail";
import { PayrollCityContext } from "./payroll-city";
import { PeopleSection } from "./people-section";
import { PoliciesSection, type PolicyKey } from "./policies-section";
import { ReportsSection } from "./reports-section";
import { SettingsSection } from "./settings-section";

type Section = "overview" | "runs" | "people" | "policies" | "reports" | "settings";

const PAYROLL_TAB = "/hra/payroll#payroll";
const POLICY_TABS = ["/hra/payroll#schedule", "/hra/payroll#holidays", "/hra/payroll#lunch", "/hra/payroll#incentives", "/hra/payroll#penalty", "/hra/leaves#quotas"];

/**
 * Payroll: the month at a glance, pay runs from draft to paid, the people and
 * their pay, the policies runs follow, reports, and (for a super admin) every
 * switch. The section and an open run live in the URL, so back works and a
 * run can be linked to.
 */
export function PayrollHubView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { isSuperAdmin, canView, ready } = useAccess();
  const payroll = canView(PAYROLL_TAB);
  const policies = POLICY_TABS.some((key) => canView(key));

  const sections = useMemo(() => {
    const all: { value: Section; label: string; icon: React.ReactNode; show: boolean }[] = [
      { value: "overview", label: "Overview", icon: <DashboardOutlined />, show: payroll },
      { value: "runs", label: "Pay runs", icon: <FileDoneOutlined />, show: payroll },
      { value: "people", label: "People", icon: <TeamOutlined />, show: payroll },
      { value: "policies", label: "Policies", icon: <SafetyCertificateOutlined />, show: payroll || policies },
      { value: "reports", label: "Reports", icon: <BarChartOutlined />, show: payroll },
      { value: "settings", label: "Settings", icon: <SettingOutlined />, show: isSuperAdmin },
    ];
    return all.filter((s) => s.show);
  }, [payroll, policies, isSuperAdmin]);

  const requested = params.get("section") as Section | null;
  const section: Section | undefined = sections.find((s) => s.value === requested)?.value ?? sections[0]?.value;
  const runParam = Number(params.get("run"));
  const runId = payroll && Number.isInteger(runParam) && runParam > 0 ? runParam : null;

  const [month, setMonth] = useState<Dayjs>(thisMonth);
  const [group, setGroup] = useState<PayGroup>(() => (params.get("group") === "HERO" ? "HERO" : "EMPLOYEE"));
  const [policy, setPolicy] = useState<PolicyKey | undefined>(undefined);

  const { data: config } = useQuery({ queryKey: ["payroll-config"], queryFn: getPayrollConfig, enabled: payroll });
  // Only the cities the viewer may see come back, so a city HR gets one and no
  // filter: the backend already keeps them to it.
  const { data: cities = [] } = useQuery({
    queryKey: ["cities-active"],
    queryFn: () =>
      apiClient
        .get<{ data: { id: number; name: string }[] }>("/geography/cities", { params: { active: "true" } })
        .then((r) => r.data.data),
    enabled: payroll,
  });
  const cityParam = Number(params.get("city"));
  const cityId = cities.some((c) => c.id === cityParam) ? cityParam : undefined;

  const go = useCallback(
    (next: { section?: Section; run?: number | null; group?: PayGroup; city?: number | null }) => {
      const query = new URLSearchParams(params.toString());
      if (next.section) query.set("section", next.section);
      if (next.run === null) query.delete("run");
      else if (next.run) query.set("run", String(next.run));
      if (next.group) query.set("group", next.group);
      if (next.city === null) query.delete("city");
      else if (next.city) query.set("city", String(next.city));
      const qs = query.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  if (!ready) return <Skeleton active paragraph={{ rows: 8 }} />;
  if (!section) return <Empty description="You do not have access to payroll" />;

  const cityFilter = cities.length > 1 && (runId || (section !== "policies" && section !== "settings")) ? (
    <Select
      allowClear
      showSearch
      optionFilterProp="label"
      placeholder="All cities"
      style={{ minWidth: 180 }}
      value={cityId}
      onChange={(value?: number) => go({ city: value ?? null })}
      options={cities.map((c) => ({ value: c.id, label: c.name }))}
    />
  ) : null;

  if (runId) {
    return (
      <PayrollCityContext.Provider value={cityId}>
        {cityFilter ? <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 12 }}>{cityFilter}</div> : null}
        <PayRunDetail key={runId} runId={runId} onBack={() => go({ run: null })} />
      </PayrollCityContext.Provider>
    );
  }

  const openRun = (id: number) => go({ run: id });

  return (
    <PayrollCityContext.Provider value={cityId}>
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
        <div style={{ overflowX: "auto", maxWidth: "100%" }}>
          <Segmented
            size="large"
            value={section}
            onChange={(v) => { setPolicy(undefined); go({ section: v as Section, run: null }); }}
            options={sections.map((s) => ({
              value: s.value,
              label: <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "0 4px" }}>{s.icon}{s.label}</span>,
            }))}
          />
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {cityFilter}
          {section === "overview" ? (
            <DatePicker
              picker="month"
              value={month}
              allowClear={false}
              format="MMMM YYYY"
              disabledDate={(d) => d.isAfter(dayjs().add(1, "month"), "month")}
              onChange={(v) => v && setMonth(v.startOf("month"))}
            />
          ) : null}
        </div>
      </div>

      {section === "overview" ? (
        <OverviewSection
          month={month}
          onOpenRun={openRun}
          onGoPeople={(g) => { setGroup(g); go({ section: "people", group: g }); }}
          onGoPolicies={canView("/hra/payroll#holidays") ? () => { setPolicy("holidays"); go({ section: "policies" }); } : undefined}
        />
      ) : null}
      {section === "runs" ? <PayRunsSection onOpenRun={openRun} /> : null}
      {section === "people" ? (
        <PeopleSection group={group} onGroupChange={(g) => { setGroup(g); go({ group: g }); }} config={config} />
      ) : null}
      {section === "policies" ? <PoliciesSection canManageStructures={payroll} initialPolicy={policy} /> : null}
      {section === "reports" ? <ReportsSection /> : null}
      {section === "settings" ? <SettingsSection canEdit={isSuperAdmin} /> : null}
    </div>
    </PayrollCityContext.Provider>
  );
}
