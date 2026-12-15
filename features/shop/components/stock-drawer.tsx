"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Button, Drawer, Empty, Input, InputNumber, Segmented, Select, Space, Table, Tag, Typography,
} from "antd";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  adjustStock, getStockHistory, listStockByLocation,
  type HubStockRow, type ProductStockRow, type StockMovement,
} from "../services/shop-service";

const { Text, Title } = Typography;

const REASON: Record<StockMovement["reason"], { label: string; color: string }> = {
  PURCHASE: { label: "Bought by a hero", color: "blue" },
  ORDER_CANCELLED: { label: "Order cancelled", color: "orange" },
  RESTOCK: { label: "Stock added", color: "green" },
  CORRECTION: { label: "Corrected", color: "purple" },
};

type Mode = "adjust" | "set";

/**
 * What a product's stock is at each hub, and everything that made it that.
 *
 * Two ways to change it, because the office does two different things. A
 * delivery arrives and they add to what is there. A shelf is counted and they
 * state what is on it. Offering only the first turns every recount into
 * mental arithmetic, and a recount entered as a delivery is how a number stops
 * matching the shelf.
 *
 * Either way it is a movement, never a figure typed over the old one: the
 * number alone could never say when a delivery came in or how big it was,
 * which is the question the history answers.
 */
export function StockDrawer({
  productId,
  onClose,
}: {
  productId: number | null;
  onClose: () => void;
}) {
  const open = productId != null;

  const { data: stockRows = [], isLoading } = useQuery({
    queryKey: ["shop-stock-product", productId],
    queryFn: () => listStockByLocation({ productId: productId! }),
    enabled: open,
  });
  const product = stockRows[0];

  return (
    <Drawer
      title={product ? `Stock — ${product.name}` : "Stock"}
      open={open}
      onClose={onClose}
      width={720}
    >
      {/*
        Keyed on the product so opening a different one starts from a blank
        form. Resetting the fields in an effect instead would re-render the
        drawer once more each time, and React would rather the component simply
        be a new one.
      */}
      {productId != null ? (
        <StockDrawerBody key={productId} productId={productId} product={product} loading={isLoading} />
      ) : null}
    </Drawer>
  );
}

function StockDrawerBody({
  productId,
  product,
  loading,
}: {
  productId: number;
  product: ProductStockRow | undefined;
  loading: boolean;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [hubId, setHubId] = useState<number | undefined>();
  const [mode, setMode] = useState<Mode>("adjust");
  const [quantity, setQuantity] = useState<number | null>(null);
  const [note, setNote] = useState("");

  const { data: movements = [], isLoading: loadingHistory } = useQuery({
    queryKey: ["shop-stock", productId, hubId],
    queryFn: () => getStockHistory(productId, hubId),
  });

  const selectedHub = useMemo(
    () => product?.hubs.find((hub) => hub.hubId === hubId),
    [product, hubId],
  );

  const save = useMutation({
    mutationFn: () =>
      adjustStock(productId, { hubId: hubId!, quantity: quantity!, mode, note: note || undefined }),
    onSuccess: (result) => {
      void message.success(
        `${selectedHub?.hubName ?? "That hub"} now has ${result.quantity}`,
      );
      setQuantity(null);
      setNote("");
      void qc.invalidateQueries({ queryKey: ["shop-stock", productId] });
      void qc.invalidateQueries({ queryKey: ["shop-stock-product", productId] });
      void qc.invalidateQueries({ queryKey: ["shop-stock-by-location"] });
      void qc.invalidateQueries({ queryKey: ["shop-products"] });
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not update stock"), 6),
  });

  const canSave =
    hubId != null &&
    quantity != null &&
    (mode === "set" ? quantity >= 0 : quantity !== 0);

  return (
    <>
      <Space align="baseline" size={16} style={{ marginBottom: 16 }}>
            <Title level={2} style={{ margin: 0 }}>{product?.total ?? 0}</Title>
            <Text type="secondary">across every hub</Text>
          </Space>

          <Table<HubStockRow>
            rowKey="hubId"
            size="small"
            loading={loading}
            dataSource={product?.hubs ?? []}
            pagination={false}
            style={{ marginBottom: 20 }}
            scroll={{ y: 200 }}
            onRow={(row) => ({ onClick: () => setHubId(row.hubId) })}
            rowClassName={(row) => (row.hubId === hubId ? "ant-table-row-selected" : "")}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No hubs yet" /> }}
            columns={[
              { title: "Hub", dataIndex: "hubName" },
              { title: "City", dataIndex: "cityName", width: 140 },
              { title: "State", dataIndex: "stateName", width: 140 },
              {
                title: "Quantity",
                dataIndex: "quantity",
                align: "right" as const,
                width: 120,
                render: (value: number) => (
                  <Space size={6}>
                    <Text strong>{value}</Text>
                    {value === 0 ? (
                      <Tag color="red" style={{ marginInlineEnd: 0 }}>Out</Tag>
                    ) : value <= 5 ? (
                      <Tag color="orange" style={{ marginInlineEnd: 0 }}>Low</Tag>
                    ) : null}
                  </Space>
                ),
              },
            ]}
          />

          <Space direction="vertical" size={8} style={{ width: "100%", marginBottom: 20 }}>
            <Space wrap>
              <Select
                placeholder="Which hub"
                style={{ width: 240 }}
                value={hubId}
                onChange={setHubId}
                options={(product?.hubs ?? []).map((hub) => ({
                  value: hub.hubId,
                  label: `${hub.hubName} — ${hub.cityName}`,
                }))}
              />
              <Segmented<Mode>
                value={mode}
                onChange={(value) => { setMode(value); setQuantity(null); }}
                options={[
                  { value: "adjust", label: "Stock arrived" },
                  { value: "set", label: "Counted on the shelf" },
                ]}
              />
            </Space>
            <Space.Compact style={{ width: "100%" }}>
              <InputNumber
                value={quantity}
                onChange={setQuantity}
                placeholder={mode === "set" ? "How many are there" : "How many arrived"}
                style={{ width: 190 }}
                // Negative is allowed when adding on purpose: damaged goods and
                // miscounts are real, and writing them down beats quietly
                // editing the number. A count, by contrast, cannot be negative.
                {...(mode === "set" ? { min: 0 } : {})}
                step={1}
              />
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note — supplier, invoice, who counted (optional)"
                maxLength={200}
              />
              <Button
                type="primary"
                loading={save.isPending}
                disabled={!canSave}
                onClick={() => save.mutate()}
              >
                {mode === "set" ? "Save count" : quantity && quantity < 0 ? "Remove" : "Add"}
              </Button>
            </Space.Compact>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {mode === "set" ? (
                selectedHub ? (
                  <>
                    {selectedHub.hubName} currently shows {selectedHub.quantity}. Saving a count
                    records the difference, so the history still reads straight.
                  </>
                ) : (
                  "Pick a hub, then enter what is actually on its shelf."
                )
              ) : (
                "A positive number adds to the shelf, a negative one takes off it. Either way it is recorded below."
              )}
            </Text>
          </Space>

          <Space style={{ marginBottom: 8 }}>
            <Text strong>History</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {selectedHub ? `${selectedHub.hubName} only` : "every hub"}
            </Text>
          </Space>

          <Table<StockMovement>
            rowKey="id"
            size="small"
            loading={loadingHistory}
            dataSource={movements}
            pagination={false}
            scroll={{ y: 320 }}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing recorded yet" /> }}
            columns={[
              {
                title: "When",
                dataIndex: "createdAt",
                render: (at: string) => (
                  <div>
                    <div>{dayjs(at).format("DD MMM YYYY")}</div>
                    <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(at).format("h:mm A")}</Text>
                  </div>
                ),
                width: 120,
              },
              {
                title: "Hub",
                width: 140,
                // Null on the rows written before stock was kept per hub, and
                // on the migration's own reset line.
                render: (_: unknown, row: StockMovement) =>
                  row.hub?.name ?? <Text type="secondary">company-wide</Text>,
              },
              {
                title: "Change",
                dataIndex: "delta",
                align: "right" as const,
                width: 90,
                render: (delta: number) => (
                  <Text strong style={{ color: delta > 0 ? "var(--jf-success)" : "var(--jf-danger)" }}>
                    {delta > 0 ? `+${delta}` : delta}
                  </Text>
                ),
              },
              {
                title: "Left",
                dataIndex: "balanceAfter",
                align: "right" as const,
                width: 70,
              },
              {
                title: "Why",
                dataIndex: "reason",
                width: 150,
                render: (reason: StockMovement["reason"]) => (
                  <Tag color={REASON[reason]?.color}>{REASON[reason]?.label ?? reason}</Tag>
                ),
              },
              {
                title: "Note / by",
                render: (_: unknown, row: StockMovement) => (
                  <div>
                    {row.note ? <div style={{ fontSize: 12 }}>{row.note}</div> : null}
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {row.createdBy?.name ?? "A hero's own order"}
                    </Text>
                  </div>
                ),
              },
            ]}
      />
    </>
  );
}
