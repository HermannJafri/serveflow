"use client";

import { useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { Card, Col, Row, Typography } from "antd";
import {
  ClockCircleOutlined, PercentageOutlined, RiseOutlined, ShoppingCartOutlined, TeamOutlined, UserOutlined, WalletOutlined,
  FundViewOutlined,
} from "@ant-design/icons";
import { useAccess } from "@/features/access/hooks/use-access";
import { KpiCard } from "@/features/dashboard/components/kpi-card";
import { useChartColors } from "../hooks/use-chart-colors";
import { formatDecimal, formatDuration, formatNumber, formatPercent, percentChange } from "../lib/format";
import type { AnalyticsFilterState } from "../lib/filters";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { OverviewKpis, OverviewResponse } from "../types";
import type { KpiKey } from "../lib/drilldown";
import { KpiDrilldownDrawer } from "./kpi-drilldown-drawer";
import { QueryState } from "./query-state";
import { TrendChart } from "./trend-chart";

const { Text } = Typography;

interface CardSpec {
  key: keyof OverviewKpis;
  title: string;
  icon: React.ReactNode;
  tone: "primary" | "info" | "warning" | "success" | "danger";
  format: (value: number) => string;
  goodWhen?: "up" | "down";
  hint?: (data: OverviewResponse) => string;
  spark?: "dau" | "sessions" | "conversionRate";
}

const CARDS: CardSpec[] = [
  { key: "dau", title: "Daily active users", icon: <UserOutlined />, tone: "primary", format: (v) => formatDecimal(v), hint: () => "Average per day", spark: "dau" },
  { key: "wau", title: "Weekly active users", icon: <TeamOutlined />, tone: "info", format: formatNumber, hint: (d) => `7 days to ${d.range.to}` },
  { key: "mau", title: "Monthly active users", icon: <TeamOutlined />, tone: "info", format: formatNumber, hint: (d) => `30 days to ${d.range.to}` },
  { key: "sessions", title: "Sessions", icon: <FundViewOutlined />, tone: "primary", format: formatNumber, spark: "sessions" },
  { key: "avgSessionMs", title: "Avg session length", icon: <ClockCircleOutlined />, tone: "warning", format: formatDuration },
  { key: "screensPerSession", title: "Screens per session", icon: <RiseOutlined />, tone: "warning", format: (v) => formatDecimal(v) },
  { key: "bookingConversionRate", title: "Booking conversion", icon: <PercentageOutlined />, tone: "success", format: (v) => formatPercent(v), hint: () => "Sessions that ended in a booking", spark: "conversionRate" },
  { key: "checkoutAbandonmentRate", title: "Checkout abandonment", icon: <ShoppingCartOutlined />, tone: "danger", format: (v) => formatPercent(v), goodWhen: "down", hint: () => "Reached checkout, no booking" },
  { key: "paymentFailureRate", title: "Payment failure", icon: <WalletOutlined />, tone: "danger", format: (v) => formatPercent(v), goodWhen: "down", hint: () => "Reached payment, no booking" },
];

export function OverviewTab({ filters, onOpenJourney }: { filters: AnalyticsFilterState; onOpenJourney: ((customerId: number) => void) | null }) {
  const colors = useChartColors();
  // Clicking a card shows the customers behind it, which is what the Sessions tab shows too, so it needs that key.
  const { canView } = useAccess();
  const canDrill = canView("/app-analytics#sessions");
  const [open, setOpen] = useState<KpiKey | null>(null);
  const query = useQuery({
    queryKey: ["app-analytics", "overview", filters],
    queryFn: () => appAnalyticsService.overview(filters),
    placeholderData: keepPreviousData,
  });

  return (
    <QueryState
      query={query}
      isEmpty={(data) => data.kpis.sessions === 0 && data.previous.sessions === 0}
      emptyText="No app activity in this range. Only app builds that include analytics report here."
      skeleton={
        <Row gutter={[16, 16]}>
          {CARDS.map((card) => (
            <Col key={card.key} xs={24} sm={12} lg={8}><KpiCard title={card.title} value="" icon={card.icon} tone={card.tone} loading /></Col>
          ))}
        </Row>
      }
    >
      {(data) => (
        <>
          <Row gutter={[16, 16]}>
            {CARDS.map((card) => {
              const current = data.kpis[card.key];
              const previous = data.previous[card.key];
              return (
                <Col key={card.key} xs={24} sm={12} lg={8}>
                  <div
                    role={canDrill ? "button" : undefined}
                    tabIndex={canDrill ? 0 : undefined}
                    aria-label={canDrill ? `${card.title}: show the customers behind this number` : undefined}
                    style={canDrill ? { cursor: "pointer" } : undefined}
                    onClick={canDrill ? () => setOpen(card.key) : undefined}
                    onKeyDown={canDrill ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen(card.key); } } : undefined}
                  >
                    <KpiCard
                      title={card.title}
                      value={card.format(current)}
                      icon={card.icon}
                      tone={card.tone}
                      delta={percentChange(current, previous)}
                      goodWhen={card.goodWhen ?? "up"}
                      hint={card.hint?.(data) ?? `Before: ${card.format(previous)}`}
                      sparkline={card.spark ? data.trend.map((point) => point[card.spark!]) : undefined}
                    />
                  </div>
                </Col>
              );
            })}
          </Row>
          <Text type="secondary" style={{ display: "block", margin: "8px 0 16px", fontSize: 12.5 }}>
            Compared with the {data.previousRange.from} to {data.previousRange.to} period before this one. Dates are India days.
            {canDrill && " Click a card to see the customers behind it."}
          </Text>
          <KpiDrilldownDrawer metric={open} filters={filters} onClose={() => setOpen(null)} onOpenJourney={onOpenJourney} />
          <Row gutter={[16, 16]}>
            <Col xs={24} xl={12}>
              <Card size="small" title="Users and sessions per day">
                <TrendChart
                  data={data.trend}
                  series={[
                    { key: "dau", name: "Active users", color: colors.primary },
                    { key: "sessions", name: "Sessions", color: colors.secondary },
                  ]}
                />
              </Card>
            </Col>
            <Col xs={24} xl={12}>
              <Card size="small" title="Booking conversion per day">
                <TrendChart
                  data={data.trend}
                  series={[{ key: "conversionRate", name: "Conversion", color: colors.good, format: (v) => formatPercent(v) }]}
                />
              </Card>
            </Col>
          </Row>
        </>
      )}
    </QueryState>
  );
}

