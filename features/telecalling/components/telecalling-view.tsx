"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Result, Skeleton, Tabs } from "antd";
import { getMeta } from "../services/telecalling-service";
import { CampaignsPanel } from "./campaigns-panel";
import { MyCalls } from "./my-calls";
import { TeamReportPanel } from "./team-report";

/**
 * Telecalling: "My calls" for everyone with the page, "Campaigns" and "Team
 * report" for whoever manages them. A manager lands on Campaigns; a caller only ever sees their own.
 */
export function TelecallingView() {
  const meta = useQuery({ queryKey: ["telecalling", "meta"], queryFn: getMeta, staleTime: 300_000 });
  const [tab, setTab] = useState<string | null>(null);

  if (meta.isLoading) return <Skeleton active paragraph={{ rows: 8 }} />;
  if (!meta.data) return <Result status="warning" title="Telecalling could not be loaded" subTitle="Refresh the page to try again." />;

  const manage = meta.data.canManage;
  const active = tab ?? (manage ? "campaigns" : "my");

  return (
    <div className="tc-page">
      <div className="tc-head">
        <h1>Telecalling</h1>
        <p>
          {manage
            ? "Import calling lists, choose who calls them, and follow every call to a closed deal or a hired hero."
            : "The people handed to you to call. Record how each call went — follow-ups come back on their own."}
        </p>
      </div>
      <Tabs
        activeKey={active}
        onChange={setTab}
        items={[
          ...(manage ? [{ key: "campaigns", label: "Campaigns", children: <CampaignsPanel meta={meta.data} /> }] : []),
          // Who called how much, what it ended in and what it sold — for managers.
          ...(manage ? [{ key: "team", label: "Team report", children: <TeamReportPanel meta={meta.data} /> }] : []),
          { key: "my", label: "My calls", children: <MyCalls meta={meta.data} /> },
        ]}
      />
    </div>
  );
}
