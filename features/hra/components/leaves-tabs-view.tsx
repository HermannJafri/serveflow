"use client";

import { Tabs } from "antd";
import { HraLeavesView } from "./leaves-view";
import { HeroLeavesView } from "./hero-leaves-view";
import { WeekendLeaveRequestsView } from "./weekend-leave-requests-view";
import { OffDayWorkRequestsView } from "./off-day-work-requests-view";
import { LeaveQuotasView } from "@/features/leave-balance/components/leave-quotas-view";
import { HraDashboardView } from "./hra-dashboard";
import { LoginLogsView } from "./login-logs-view";
import { HeroAttendanceView } from "./hero-attendance-view";
import { HraAttendanceView } from "./attendance-view";
import { useAccess, useAllowedTabs } from "@/features/access/hooks/use-access";
import { LeaveEligibilityView } from "./leave-eligibility-view";

export function LeavesTabsView() {
  const tabItems = [
    // First, so HR lands on the overview of their regions.
    { key: "hr-dashboard", label: "HR Dashboard", children: <HraDashboardView hideHeader /> },
    { key: "staff", label: "Staff Leaves", children: <HraLeavesView hideHeader /> },
    { key: "hero", label: "Hero Leaves", children: <HeroLeavesView hideHeader /> },
    { key: "weekend", label: "Weekend Leave Requests", children: <WeekendLeaveRequestsView hideHeader /> },
    { key: "offday", label: "Off-Day Work Requests", children: <OffDayWorkRequestsView hideHeader /> },
    { key: "quotas", label: "Leave Quotas", children: <LeaveQuotasView hideHeader /> },
    { key: "login-logs", label: "Login Audit Log", children: <LoginLogsView hideHeader /> },
    { key: "hero-attendance", label: "Hero Attendance", children: <HeroAttendanceView hideHeader /> },
    { key: "staff-attendance", label: "Staff Attendance", children: <HraAttendanceView hideHeader /> },
  ];
  const { isSuperAdmin } = useAccess();
  const allowedTabs = [
    ...useAllowedTabs("/hra/leaves", tabItems),
    // Super admin only, not a grantable tab: who may apply for leave, and the
    // switch to allow or block someone over the six-months rule.
    ...(isSuperAdmin
      ? [{ key: "leave-eligibility", label: "Leave Eligibility", children: <LeaveEligibilityView /> }]
      : []),
  ];

  return (
    <div>
      {allowedTabs.length > 0 ? <Tabs items={allowedTabs} /> : null}
    </div>
  );
}
