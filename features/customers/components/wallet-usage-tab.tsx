"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Col, DatePicker, Row, Space, Statistic, Tag, Typography, type TableProps } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import { getWalletUsage, type WalletUsageRow } from "../services/wallet-service";

const { Text } = Typography;
const { RangePicker } = DatePicker;

const PAGE_SIZE = 25;

/**
 * Where wallet money went.
 *
 * The service names are read off the booking rather than copied into the
 * ledger, so a booking whose lines were later corrected reads correctly here
 * too. A returned redemption — a booking that did not happen — shows as its own
 * positive row rather than quietly cancelling out the debit, because an
 * operator asking "what did this customer spend" is usually asking about both.
 */
export function WalletUsageTab() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);

  const from = range?.[0]?.format("YYYY-MM-DD");
  const to = range?.[1]?.format("YYYY-MM-DD");

  const { data, isLoading } = useQuery({
    queryKey: ["wallet-usage", page, search, from, to],
    queryFn: () =>
      getWalletUsage({
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
        from,
        to,
      }),
  });

  const columns: TableProps<WalletUsageRow>["columns"] = [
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
      title: "Wallet",
      key: "amount",
      align: "right",
      width: 130,
      render: (_, row) => (
        <Text strong style={{ color: row.amount < 0 ? "#cf1322" : "#389e0d" }}>
          {row.amount < 0 ? "−" : "+"}₹{Math.abs(row.amount).toFixed(2)}
        </Text>
      ),
    },
    {
      title: "Booking",
      key: "booking",
      width: 200,
      render: (_, row) =>
        row.bookingNo ? (
          <Space direction="vertical" size={2}>
            <Text strong>{row.bookingNo}</Text>
            {row.bookingStatus && <Tag>{row.bookingStatus.replaceAll("_", " ")}</Tag>}
          </Space>
        ) : (
          // The ledger row names no booking — an older row, or one whose
          // booking was removed. The description is all there is.
          <Text type="secondary">{row.description ?? "—"}</Text>
        ),
    },
    {
      title: "Service",
      key: "services",
      render: (_, row) =>
        row.services.length > 0 ? (
          <Space size={[4, 4]} wrap>
            {row.services.map((service, index) => (
              <Tag key={`${row.id}-${index}`} color="blue">{service}</Tag>
            ))}
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "Booking total",
      key: "bookingTotal",
      align: "right",
      width: 130,
      render: (_, row) =>
        row.bookingTotal != null ? (
          <Text>₹{row.bookingTotal.toFixed(2)}</Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "When",
      key: "createdAt",
      width: 180,
      render: (_, row) => (
        <Text type="secondary">{dayjs(row.createdAt).format("D MMM YYYY, h:mm A")}</Text>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Row gutter={[12, 12]}>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic
              title={range ? "Spent in this range" : "Spent from wallets"}
              prefix="₹"
              precision={2}
              value={data?.netSpent ?? 0}
              valueStyle={{ color: "var(--jf-danger)" }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic title="Wallet payments" value={data?.total ?? 0} />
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

      <DataTable<WalletUsageRow>
        rowKey="id"
        columns={columns}
        dataSource={data?.data ?? []}
        loading={isLoading}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: data?.total ?? 0,
          showSizeChanger: false,
          showTotal: (total) => `${total} wallet payment${total === 1 ? "" : "s"}`,
          onChange: setPage,
        }}
      />
    </Space>
  );
}
