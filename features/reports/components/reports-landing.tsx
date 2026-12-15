"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Divider, Spin, Typography } from "antd";
import { DollarOutlined, FundOutlined, RetweetOutlined, SendOutlined, TeamOutlined, ToolOutlined, UserOutlined } from "@ant-design/icons";
import { DashboardPanel } from "@/features/dashboard/components/dashboard-panel";
import { useAccess } from "@/features/access/hooks/use-access";
import { getLifetimeMetrics } from "../services/reports-service";
import { OutcomeDonut } from "./report-charts";
import { KpiTiles, formatCount, formatRupees } from "./report-kpis";

const { Text, Title } = Typography;

/** The reports, each with one line saying what question it answers. */
const REPORT_LINKS = [
  { href: "/reports/bookings", label: "Bookings Report", sub: "Volume and value over time", icon: <SendOutlined /> },
  { href: "/reports/sales", label: "Sales Report", sub: "Invoiced, paid and still due", icon: <DollarOutlined /> },
  { href: "/reports/tasks", label: "Tasks Report", sub: "Subscription visit outcomes", icon: <ToolOutlined /> },
  { href: "/reports/users", label: "Users Report", sub: "Customer and hero signups", icon: <TeamOutlined /> },
  { href: "/reports/customers", label: "Customers Report", sub: "Where they come from, and who comes back", icon: <UserOutlined /> },
  { href: "/reports/repeat-bookings", label: "Service Performance", sub: "Every service: booked, done, cancelled, by state, and who comes back", icon: <RetweetOutlined /> },
  { href: "/reports/profit-loss", label: "Profit & Loss", sub: "Revenue, costs and profit, month by month", icon: <FundOutlined /> },
];

export function ReportsLanding() {
  const { canView } = useAccess();
  const reportLinks = REPORT_LINKS.filter((link) => canView(link.href));
  const { data: metrics, isLoading } = useQuery({
    queryKey: ["reports-lifetime-metrics"],
    queryFn: getLifetimeMetrics,
  });

  return (
    <div className="jf-grid-1-1">
      <DashboardPanel title="Reports & insights" subtitle="Pick a report to filter, chart and export">
        <div className="jf-quick-grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
          {reportLinks.map((link) => (
            <Link key={link.href} href={link.href} className="jf-quick">
              <span className="jf-quick-icon">{link.icon}</span>
              <span className="jf-quick-body">
                {link.label}
                <span className="jf-quick-sub">{link.sub}</span>
              </span>
            </Link>
          ))}
        </div>
      </DashboardPanel>

      <DashboardPanel title="Lifetime key metrics" subtitle="Across every booking and task on record">
        <Text strong>Task outcomes, lifetime</Text>
        <Spin spinning={isLoading}>
          <div style={{ minHeight: 220, marginTop: 8 }}>
            {metrics && <OutcomeDonut outcome={metrics.tasksOutcome} />}
          </div>
          <Divider style={{ margin: "12px 0" }} />
          {metrics && (
            <KpiTiles
              items={[
                { label: "Booking Total", value: formatCount(metrics.bookingTotal), color: "navy" },
                { label: "Booking / User", value: metrics.bookingsPerUser?.toFixed(2) ?? "—", color: "orange" },
                { label: "Booking Avg.", value: formatRupees(metrics.bookingAverage), color: "info" },
                { label: "Avg. Rev. / User", value: formatRupees(metrics.averageRevenuePerUser), color: "green" },
              ]}
            />
          )}
        </Spin>
      </DashboardPanel>
    </div>
  );
}

export function ReportsLandingTitle() {
  return <Title level={4}>Reports</Title>;
}
