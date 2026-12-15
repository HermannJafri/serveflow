"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Card, Col, DatePicker, Row, Segmented, Space, Statistic, Tag, Tooltip, Typography,
  type TableProps,
} from "antd";
import { SearchOutlined, WarningOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import {
  getWalletTopUps, WALLET_TOPUP_STATUS_META,
  type WalletTopUpRow, type WalletTopUpStatus,
} from "../services/wallet-service";

const { Text } = Typography;
const { RangePicker } = DatePicker;

const PAGE_SIZE = 25;

type StatusFilter = WalletTopUpStatus | "ALL";

/**
 * Money customers put into their own wallets.
 *
 * Every recharge is written before its payment link, so an abandoned checkout
 * leaves a PENDING row rather than nothing at all — which is the point of the
 * screen. "I paid and it never arrived" is answerable here, with a reference
 * and a time, instead of from the gateway's own dashboard.
 */
export function WalletRechargesTab() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [range, setRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);

  const from = range?.[0]?.format("YYYY-MM-DD");
  const to = range?.[1]?.format("YYYY-MM-DD");

  const { data, isLoading } = useQuery({
    queryKey: ["wallet-top-ups", page, search, status, from, to],
    queryFn: () =>
      getWalletTopUps({
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
        status: status === "ALL" ? undefined : status,
        from,
        to,
      }),
  });

  const columns: TableProps<WalletTopUpRow>["columns"] = [
    {
      title: "Customer",
      key: "customer",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{row.customerName?.trim() || "Unnamed"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{row.customerPhone}</Text>
        </Space>
      ),
    },
    {
      title: "Amount",
      key: "amount",
      align: "right",
      width: 120,
      render: (_, row) => (
        <Text strong style={{ color: row.status === "PAID" ? "#389e0d" : undefined }}>
          ₹{row.amount.toFixed(2)}
        </Text>
      ),
    },
    {
      title: "Status",
      key: "status",
      width: 190,
      render: (_, row) => {
        const meta = WALLET_TOPUP_STATUS_META[row.status];
        return (
          <Space size={6}>
            <Tag color={meta.colour}>{meta.label}</Tag>
            {/* Paid at the gateway but no ledger row: the one state that needs
                somebody to look at it rather than just be reported. */}
            {row.status === "PAID" && !row.credited && (
              <Tooltip title="Paid, but the wallet was not credited. Check the payment order.">
                <WarningOutlined style={{ color: "var(--jf-danger)" }} />
              </Tooltip>
            )}
          </Space>
        );
      },
    },
    {
      title: "Paid with",
      key: "paymentMethod",
      width: 120,
      render: (_, row) => <Text>{row.paymentMethod ?? "—"}</Text>,
    },
    {
      title: "Started",
      key: "createdAt",
      width: 180,
      render: (_, row) => (
        <Text type="secondary">{dayjs(row.createdAt).format("D MMM YYYY, h:mm A")}</Text>
      ),
    },
    {
      title: "Paid",
      key: "paidAt",
      width: 180,
      render: (_, row) =>
        row.paidAt ? (
          <Text>{dayjs(row.paidAt).format("D MMM YYYY, h:mm A")}</Text>
        ) : (
          <Text type="secondary">{row.failureReason ?? "—"}</Text>
        ),
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Row gutter={[12, 12]}>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic
              title="Recharged"
              prefix="₹"
              precision={2}
              value={data?.paidAmount ?? 0}
              valueStyle={{ color: "var(--jf-success)" }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic title="Successful recharges" value={data?.paidCount ?? 0} />
          </Card>
        </Col>
      </Row>

      <Space wrap>
        <TypewriterSearchInput
          allowClear
          prefix={<SearchOutlined />}
          style={{ width: 280 }}
          phrases={["Search by name or number"]}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <Segmented
          value={status}
          onChange={(value) => {
            setStatus(value as StatusFilter);
            setPage(1);
          }}
          options={[
            { label: "All", value: "ALL" },
            { label: "Paid", value: "PAID" },
            { label: "Pending", value: "PENDING" },
            { label: "Failed", value: "FAILED" },
          ]}
        />
        <RangePicker
          value={range}
          onChange={(dates) => {
            setRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null);
            setPage(1);
          }}
          format="DD MMM YYYY"
          placeholder={["From date", "To date"]}
          allowClear
        />
      </Space>

      <DataTable<WalletTopUpRow>
        rowKey="id"
        columns={columns}
        dataSource={data?.data ?? []}
        loading={isLoading}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: data?.total ?? 0,
          showSizeChanger: false,
          showTotal: (total) => `${total} recharge${total === 1 ? "" : "s"}`,
          onChange: setPage,
        }}
      />
    </Space>
  );
}
