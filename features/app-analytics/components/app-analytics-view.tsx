"use client";

import { PRODUCT_NAME } from "@/constants/product";
import { Result, Skeleton, Space, Tabs, Tooltip, Typography } from "antd";
import {
  BarChartOutlined, CheckCircleOutlined, ClusterOutlined, FilterOutlined, FundOutlined, LockOutlined, RadarChartOutlined, UnorderedListOutlined, UserSwitchOutlined, WarningOutlined,
} from "@ant-design/icons";
import { useAccess, useAllowedTabs } from "@/features/access/hooks/use-access";
import { useAnalyticsUrl } from "../hooks/use-analytics-url";
import { useHashTab } from "../hooks/use-hash-tab";
import { AnalyticsFilterBar } from "./analytics-filter-bar";
import { FlowTab } from "./flow-tab";
import { FrictionTab } from "./friction-tab";
import { FunnelTab } from "./funnel-tab";
import { JourneyTab } from "./journey-tab";
import { LiveTab } from "./live-tab";
import { MetaCheckTab } from "./meta-check-tab";
import { OverviewTab } from "./overview-tab";
import { ScreensTab } from "./screens-tab";
import { SessionsTab } from "./sessions-tab";

const { Title, Text } = Typography;

/** The permission key of the page; each tab is `<page>#<tab>` in the access catalogue. */
export const APP_ANALYTICS_KEY = "/app-analytics";

function SensitiveLabel({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <Space size={6}>
      {icon}
      {text}
      <Tooltip title="Shows customers. Names appear as your access allows."><LockOutlined style={{ fontSize: 11, opacity: 0.6 }} /></Tooltip>
    </Space>
  );
}

export function AppAnalyticsView() {
  const { ready, failed } = useAccess();
  const { filters, setFilters, customerId, setCustomerId } = useAnalyticsUrl();

  const tabs = [
    { key: "overview", label: <Space size={6}><BarChartOutlined />Overview</Space> },
    { key: "live", label: <Space size={6}><RadarChartOutlined />Live</Space> },
    { key: "screens", label: <Space size={6}><UnorderedListOutlined />Screens</Space> },
    { key: "funnel", label: <Space size={6}><FilterOutlined />Funnel</Space> },
    { key: "flow", label: <Space size={6}><ClusterOutlined />User flow</Space> },
    { key: "sessions", label: <SensitiveLabel icon={<FundOutlined />} text="Sessions" /> },
    { key: "journey", label: <SensitiveLabel icon={<UserSwitchOutlined />} text="Customer journey" /> },
    { key: "friction", label: <Space size={6}><WarningOutlined />Errors & friction</Space> },
    { key: "meta", label: <Space size={6}><CheckCircleOutlined />Meta check</Space> },
  ];
  const allowed = useAllowedTabs(APP_ANALYTICS_KEY, tabs);
  const [active, select] = useHashTab(allowed.map((tab) => tab.key));

  if (!ready) {
    return failed
      ? <Result status="error" title="Could not check your access" subTitle="Reload the page to try again." />
      : <Skeleton active paragraph={{ rows: 6 }} />;
  }
  if (allowed.length === 0) return <Result status="403" title="No analytics tabs allowed" subTitle="Ask an admin to give you access in Access Control." />;

  // Only mounted for the open tab (destroyOnHidden below), so a hidden tab never polls or holds the live room.
  const content: Record<string, React.ReactNode> = {
    overview: (
      <OverviewTab
        filters={filters}
        // The journey tab only if this person may open it.
        onOpenJourney={allowed.some((tab) => tab.key === "journey")
          ? (id) => { select("journey"); setCustomerId(id); }
          : null}
      />
    ),
    live: <LiveTab />,
    screens: <ScreensTab filters={filters} />,
    funnel: <FunnelTab filters={filters} />,
    flow: <FlowTab filters={filters} />,
    sessions: <SessionsTab filters={filters} />,
    journey: <JourneyTab filters={filters} customerId={customerId} onPick={setCustomerId} />,
    friction: <FrictionTab filters={filters} />,
    meta: <MetaCheckTab />,
  };

  return (
    <div style={{ padding: "0 4px" }}>
      <div style={{ marginBottom: 12 }}>
        <Title level={4} style={{ margin: 0 }}>Customer App Analytics</Title>
        <Text type="secondary">How customers use the {PRODUCT_NAME} app and website: what they open, how long they stay, and where they leave. Dates are India days.</Text>
      </div>
      {/* The live view is always "now", the journey is one customer, and the Meta check has its own days: none take the segment filters. */}
      {active !== "live" && active !== "meta" && <AnalyticsFilterBar filters={filters} onChange={setFilters} hideSegments={active === "journey"} />}
      <Tabs
        activeKey={active}
        onChange={select}
        size="large"
        destroyOnHidden
        items={allowed.map((tab) => ({ ...tab, children: content[tab.key] }))}
      />
    </div>
  );
}
