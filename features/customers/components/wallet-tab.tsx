"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Button, Card, Col, Drawer, Form, Input, InputNumber, List, Row, Segmented, Tabs,
  Space, Statistic, Tag, Typography, type TableProps,
} from "antd";
import { SearchOutlined, WalletOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  adjustCustomerWallet, getCustomerWallet, getWalletHolders, WALLET_TX_LABELS,
  type WalletHolder,
} from "../services/wallet-service";
import { WalletRechargesTab } from "./wallet-recharges-tab";
import { WalletUsageTab } from "./wallet-usage-tab";
import { useAllowedTabs } from "@/features/access/hooks/use-access";

const { Text } = Typography;

const PAGE_SIZE = 25;

const TX_LABELS = WALLET_TX_LABELS;

/**
 * Wallet money, from three sides.
 *
 * Balances answer "what do we owe"; recharges answer "who put money in"; usage
 * answers "what came back out, and on what". They were one screen for as long
 * as the wallet only filled from things Jiffit did — now that a customer can
 * add their own money, the last two are questions somebody actually asks.
 */
export function WalletTab() {
  const tabs = useAllowedTabs("/customers#wallet", [
    { key: "balances", label: "Balances", children: <WalletBalancesTab /> },
    { key: "recharges", label: "Recharges", children: <WalletRechargesTab /> },
    { key: "usage", label: "Usage", children: <WalletUsageTab /> },
  ]);
  return <Tabs items={tabs} />;
}

/**
 * What each customer is holding, and what the company therefore owes.
 *
 * Balances are summed in the database rather than by adding rows up here: the
 * ledger only grows, so a client-side sum would get slower every month and
 * would be wrong the moment a page boundary split a customer's rows.
 */
function WalletBalancesTab() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [scope, setScope] = useState<"WITH_BALANCE" | "ALL">("WITH_BALANCE");
  const [openFor, setOpenFor] = useState<WalletHolder | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["wallet-holders", page, search, scope],
    queryFn: () =>
      getWalletHolders({
        page,
        limit: PAGE_SIZE,
        search: search || undefined,
        withBalanceOnly: scope === "WITH_BALANCE",
      }),
  });

  const columns: TableProps<WalletHolder>["columns"] = [
    {
      title: "Customer",
      key: "customer",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{row.name?.trim() || "Unnamed"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{row.phone}</Text>
        </Space>
      ),
    },
    {
      title: "Balance",
      key: "balance",
      align: "right",
      render: (_, row) => (
        <Text strong style={{ color: row.balance > 0 ? "#389e0d" : undefined }}>
          ₹{row.balance.toFixed(2)}
        </Text>
      ),
    },
    {
      title: "Last activity",
      key: "lastActivityAt",
      render: (_, row) =>
        row.lastActivityAt ? (
          <Text type="secondary">{dayjs(row.lastActivityAt).format("D MMM YYYY")}</Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: "",
      key: "actions",
      align: "right",
      render: (_, row) => (
        <Button size="small" onClick={() => setOpenFor(row)}>
          Statement
        </Button>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Row gutter={[12, 12]}>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic
              title="Held by customers"
              prefix="₹"
              precision={2}
              value={data?.totalOutstanding ?? 0}
              valueStyle={{ color: "var(--jf-success)" }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card size="small">
            <Statistic
              title="Customers with a balance"
              value={data?.holdersWithBalance ?? 0}
              prefix={<WalletOutlined />}
            />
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
          value={scope}
          onChange={(value) => {
            setScope(value as typeof scope);
            setPage(1);
          }}
          options={[
            { label: "With a balance", value: "WITH_BALANCE" },
            { label: "Everyone", value: "ALL" },
          ]}
        />
      </Space>

      <DataTable<WalletHolder>
        rowKey="customerId"
        columns={columns}
        dataSource={data?.data ?? []}
        loading={isLoading}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          // The list is paged in the database and the count of everyone is not
          // worth a second full scan, so paging is driven by whether this page
          // came back full rather than by a total.
          total: (page - 1) * PAGE_SIZE + (data?.data.length ?? 0) +
            ((data?.data.length ?? 0) === PAGE_SIZE ? 1 : 0),
          showSizeChanger: false,
          onChange: setPage,
        }}
      />

      <WalletStatementDrawer holder={openFor} onClose={() => setOpenFor(null)} />
    </Space>
  );
}

function WalletStatementDrawer({
  holder,
  onClose,
}: {
  holder: WalletHolder | null;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<{ amount: number; reason: string }>();

  const { data, isLoading } = useQuery({
    queryKey: ["wallet-ledger", holder?.customerId],
    queryFn: () => getCustomerWallet(holder!.customerId),
    enabled: holder != null,
  });

  const adjust = useMutation({
    mutationFn: (values: { amount: number; reason: string }) =>
      adjustCustomerWallet(holder!.customerId, values),
    onSuccess: () => {
      void message.success("Wallet updated");
      form.resetFields();
      void queryClient.invalidateQueries({ queryKey: ["wallet-ledger", holder?.customerId] });
      void queryClient.invalidateQueries({ queryKey: ["wallet-holders"] });
    },
    onError: (error) => {
      void message.error(getApiErrorMessage(error, "Could not adjust the wallet"));
    },
  });

  return (
    <Drawer
      open={holder != null}
      onClose={onClose}
      width={520}
      title={holder ? `${holder.name?.trim() || "Unnamed"} · ${holder.phone}` : "Wallet"}
    >
      <Statistic
        title="Balance"
        prefix="₹"
        precision={2}
        value={data?.balance ?? holder?.balance ?? 0}
        style={{ marginBottom: 20 }}
      />

      <Card size="small" title="Add or take back" style={{ marginBottom: 20 }}>
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => adjust.mutate(values)}
        >
          <Form.Item
            name="amount"
            label="Amount"
            extra="A positive number adds; a negative one takes back."
            rules={[{ required: true, message: "Enter an amount" }]}
          >
            <InputNumber precision={2} addonBefore="₹" style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            name="reason"
            label="Reason"
            extra="The customer sees this on their statement, so write it for them."
            rules={[{ required: true, min: 3, message: "Say why" }]}
          >
            <Input placeholder="Goodwill for a late arrival" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={adjust.isPending}>
            Apply
          </Button>
        </Form>
      </Card>

      <List
        header={<Text strong>Statement</Text>}
        loading={isLoading}
        dataSource={data?.transactions ?? []}
        locale={{ emptyText: "Nothing yet" }}
        renderItem={(tx) => {
          const meta = TX_LABELS[tx.type] ?? { label: tx.type };
          return (
            <List.Item
              extra={
                <Text strong style={{ color: tx.amount < 0 ? "#cf1322" : "#389e0d" }}>
                  {tx.amount < 0 ? "−" : "+"}₹{Math.abs(tx.amount).toFixed(2)}
                </Text>
              }
            >
              <List.Item.Meta
                title={<Tag color={meta.colour}>{meta.label}</Tag>}
                description={
                  <Space direction="vertical" size={0}>
                    <Text>{tx.description ?? "—"}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {dayjs(tx.createdAt).format("D MMM YYYY, h:mm A")}
                    </Text>
                  </Space>
                }
              />
            </List.Item>
          );
        }}
      />
    </Drawer>
  );
}
