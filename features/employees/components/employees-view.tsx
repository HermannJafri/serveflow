"use client";

import { Badge, Tabs } from "antd";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import { listVerificationQueue } from "../services/verification-service";
import { EmployeeVerificationTab } from "./employee-verification-tab";
import { EmployeesTab } from "./employees-tab";

/**
 * Dashboard staff. Roles, their permissions and each person's scope live in
 * Admin → Access Control; this screen is the people themselves.
 *
 * Verification is a tab here rather than its own page because it is the same
 * people at a different moment. It shows only to those who hold
 * employees.verify, which is Admin and Super Admin unless the owner grants it.
 */
export function EmployeesView() {
  const { can } = useAccess();
  const canVerify = can("employees.verify");

  // Shares its key with the tab's own query, so the badge and the table never
  // disagree and opening the tab costs no second request.
  const { data: queue } = useQuery({
    queryKey: ["employees", "verification", "queue"],
    queryFn: listVerificationQueue,
    enabled: canVerify,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  const waiting = (queue ?? []).filter((row) => row.verificationStatus === "PENDING_APPROVAL").length;

  if (!canVerify) return <EmployeesTab />;

  return (
    <Tabs
      items={[
        { key: "employees", label: "Employees", children: <EmployeesTab /> },
        {
          key: "verification",
          label: (
            <Badge count={waiting} size="small" offset={[8, -2]}>
              Verification
            </Badge>
          ),
          children: <EmployeeVerificationTab />,
        },
      ]}
    />
  );
}
