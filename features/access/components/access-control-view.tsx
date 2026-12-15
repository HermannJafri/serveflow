"use client";

import { Tabs } from "antd";
import { HistoryOutlined, SafetyCertificateOutlined, TeamOutlined } from "@ant-design/icons";
import { useAllowedTabs } from "../hooks/use-access";
import { ActivityPanel } from "./activity-panel";
import { PeoplePanel } from "./people-panel";
import { RolesPanel } from "./roles-panel";

/**
 * Admin → Access Control.
 *
 * Three questions, one screen each: what can a role do (Roles), what can this
 * person do and on whose data (People), and who changed what (Activity).
 */
export function AccessControlView() {
  const tabs = useAllowedTabs("/rules", [
    {
      key: "roles",
      label: <span className="access-tab-label"><SafetyCertificateOutlined /> Roles &amp; permissions</span>,
      children: <RolesPanel />,
    },
    {
      key: "people",
      label: <span className="access-tab-label"><TeamOutlined /> People</span>,
      children: <PeoplePanel />,
    },
    {
      key: "activity",
      label: <span className="access-tab-label"><HistoryOutlined /> Activity</span>,
      children: <ActivityPanel />,
    },
  ]);

  return (
    <div className="access-page">
      <div className="access-intro">
        <div className="access-intro-step">
          <span className="access-intro-num">1</span>
          <span>
            <strong>Role</strong>
            <span className="access-muted">What someone can open and do — screens, tabs, actions and Home blocks.</span>
          </span>
        </div>
        <div className="access-intro-step">
          <span className="access-intro-num">2</span>
          <span>
            <strong>Data scope</strong>
            <span className="access-muted">Whose data they see — every region, or chosen states, cities and hubs.</span>
          </span>
        </div>
        <div className="access-intro-step">
          <span className="access-intro-num">3</span>
          <span>
            <strong>Exceptions</strong>
            <span className="access-muted">One person&apos;s additions to, or removals from, their role.</span>
          </span>
        </div>
      </div>
      <Tabs items={tabs} className="access-tabs" />
    </div>
  );
}
