"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Empty, Popconfirm, Select, Space, Spin, Tag, Tooltip, Typography } from "antd";
import { DataTable } from "@/components/shared/data-table";
import type { TableProps } from "antd";
import dayjs from "dayjs";
import {
  shopService,
  type ShopOrder,
  type ShopOrderStatus,
  type ShopPaymentMethod,
} from "../services/shop-service";

const { Text } = Typography;

const STATUS_COLOUR: Record<ShopOrderStatus, string> = {
  PLACED: "gold",
  CONFIRMED: "blue",
  DISPATCHED: "geekblue",
  DELIVERED: "green",
  CANCELLED: "red",
};

/** What may follow what — the same walk the server enforces. */
const NEXT_STEP: Partial<Record<ShopOrderStatus, { to: ShopOrderStatus; label: string }>> = {
  PLACED: { to: "CONFIRMED", label: "Confirm" },
  CONFIRMED: { to: "DISPATCHED", label: "Dispatch" },
  DISPATCHED: { to: "DELIVERED", label: "Mark delivered" },
};

/**
 * Hero orders from the Jiffit Shop.
 *
 * Nothing is charged when a hero submits a basket — they have no card in the
 * app and no wallet to spend from. Marking an order delivered is what settles
 * it: unless it is set to cash, the cost becomes a one-off deduction on that
 * hero's payslip. That is the one irreversible step on this screen, so it asks
 * first and says what it is about to do.
 */
export function OrdersTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<ShopOrderStatus | undefined>();

  const { data: orders = [], isLoading } = useQuery({
    queryKey: ["shop-orders", status],
    queryFn: () => shopService.listOrders({ status }),
  });

  const mutation = useMutation({
    mutationFn: (input: { id: number; status: ShopOrderStatus; paymentMethod?: ShopPaymentMethod }) =>
      shopService.updateOrderStatus(input.id, { status: input.status, paymentMethod: input.paymentMethod }),
    onSuccess: () => {
      void message.success("Order updated");
      void queryClient.invalidateQueries({ queryKey: ["shop-orders"] });
      // The delivery step writes a payroll deduction, so the payroll screens
      // are stale the moment this succeeds.
      void queryClient.invalidateQueries({ queryKey: ["payroll-components"] });
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      void message.error(msg ?? "Could not update this order");
    },
  });

  const columns: TableProps<ShopOrder>["columns"] = [
    {
      title: "Order",
      dataIndex: "orderNo",
      render: (orderNo: string, row) => (
        <Space direction="vertical" size={0}>
          <Text strong>{orderNo}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {dayjs(row.placedAt).format("DD MMM YYYY, hh:mm A")}
          </Text>
        </Space>
      ),
    },
    {
      title: "Hero",
      key: "hero",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          <Text>{row.hero?.name ?? "—"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.hero?.phone}
            {row.hero?.hub ? ` · ${row.hero.hub.name}` : ""}
          </Text>
        </Space>
      ),
    },
    {
      title: "Items",
      key: "items",
      render: (_, row) => (
        <Space direction="vertical" size={0}>
          {row.items.map((item) => (
            <Text key={item.id} style={{ fontSize: 13 }}>
              {item.quantity} × {item.name}
              {item.size ? ` (${item.size})` : ""}
            </Text>
          ))}
          {row.heroNote && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              “{row.heroNote}”
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: "Amount",
      dataIndex: "itemsTotal",
      align: "right",
      render: (value: string | number, row) => (
        <Space direction="vertical" size={0} style={{ alignItems: "flex-end" }}>
          <Text strong>₹{Number(value).toFixed(0)}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {row.paymentMethod === "CASH" ? "Cash at hub" : "From pay"}
          </Text>
        </Space>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (value: ShopOrderStatus, row) => (
        <Space direction="vertical" size={2}>
          <Tag color={STATUS_COLOUR[value]}>{value}</Tag>
          {row.cancelReason && (
            <Text type="secondary" style={{ fontSize: 11 }}>{row.cancelReason}</Text>
          )}
        </Space>
      ),
    },
    {
      title: "",
      key: "actions",
      render: (_, row) => {
        const step = NEXT_STEP[row.status];
        if (!step) return null;
        const settles = step.to === "DELIVERED" && row.paymentMethod === "SALARY_DEDUCTION";
        const button = (
          <Button
            size="small"
            type="primary"
            loading={mutation.isPending}
            onClick={settles ? undefined : () => mutation.mutate({ id: row.id, status: step.to })}
          >
            {step.label}
          </Button>
        );

        return (
          <Space>
            {settles ? (
              <Popconfirm
                title="Mark delivered?"
                description={`₹${Number(row.itemsTotal).toFixed(0)} will be deducted from ${row.hero?.name ?? "this hero"}'s pay.`}
                okText="Yes, delivered"
                onConfirm={() => mutation.mutate({ id: row.id, status: step.to })}
              >
                {button}
              </Popconfirm>
            ) : (
              button
            )}

            {step.to === "DELIVERED" && (
              <Tooltip title="Settle in cash at the hub instead — nothing is posted to payroll">
                <Button
                  size="small"
                  loading={mutation.isPending}
                  onClick={() => mutation.mutate({ id: row.id, status: "DELIVERED", paymentMethod: "CASH" })}
                >
                  Delivered, paid cash
                </Button>
              </Tooltip>
            )}

            <Popconfirm
              title="Cancel this order?"
              description="The items go back into stock and nothing is deducted."
              okText="Cancel order"
              okButtonProps={{ danger: true }}
              onConfirm={() => mutation.mutate({ id: row.id, status: "CANCELLED" })}
            >
              <Button size="small" danger loading={mutation.isPending}>
                Cancel
              </Button>
            </Popconfirm>
          </Space>
        );
      },
    },
  ];

  return (
    <div>
      <Space style={{ marginBottom: 12 }}>
        <Select
          allowClear
          placeholder="All statuses"
          style={{ width: 180 }}
          value={status}
          onChange={(value) => setStatus(value)}
          options={(Object.keys(STATUS_COLOUR) as ShopOrderStatus[]).map((value) => ({
            value,
            label: value.charAt(0) + value.slice(1).toLowerCase(),
          }))}
        />
        {isLoading && <Spin size="small" />}
      </Space>

      {!isLoading && orders.length === 0 ? (
        <Empty description="No orders yet" />
      ) : (
        <DataTable
          rowKey="id"
          size="small"
          loading={isLoading}
          columns={columns}
          dataSource={orders}
          pagination={{ pageSize: 20, showTotal: (t) => `${t} orders` }}
        />
      )}
    </div>
  );
}
