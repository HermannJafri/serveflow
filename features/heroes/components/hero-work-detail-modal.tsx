"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Avatar,
  Card,
  DatePicker,
  Empty,
  Button,
  Space,
  Spin,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  type TableProps,
} from "antd";
import { ArrowLeftOutlined, UserOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { BookingStatusBadge } from "@/features/bookings/components/booking-status-badge";
import type { BookingStatus } from "@/features/bookings/types";
import { getHeroWork, type HeroWorkBooking } from "../services/heroes-service";
import { HeroPayslipPanel } from "./hero-payslip-panel";
import { formatTime12h } from "@/lib/utils/format-time";

const { Text, Title } = Typography;

interface Props {
  heroId: number | null;
  onClose: () => void;
}

const thisMonth = (): [Dayjs, Dayjs] => [dayjs().startOf("month"), dayjs().endOf("month")];

export function HeroWorkDetailModal({ heroId, onClose }: Props) {
  // Opens on this month; cleared, it is the hero's whole record.
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(thisMonth);
  const params = range ? { from: range[0].format("YYYY-MM-DD"), to: range[1].format("YYYY-MM-DD") } : null;
  const { data, isLoading } = useQuery({
    queryKey: ["hero-work", heroId, params?.from ?? "all", params?.to ?? "all"],
    queryFn: () => getHeroWork(heroId!, params),
    enabled: heroId != null,
    // Changing the dates keeps the page up while the new figures load.
    placeholderData: keepPreviousData,
  });

  const columns: TableProps<HeroWorkBooking>["columns"] = [
    {
      title: "Booking",
      render: (_, b) => (
        <div>
          <Text strong>{b.bookingNo}</Text>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {b.serviceCategory ?? "-"}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: "Customer",
      render: (_, b) => (
        <div>
          <Text>{b.customerName}</Text>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {b.cityName ?? "-"}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: "Scheduled",
      render: (_, b) =>
        b.scheduledDate ? (
          <div>
            <Text style={{ fontSize: 13 }}>
              {dayjs(b.scheduledDate).format("DD MMM YYYY")}
            </Text>
            {b.scheduledFromTime && (
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {formatTime12h(b.scheduledFromTime)}
                </Text>
              </div>
            )}
          </div>
        ) : (
          "-"
        ),
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (status: string) => (
        <BookingStatusBadge status={status as BookingStatus} />
      ),
    },
    {
      title: "Role",
      dataIndex: "role",
      render: (role: string) =>
        role === "PARTNER" ? <Tag color="purple">Partner</Tag> : <Tag>Primary</Tag>,
    },
    {
      title: "Amount",
      dataIndex: "payableTotal",
      align: "right",
      render: (amount: number) => <Text strong>₹{amount.toLocaleString("en-IN")}</Text>,
    },
    {
      title: "Completed On",
      dataIndex: "completedAt",
      render: (completedAt: string | null) =>
        completedAt ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {dayjs(completedAt).format("DD MMM, h:mm A")}
          </Text>
        ) : (
          "-"
        ),
    },
  ];

  if (heroId == null) return null;

  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          marginBottom: 18,
        }}
      >
        <Space size={12}>
          <Button
            shape="circle"
            icon={<ArrowLeftOutlined />}
            onClick={onClose}
            aria-label="Back to heroes"
          />
          {data ? (
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Avatar icon={<UserOutlined />} src={data.hero.profilePhotoUrl ?? undefined} size={36} />
            <div>
              <Title level={5} style={{ margin: 0 }}>
                {data.hero.name ?? data.hero.phone}
              </Title>
              <Text type="secondary" style={{ fontSize: 12 }}>
                {data.hero.jobRoles.length ? data.hero.jobRoles.map((r) => r.name).join(", ") : "-"} · {data.hero.cityName ?? "-"}
                {data.hero.hubName ? ` · ${data.hero.hubName}` : ""}
              </Text>
            </div>
          </div>
        ) : (
            <Title level={5} style={{ margin: 0 }}>Hero Work History</Title>
          )}
        </Space>
      </div>
      {isLoading || !data ? (
        <Card style={{ textAlign: "center", padding: 48 }}>
          <Spin />
        </Card>
      ) : (
        <Card>
        <Tabs
          items={[
            {
              key: "work",
              label: "Work History",
              children: (
                <>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            <Text type="secondary" style={{ fontSize: 12 }}>Dates</Text>
            <DatePicker.RangePicker
              value={range}
              onChange={(v) => setRange(v && v[0] && v[1] ? [v[0], v[1]] : null)}
              format="DD MMM YYYY"
              allowClear
              presets={[
                { label: "This month", value: thisMonth() },
                { label: "Last month", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
                { label: "Last 7 days", value: [dayjs().subtract(6, "day"), dayjs()] },
              ]}
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              {range ? "Counts, amounts and the list are for these days." : "All time."}
            </Text>
          </div>

          {/* Stats cards */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 12,
              marginBottom: 20,
            }}
          >
            <Card size="small">
              <Statistic title="Completed" value={data.stats.completed} valueStyle={{ color: "var(--jf-success)" }} />
            </Card>
            <Card size="small">
              <Statistic title="Active" value={data.stats.active} valueStyle={{ color: "var(--jf-info)" }} />
            </Card>
            <Card size="small">
              <Statistic title="Cancelled" value={data.stats.cancelled} valueStyle={{ color: "var(--jf-danger)" }} />
            </Card>
            <Card size="small">
              <Statistic title="Total Bookings" value={data.stats.totalBookings} />
            </Card>
            <Card size="small">
              <Statistic
                title="Completed Revenue"
                value={data.stats.completedRevenue}
                prefix="₹"
                valueStyle={{ fontSize: 18 }}
              />
            </Card>
            <Card size="small">
              <Statistic
                title="Work Value"
                value={data.stats.workValue ?? 0}
                prefix="₹"
                valueStyle={{ fontSize: 18 }}
              />
              <Text type="secondary" style={{ fontSize: 11 }}>
                Full bill of the completed jobs
              </Text>
            </Card>
            <Card size="small">
              <Statistic
                title="Incentives Earned"
                value={data.stats.incentiveEarnings}
                prefix="₹"
                valueStyle={{ fontSize: 18, color: "var(--jf-warning)" }}
              />
            </Card>
            <Card size="small">
              <Statistic
                title="Referral Earnings"
                value={data.stats.referralEarnings}
                prefix="₹"
                valueStyle={{ fontSize: 18, color: "var(--jf-success)" }}
              />
              <Text type="secondary" style={{ fontSize: 11 }}>
                {data.stats.referralsSuccessful}/{data.stats.referralsJoined} successful referrals
              </Text>
            </Card>
            <Card size="small">
              <Statistic
                title="Monthly Salary"
                value={data.stats.monthlySalary}
                prefix="₹"
                valueStyle={{ fontSize: 18 }}
              />
            </Card>
            <Card size="small">
              <Statistic
                title="Rating"
                value={data.hero.rating.toFixed(2)}
                suffix={`(${data.hero.totalRatings})`}
                valueStyle={{ fontSize: 18, color: "var(--jf-warning)" }}
              />
            </Card>
          </div>

          {/* Bookings table */}
          <Title level={5} style={{ marginBottom: 12 }}>
            Work History ({data.bookings.length})
          </Title>
          {data.bookings.length === 0 ? (
            <Empty description="No bookings yet" />
          ) : (
            <Table
              rowKey="id"
              dataSource={data.bookings}
              columns={columns}
              size="small"
              pagination={{ pageSize: 10, showSizeChanger: false }}
              scroll={{ y: 360 }}
            />
          )}
                </>
              ),
            },
            {
              key: "payslip",
              label: "Salary & Payslip",
              children: (
                <HeroPayslipPanel heroId={data.hero.id} heroName={data.hero.name} />
              ),
            },
          ]}
        />
        </Card>
      )}
    </div>
  );
}
