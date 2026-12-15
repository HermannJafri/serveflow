"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert, Card, Col, Empty, List, Row, Segmented, Space, Statistic, Tag, Tooltip, Typography,
  type TableProps,
} from "antd";
import { GiftOutlined, SearchOutlined, TrophyOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import {
  getReferralOverview, getReferrals, type ReferralRow, type ReferralStatus,
} from "../services/referrals-service";

const { Text } = Typography;

const PAGE_SIZE = 25;

/**
 * Who brought whom, and what it cost.
 *
 * Read from customer_referrals — one row per referred customer, written the
 * moment they sign up with a code — rather than derived from the referrer's
 * phone number on the customer record. The derived version could not say which
 * booking earned a reward or how much was paid, and a phone number
 * reassigned to another account would have silently rewritten history.
 */
export function ReferralsTab() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ReferralStatus | "ALL">("ALL");

  const { data: overview } = useQuery({
    queryKey: ["referral-overview"],
    queryFn: getReferralOverview,
    refetchInterval: 60_000,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["referrals", page, search, status],
    queryFn: () =>
      getReferrals({
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
        status: status === "ALL" ? undefined : status,
      }),
    refetchInterval: 60_000,
  });

  const config = overview?.config;

  const columns: TableProps<ReferralRow>["columns"] = [
    {
      title: "Referrer",
      key: "referrer",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{row.referrer.name ?? row.referrer.phone}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.referrer.phone} · <Text code>{row.referralCode}</Text>
          </Text>
        </Space>
      ),
    },
    {
      title: "Brought in",
      key: "referred",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{row.referredCustomer.name ?? row.referredCustomer.phone}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.referredCustomer.phone}
          </Text>
        </Space>
      ),
    },
    {
      title: "Joined",
      dataIndex: "createdAt",
      key: "createdAt",
      render: (value: string) => dayjs(value).format("DD MMM YYYY"),
    },
    {
      title: "Status",
      key: "status",
      render: (_, row) =>
        row.status === "REWARDED" ? (
          <Tooltip
            title={
              row.rewardedAt
                ? `Paid ${dayjs(row.rewardedAt).format("DD MMM YYYY, HH:mm")}`
                : undefined
            }
          >
            <Tag color="green">Rewarded</Tag>
          </Tooltip>
        ) : (
          // The reward is earned on a completed and paid booking, not on the
          // signup — so "pending" here means the friend has not finished one yet.
          <Tooltip title="Waiting for this customer's first completed and paid booking">
            <Tag>Pending</Tag>
          </Tooltip>
        ),
    },
    {
      title: "Qualifying booking",
      key: "booking",
      render: (_, row) =>
        row.qualifyingBooking ? (
          <Text code>{row.qualifyingBooking.bookingNo}</Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Paid",
      key: "paid",
      align: "right",
      render: (_, row) =>
        row.status === "REWARDED" ? (
          <Space direction="vertical" size={0} style={{ textAlign: "right" }}>
            <Text>₹{row.referrerAmount} to referrer</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              ₹{row.referredAmount} to friend
            </Text>
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {config && (!config.enabled || !config.referralEnabled) && (
        <Alert
          type="warning"
          showIcon
          message="Refer & Earn is switched off"
          description={
            config.enabled
              ? "Referrals are still recorded when someone signs up with a code, but nothing is credited until this is turned back on in Settings."
              : "The wallet itself is off, so there is nowhere for a referral reward to go. Referrals are still recorded."
          }
        />
      )}

      <Row gutter={[12, 12]}>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic
              title="Referrals"
              value={overview?.summary.totalReferrals ?? 0}
              prefix={<GiftOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic
              title="Rewarded"
              value={overview?.summary.rewardedReferrals ?? 0}
              valueStyle={{ color: "var(--jf-success)" }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic
              title="Awaiting first booking"
              value={overview?.summary.pendingReferrals ?? 0}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small">
            <Statistic title="Paid out" prefix="₹" value={overview?.summary.rupeesPaidOut ?? 0} precision={2} />
          </Card>
        </Col>
      </Row>

      {config && (
        <Alert
          type="info"
          showIcon={false}
          message={
            <Text style={{ fontSize: 13 }}>
              Currently paying <strong>₹{config.referrerAmount}</strong> to the referrer and{" "}
              <strong>₹{config.referredAmount}</strong> to the friend
              , into their wallet, once the referred customer completes and pays for a
              booking. Change these in{" "}
              <strong>Settings → App Config → Wallet &amp; Referrals</strong>.
            </Text>
          }
        />
      )}

      <Card
        size="small"
        title="Referral history"
        extra={
          <Space>
            <Segmented
              size="small"
              value={status}
              onChange={(value) => {
                setStatus(value as ReferralStatus | "ALL");
                setPage(1);
              }}
              options={[
                { label: "All", value: "ALL" },
                { label: "Rewarded", value: "REWARDED" },
                { label: "Pending", value: "PENDING" },
              ]}
            />
            <TypewriterSearchInput
              allowClear
              prefix={<SearchOutlined />}
              style={{ width: 260 }}
              phrases={["Search name, phone or code"]}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </Space>
        }
      >
        <DataTable<ReferralRow>
          rowKey="id"
          size="small"
          loading={isLoading}
          dataSource={data?.data ?? []}
          columns={columns}
          locale={{ emptyText: <Empty description="No referrals yet" /> }}
          pagination={{
            current: page,
            pageSize: PAGE_SIZE,
            total: data?.pagination.total ?? 0,
            onChange: setPage,
            showSizeChanger: false,
            showTotal: (total) => `${total} referrals`,
          }}
        />
      </Card>

      <Card size="small" title={<Space><TrophyOutlined />Top referrers</Space>}>
        {!overview || overview.topReferrers.length === 0 ? (
          <Empty description="No referrals yet" />
        ) : (
          <List
            size="small"
            dataSource={overview.topReferrers}
            renderItem={(row) => (
              <List.Item>
                <List.Item.Meta
                  title={row.customer?.name ?? row.customer?.phone ?? "Unknown"}
                  description={
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {row.customer?.phone} · code {row.customer?.referralCode ?? "—"}
                    </Text>
                  }
                />
                <Space>
                  <Tag color="purple">{row.totalReferrals} referred</Tag>
                  <Tag color="green">{row.rewardedReferrals} rewarded</Tag>
                  <Tag>₹{row.rupeesEarned}</Tag>
                </Space>
              </List.Item>
            )}
          />
        )}
      </Card>
    </div>
  );
}
