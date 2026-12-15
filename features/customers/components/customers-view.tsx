"use client";

import { useState } from "react";
import dayjs from "dayjs";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Col, Row, Statistic, Tabs } from "antd";
import { PlusOutlined, TeamOutlined, UserAddOutlined, UserDeleteOutlined } from "@ant-design/icons";
import { getCustomerStats } from "../services/customers-service";
import { CustomerList, type JoinedRange } from "./customer-list";
import { CustomerDetailDrawer } from "./customer-detail-drawer";
import { CustomerFormDrawer } from "./customer-form-drawer";
import { ReferralsTab } from "./referrals-tab";
import { DemandTab } from "./demand-tab";
import { WalletTab } from "./wallet-tab";
import { SignupsBookingsCard } from "./signups-bookings-card";
import { useAllowedTabs } from "@/features/access/hooks/use-access";

export function CustomersView() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  // Which days the list shows customers who joined on. Held here so the
  // Registered today card can point the list at today.
  const [joinedRange, setJoinedRange] = useState<JoinedRange>(null);

  // The Registered card follows the list's Joined filter: with days picked it
  // counts those days, and without it, today. It used to be today whatever
  // the list was showing.
  const range = joinedRange
    ? { from: joinedRange[0].format("YYYY-MM-DD"), to: joinedRange[1].format("YYYY-MM-DD") }
    : undefined;
  const { data: stats } = useQuery({
    queryKey: ["customer-stats", range?.from ?? null, range?.to ?? null],
    queryFn: () => getCustomerStats(range),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  // An older backend ignores the range and sends no `registered`; then the
  // card can only honestly show today, and says so.
  const rangeHonoured = !!range && stats?.registered?.from === range.from && stats?.registered?.to === range.to;
  const signups = rangeHonoured ? stats?.registered : stats?.today;
  // Same rule for the booking split: only the days asked for if the backend
  // honoured them, otherwise today's, and nothing from a backend without it.
  const bookings = rangeHonoured
    ? stats?.bookings?.from === range!.from && stats?.bookings?.to === range!.to ? stats?.bookings : undefined
    : stats?.bookingsToday;
  // Only when it covers the days the card shows.
  const meta = stats?.meta && (rangeHonoured
    ? stats.meta.from === range!.from && stats.meta.to === range!.to
    : !range)
    ? stats.meta
    : undefined;
  const period = !rangeHonoured
    ? "Today"
    : range!.from === range!.to
      ? dayjs(range!.from).format("D MMM")
      : `${dayjs(range!.from).format("D MMM")} – ${dayjs(range!.to).format("D MMM")}`;

  const tabItems = [
    {
      key: "all",
      label: "All Customers",
      children: (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Row gutter={[12, 12]}>
            <Col xs={24} sm={12} md={6}>
              <Card size="small" className="dashboard-compact-stat-card">
                <Statistic
                  title="Total Customers"
                  value={stats?.total ?? 0}
                  prefix={<TeamOutlined />}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card size="small" className="dashboard-compact-stat-card">
                <Statistic
                  title="Active"
                  value={stats?.active ?? 0}
                  valueStyle={{ color: "var(--jf-success)" }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card size="small" className="dashboard-compact-stat-card">
                <Statistic
                  title="Inactive"
                  value={stats?.inactive ?? 0}
                  prefix={<UserDeleteOutlined />}
                  valueStyle={{ color: "var(--jf-danger)" }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} md={6}>
              <Card size="small" className="dashboard-compact-stat-card">
                <Statistic
                  title="New This Month"
                  value={stats?.newThisMonth ?? 0}
                  prefix={<UserAddOutlined />}
                  valueStyle={{ color: "var(--jf-primary-text)" }}
                />
              </Card>
            </Col>
          </Row>

          {/*
            Sign-ups and bookings on the days the list is filtered to (today
            when it is not), per platform - see SignupsBookingsCard.
          */}
          <SignupsBookingsCard
            period={period}
            signups={signups}
            bookings={bookings}
            meta={meta}
            onShowThem={
              range ? undefined : () => setJoinedRange([dayjs().startOf("day"), dayjs().startOf("day")])
            }
          />

          <Card styles={{ body: { padding: 16 } }}>
            <CustomerList
              onSelect={(id) => setSelectedId(id)}
              joinedRange={joinedRange}
              onJoinedRangeChange={setJoinedRange}
            />
          </Card>
        </div>
      ),
    },
    { key: "referrals", label: "Referrals", children: <ReferralsTab /> },
    // Mounted only when opened: the map and its polling have no business
    // running behind the customer list.
    { key: "demand", label: "Demand", children: <DemandTab />, destroyOnHidden: true },
    { key: "wallet", label: "Wallet", children: <WalletTab /> },
  ];
  const allowedTabs = useAllowedTabs("/customers", tabItems);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center" }}>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateOpen(true)}
        >
          Add Customer
        </Button>
      </div>

      <Tabs items={allowedTabs} />

      <CustomerDetailDrawer
        customerId={selectedId}
        onClose={() => setSelectedId(null)}
      />

      <CustomerFormDrawer
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />
    </div>
  );
}
