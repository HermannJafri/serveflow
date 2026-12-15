"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Badge, Result, Tabs } from "antd";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { listHeroes } from "../services/heroes-service";
import { HeroDetailsTab } from "./hero-details-tab";
import { HeroTeamTab } from "./hero-team-tab";
import { JobRolesTab } from "./job-roles-tab";
import { VerificationTab } from "./verification-tab";

/**
 * Heroes: the roster, the queue of sign-ups waiting to be verified, today's
 * two-hero teams, and the job roles heroes are hired for. Tab keys are the access keys (/heroes#details…),
 * so they stay as they were.
 */
export function HeroesView() {
  const { data: pendingData } = useQuery({
    queryKey: ["heroes", "verification"],
    queryFn: () => listHeroes({ status: "PENDING_APPROVAL", limit: 100 }),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });
  const [rosterCount, setRosterCount] = useState<number | null>(null);
  const pendingCount = pendingData?.total ?? 0;

  const tabItems = [
    {
      key: "details",
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          Directory
          {rosterCount != null ? <Badge count={rosterCount} overflowCount={9999} color="var(--jf-surface-muted)" style={{ color: "var(--jf-text-secondary)" }} /> : null}
        </span>
      ),
      children: <HeroDetailsTab onCountChange={setRosterCount} />,
    },
    {
      key: "verification",
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          Verification queue
          {pendingCount > 0 ? <Badge count={pendingCount} color="#D97706" className="verification-tag" /> : null}
        </span>
      ),
      children: <VerificationTab />,
    },
    { key: "team", label: "Hero Team", children: <HeroTeamTab /> },
    { key: "job-roles", label: "Job roles", children: <JobRolesTab /> },
  ];
  const allowedTabs = useAllowedTabs("/heroes", tabItems);

  return allowedTabs.length > 0
    ? <Tabs defaultActiveKey={allowedTabs[0]?.key} items={allowedTabs} />
    : <Result status="403" title="No hero tabs allowed" />;
}
