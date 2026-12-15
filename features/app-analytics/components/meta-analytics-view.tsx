"use client";

import { Typography } from "antd";
import { MetaCheckTab } from "./meta-check-tab";

const { Title, Text } = Typography;

/**
 * Meta Analytics: App Analytics' Meta check as a page of its own, so the
 * day-by-day comparison with Events Manager is in the menu rather than a tab
 * deep. Same report and the same permission (/app-analytics#meta); the menu
 * hides the entry from anyone who may not open it.
 */
export function MetaAnalyticsView() {
  return (
    <div style={{ padding: "0 4px" }}>
      <div style={{ marginBottom: 12 }}>
        <Title level={4} style={{ margin: 0 }}>Meta Analytics</Title>
        <Text type="secondary">
          What should have reached Meta each day — sign-ups, purchases and bookings — from our own records, to set
          beside Events Manager.
        </Text>
      </div>
      <MetaCheckTab />
    </div>
  );
}
