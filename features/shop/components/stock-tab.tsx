"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, Empty, Input, Select, Space, Table, Tag, Typography } from "antd";
import dayjs from "dayjs";
import { listHeroCities, listHeroHubs, listHeroStates } from "@/features/heroes/services/heroes-service";
import {
  listStockByLocation,
  type HubStockRow,
  type ProductStockRow,
} from "../services/shop-service";
import { StockDrawer } from "./stock-drawer";

const { Text } = Typography;

/** Below this, a hub is worth a delivery before it runs out. */
const LOW_STOCK_AT = 5;

function quantityTag(quantity: number) {
  if (quantity === 0) return <Tag color="red" style={{ marginInlineEnd: 0 }}>Out</Tag>;
  if (quantity <= LOW_STOCK_AT) return <Tag color="orange" style={{ marginInlineEnd: 0 }}>Low</Tag>;
  return null;
}

/**
 * What each hub holds, state by state.
 *
 * Stock is kept per hub because that is where it physically is — a towel sits
 * on a shelf in Patna or a shelf in Ranchi, never "in Bihar". The state and
 * city figures here are sums of the hubs below them, worked out as the screen
 * draws, so they cannot drift from the rows they sum.
 *
 * Hubs holding none of something are listed at zero rather than left out. The
 * question this screen is usually opened to answer is "who needs a delivery",
 * and a hub with none of it is the answer.
 */
export function StockTab() {
  const [stateId, setStateId] = useState<number | undefined>();
  const [cityId, setCityId] = useState<number | undefined>();
  const [hubId, setHubId] = useState<number | undefined>();
  const [search, setSearch] = useState("");
  const [openProductId, setOpenProductId] = useState<number | null>(null);

  const { data: states = [] } = useQuery({ queryKey: ["geo-states"], queryFn: listHeroStates });
  const { data: cities = [] } = useQuery({
    queryKey: ["geo-cities", stateId],
    queryFn: () => listHeroCities(stateId!),
    enabled: Boolean(stateId),
  });
  const { data: hubs = [] } = useQuery({
    queryKey: ["geo-hubs", cityId],
    queryFn: () => listHeroHubs(cityId!),
    enabled: Boolean(cityId),
  });

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["shop-stock-by-location", stateId, cityId, hubId],
    queryFn: () =>
      listStockByLocation({
        ...(stateId ? { stateId } : {}),
        ...(cityId ? { cityId } : {}),
        ...(hubId ? { hubId } : {}),
      }),
  });

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (row) =>
        row.name.toLowerCase().includes(needle) ||
        row.categoryName.toLowerCase().includes(needle),
    );
  }, [rows, search]);

  return (
    <>
      <Space wrap style={{ marginBottom: 16 }}>
        <Select
          allowClear
          placeholder="All states"
          style={{ width: 180 }}
          value={stateId}
          // Clearing a state clears what hung off it. Leaving a city from
          // another state selected would filter to hubs the state filter says
          // are not being looked at.
          onChange={(value) => { setStateId(value); setCityId(undefined); setHubId(undefined); }}
          options={states.map((s) => ({ value: s.id, label: s.name }))}
        />
        <Select
          allowClear
          placeholder={stateId ? "All cities" : "Pick a state first"}
          style={{ width: 180 }}
          value={cityId}
          disabled={!stateId}
          onChange={(value) => { setCityId(value); setHubId(undefined); }}
          options={cities.map((c) => ({ value: c.id, label: c.name }))}
        />
        <Select
          allowClear
          placeholder={cityId ? "All hubs" : "Pick a city first"}
          style={{ width: 200 }}
          value={hubId}
          disabled={!cityId}
          onChange={setHubId}
          options={hubs.map((h) => ({ value: h.id, label: h.name }))}
        />
        <Input.Search
          allowClear
          placeholder="Product or category"
          style={{ width: 240 }}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </Space>

      <Table<ProductStockRow>
        rowKey="productId"
        size="small"
        loading={isLoading}
        dataSource={filtered}
        pagination={false}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                rows.length === 0
                  ? "No hubs match this filter, or no products exist yet"
                  : "No product matches that search"
              }
            />
          ),
        }}
        expandable={{
          // The hubs are the point, so they are open from the start rather
          // than behind a row of chevrons nobody clicks.
          defaultExpandAllRows: false,
          expandedRowRender: (product) => (
            <Table<HubStockRow>
              rowKey="hubId"
              size="small"
              pagination={false}
              dataSource={product.hubs}
              columns={[
                { title: "State", dataIndex: "stateName", width: 160 },
                { title: "City", dataIndex: "cityName", width: 160 },
                { title: "Hub", dataIndex: "hubName" },
                {
                  // "On the shelf", not "owned": a drill out with a hero is
                  // still the company's, and is still not available to lend.
                  title: product.productType === "RETURNABLE_ASSET" ? "On the shelf" : "Quantity",
                  dataIndex: "quantity",
                  align: "right" as const,
                  width: 140,
                  render: (quantity: number) => (
                    <Space size={6}>
                      <Text strong>{quantity}</Text>
                      {quantityTag(quantity)}
                    </Space>
                  ),
                },
                ...(product.productType === "RETURNABLE_ASSET"
                  ? [
                      {
                        title: "Out with heroes",
                        dataIndex: "issued",
                        align: "right" as const,
                        width: 140,
                        render: (issued: number) =>
                          issued > 0 ? <Text>{issued}</Text> : <Text type="secondary">—</Text>,
                      },
                      {
                        title: "Damaged / lost",
                        dataIndex: "unavailable",
                        align: "right" as const,
                        width: 140,
                        render: (other: number) =>
                          other > 0 ? <Text type="danger">{other}</Text> : <Text type="secondary">—</Text>,
                      },
                    ]
                  : []),
                {
                  title: "Last counted",
                  dataIndex: "updatedAt",
                  width: 160,
                  render: (at: string | null) =>
                    at ? (
                      dayjs(at).format("DD MMM YYYY")
                    ) : (
                      <Text type="secondary">never</Text>
                    ),
                },
              ]}
            />
          ),
        }}
        columns={[
          {
            title: "Product",
            dataIndex: "name",
            render: (name: string, row: ProductStockRow) => (
              <div>
                <a onClick={() => setOpenProductId(row.productId)}>{name}</a>
                <div>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {row.productType === "RETURNABLE_ASSET" ? "Lent · " : ""}
                    {row.categoryName}
                    {row.sizes ? ` · ${row.sizes}` : ""}
                    {row.isActive ? "" : " · hidden from heroes"}
                  </Text>
                </div>
              </div>
            ),
          },
          {
            title: "Hubs with none",
            width: 150,
            align: "right" as const,
            render: (_: unknown, row: ProductStockRow) => {
              const empty = row.hubs.filter((hub) => hub.quantity === 0).length;
              if (empty === 0) return <Text type="secondary">—</Text>;
              return (
                <Text type={empty === row.hubs.length ? "danger" : undefined}>
                  {empty} of {row.hubs.length}
                </Text>
              );
            },
          },
          {
            title: "Total here",
            dataIndex: "total",
            width: 140,
            align: "right" as const,
            // "here", not "everywhere": it sums only the hubs the filters
            // above have asked for, so a city filter totals that city.
            render: (total: number) => (
              <Space size={6}>
                <Text strong>{total}</Text>
                {quantityTag(total)}
              </Space>
            ),
          },
        ]}
      />

      <Card size="small" style={{ marginTop: 12 }} variant="borderless">
        <Text type="secondary" style={{ fontSize: 12 }}>
          Quantities are held per hub. The totals above add up only the hubs matching the filters,
          so narrowing to a city gives that city&apos;s figure. Open a product to count stock in at
          a hub and to read its history. Lent items are counted one by one on the Assets tab —
          &ldquo;on the shelf&rdquo; there means free to issue, not owned.
        </Text>
      </Card>

      <StockDrawer
        productId={openProductId}
        onClose={() => setOpenProductId(null)}
      />
    </>
  );
}
