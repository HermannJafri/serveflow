"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Tabs } from "antd";
import { ApartmentOutlined, EnvironmentOutlined, FlagOutlined, TeamOutlined } from "@ant-design/icons";
import { StatesAndCitiesView } from "./states-and-cities-view";
import { HubsView } from "./hubs-view";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { listCities, listHubs, listStates } from "../services/master-service";

const CSS = `
.geo-kpis { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; margin-bottom: 8px; }
.geo-kpi { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 12px;
  border: 1px solid var(--jf-border); background: var(--ant-color-bg-container); }
.geo-kpi-icon { width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; font-size: 16px;
  color: var(--k); background: color-mix(in srgb, var(--k) 14%, transparent); }
.geo-kpi-label { font-size: 12px; color: var(--jf-text-secondary); }
.geo-kpi-value { font-size: 19px; font-weight: 700; line-height: 1.2; }
.geo-kpi-of { font-size: 12px; font-weight: 500; color: var(--jf-text-secondary); margin-left: 4px; }
`;

/**
 * Admin → Geography: where Jiffit works. States and their cities on one tab,
 * hubs — each with a service area and a separate check-in area — on the other.
 */
export function GeographyView() {
  const { data: states = [] } = useQuery({ queryKey: ["states"], queryFn: listStates });
  const { data: cities = [] } = useQuery({ queryKey: ["cities"], queryFn: () => listCities() });
  const { data: hubs = [] } = useQuery({ queryKey: ["hubs", undefined], queryFn: () => listHubs() });

  const tabItems = [
    { key: "states-cities", label: "States & Cities", children: <StatesAndCitiesView hideHeader /> },
    { key: "hubs", label: "Hubs", children: <HubsView hideHeader /> },
  ];
  const allowedTabs = useAllowedTabs("/master/geography", tabItems);
  // The tab lives in the URL so coming back from a hub's page lands on Hubs.
  const router = useRouter();
  const tabParam = useSearchParams().get("tab");
  const activeTab = allowedTabs.some((t) => t.key === tabParam) ? tabParam! : allowedTabs[0]?.key;

  const kpis = [
    { label: "States", value: states.length, of: states.filter((s) => s.isActive).length, icon: <FlagOutlined />, color: "#7c3aed" },
    { label: "Cities", value: cities.length, of: cities.filter((c) => c.isActive).length, icon: <EnvironmentOutlined />, color: "#0891b2" },
    { label: "Hubs", value: hubs.length, of: hubs.filter((h) => h.isActive).length, icon: <ApartmentOutlined />, color: "#d97706" },
    { label: "Heroes on hubs", value: hubs.reduce((sum, h) => sum + h._count.heroes, 0), of: null, icon: <TeamOutlined />, color: "#16a34a" },
  ];

  return (
    <div>
      <style>{CSS}</style>
      <div className="geo-kpis">
        {kpis.map((k) => (
          <div key={k.label} className="geo-kpi" style={{ ["--k" as string]: k.color }}>
            <span className="geo-kpi-icon">{k.icon}</span>
            <div>
              <div className="geo-kpi-label">{k.label}</div>
              <div className="geo-kpi-value">
                {k.value}
                {k.of != null ? <span className="geo-kpi-of">{k.of} active</span> : null}
              </div>
            </div>
          </div>
        ))}
      </div>
      {allowedTabs.length > 0 ? (
        <Tabs
          items={allowedTabs}
          activeKey={activeTab}
          onChange={(key) => router.replace(`/master/geography?tab=${key}`, { scroll: false })}
          indicator={{ size: (origin) => origin - 20, align: "center" }} />
      ) : null}
    </div>
  );
}
