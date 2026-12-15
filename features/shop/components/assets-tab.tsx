"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Button, Drawer, Empty, Form, Input, InputNumber, Modal, Radio, Select,
  Space, Table, Tag, Timeline, Typography,
} from "antd";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { listHeroes, listHeroCities, listHeroHubs, listHeroStates } from "@/features/heroes/services/heroes-service";
import {
  assetService, shopService,
  type AssetReturnEvent, type ShopAsset, type ShopAssetCondition,
  type ShopAssetEvent, type ShopAssetStatus,
} from "../services/shop-service";

const { Text } = Typography;

const STATUS: Record<ShopAssetStatus, { label: string; color: string }> = {
  AVAILABLE: { label: "Available", color: "green" },
  ISSUED: { label: "With a hero", color: "blue" },
  UNDER_MAINTENANCE: { label: "Being repaired", color: "gold" },
  DAMAGED: { label: "Damaged", color: "volcano" },
  LOST: { label: "Lost", color: "red" },
  RETIRED: { label: "Written off", color: "default" },
};

const EVENT_LABEL: Record<ShopAssetEvent["type"], string> = {
  ADDED: "Added to the shelf",
  ISSUED: "Issued to a hero",
  RETURNED: "Returned",
  MARKED_DAMAGED: "Came back damaged",
  MARKED_LOST: "Not returned",
  REPAIRED: "Repaired",
  RETIRED: "Written off",
  TRANSFERRED: "Moved to another hub",
};

/** The views the office asked for, as one filter rather than six screens. */
const VIEWS: { key: string; label: string; status?: ShopAssetStatus }[] = [
  { key: "all", label: "All" },
  { key: "available", label: "Available", status: "AVAILABLE" },
  { key: "issued", label: "Issued", status: "ISSUED" },
  { key: "maintenance", label: "Being repaired", status: "UNDER_MAINTENANCE" },
  { key: "damaged", label: "Damaged", status: "DAMAGED" },
  { key: "lost", label: "Lost", status: "LOST" },
  { key: "retired", label: "Written off", status: "RETIRED" },
  // Not a status: a tool handed back in good condition is AVAILABLE again, so
  // "what came back" has to be read from the events rather than the shelf.
  { key: "returns", label: "Returns" },
];

/**
 * Tools the company lends out: where each one is, and who has it.
 *
 * A shirt is sold and gone. A drill is lent, and stays the company's until it
 * is handed back or paid for. This screen exists to answer two questions the
 * shop could never answer before — "which hero has JM-DRI-004" and "where is
 * it now" — and to be the only place a hero is ever charged for one.
 */
export function AssetsTab() {
  const { message } = App.useApp();
  const qc = useQueryClient();

  const [view, setView] = useState("all");
  const [stateId, setStateId] = useState<number | undefined>();
  const [cityId, setCityId] = useState<number | undefined>();
  const [hubId, setHubId] = useState<number | undefined>();
  const [search, setSearch] = useState("");

  const [addOpen, setAddOpen] = useState(false);
  const [issuing, setIssuing] = useState<ShopAsset | null>(null);
  const [returning, setReturning] = useState<ShopAsset | null>(null);
  const [historyFor, setHistoryFor] = useState<ShopAsset | null>(null);

  const status = VIEWS.find((entry) => entry.key === view)?.status;
  const showingReturns = view === "returns";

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

  const { data: assets = [], isLoading } = useQuery({
    queryKey: ["shop-assets", status, stateId, cityId, hubId, search],
    queryFn: () =>
      assetService.list({
        ...(status ? { status } : {}),
        ...(stateId ? { stateId } : {}),
        ...(cityId ? { cityId } : {}),
        ...(hubId ? { hubId } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }),
    enabled: !showingReturns,
  });

  const { data: returns = [], isLoading: loadingReturns } = useQuery({
    queryKey: ["shop-asset-returns", stateId, cityId, hubId],
    queryFn: () =>
      assetService.returns({
        ...(stateId ? { stateId } : {}),
        ...(cityId ? { cityId } : {}),
        ...(hubId ? { hubId } : {}),
      }),
    enabled: showingReturns,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["shop-assets"] });
    void qc.invalidateQueries({ queryKey: ["shop-stock-by-location"] });
  };

  const act = useMutation({
    mutationFn: (input: { kind: "repair" | "retire"; asset: ShopAsset }) =>
      input.kind === "repair"
        ? assetService.repair(input.asset.id)
        : assetService.retire(input.asset.id),
    onSuccess: (_result, input) => {
      void message.success(
        input.kind === "repair" ? "Back on the shelf" : "Written off",
      );
      refresh();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not do that"), 6),
  });

  const counts = useMemo(() => {
    const out = assets.filter((asset) => asset.status === "ISSUED").length;
    return { total: assets.length, out };
  }, [assets]);

  return (
    <>
      <Space wrap style={{ marginBottom: 12 }}>
        <Radio.Group
          value={view}
          onChange={(e) => setView(e.target.value as string)}
          optionType="button"
          buttonStyle="solid"
          options={VIEWS.map((entry) => ({ value: entry.key, label: entry.label }))}
        />
      </Space>

      <Space wrap style={{ marginBottom: 16, display: "flex" }}>
        <Select
          allowClear
          placeholder="All states"
          style={{ width: 170 }}
          value={stateId}
          onChange={(value) => { setStateId(value); setCityId(undefined); setHubId(undefined); }}
          options={states.map((s) => ({ value: s.id, label: s.name }))}
        />
        <Select
          allowClear
          placeholder={stateId ? "All cities" : "Pick a state first"}
          style={{ width: 170 }}
          value={cityId}
          disabled={!stateId}
          onChange={(value) => { setCityId(value); setHubId(undefined); }}
          options={cities.map((c) => ({ value: c.id, label: c.name }))}
        />
        <Select
          allowClear
          placeholder={cityId ? "All hubs" : "Pick a city first"}
          style={{ width: 190 }}
          value={hubId}
          disabled={!cityId}
          onChange={setHubId}
          options={hubs.map((h) => ({ value: h.id, label: h.name }))}
        />
        {showingReturns ? null : (
          <Input.Search
            allowClear
            placeholder="Asset code, serial or product"
            style={{ width: 250 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        )}
        <Button type="primary" onClick={() => setAddOpen(true)}>Add assets</Button>
      </Space>

      {showingReturns ? (
        <ReturnsTable rows={returns} loading={loadingReturns} />
      ) : (
      <Table<ShopAsset>
        rowKey="id"
        size="small"
        loading={isLoading}
        dataSource={assets}
        pagination={{ pageSize: 25, showSizeChanger: false }}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Nothing here. Add assets against a returnable product to start tracking them."
            />
          ),
        }}
        footer={() => (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {counts.total} shown{counts.out > 0 ? `, ${counts.out} out with heroes` : ""}
          </Text>
        )}
        columns={[
          {
            title: "Asset",
            dataIndex: "assetCode",
            width: 190,
            render: (code: string, row: ShopAsset) => (
              <div>
                <a onClick={() => setHistoryFor(row)}>{code}</a>
                <div>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {row.product.name}
                    {row.serialNumber ? ` · ${row.serialNumber}` : ""}
                  </Text>
                </div>
              </div>
            ),
          },
          {
            title: "Hub",
            width: 180,
            render: (_: unknown, row: ShopAsset) => (
              <div>
                <div>{row.hub.name}</div>
                <Text type="secondary" style={{ fontSize: 11 }}>{row.hub.city.name}</Text>
              </div>
            ),
          },
          {
            title: "Status",
            dataIndex: "status",
            width: 140,
            render: (value: ShopAssetStatus) => (
              <Tag color={STATUS[value].color}>{STATUS[value].label}</Tag>
            ),
          },
          {
            title: "With",
            width: 180,
            render: (_: unknown, row: ShopAsset) =>
              row.hero ? (
                <div>
                  <div>{row.hero.name ?? "Unnamed"}</div>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    {row.hero.phone}
                    {row.issuedAt ? ` · since ${dayjs(row.issuedAt).format("DD MMM")}` : ""}
                  </Text>
                </div>
              ) : (
                <Text type="secondary">—</Text>
              ),
          },
          {
            title: "",
            width: 200,
            align: "right" as const,
            render: (_: unknown, row: ShopAsset) => (
              <Space size={4}>
                {row.status === "AVAILABLE" ? (
                  <Button size="small" type="primary" onClick={() => setIssuing(row)}>Issue</Button>
                ) : null}
                {row.status === "ISSUED" ? (
                  <Button size="small" type="primary" onClick={() => setReturning(row)}>Take back</Button>
                ) : null}
                {row.status === "UNDER_MAINTENANCE" || row.status === "DAMAGED" ? (
                  <Button
                    size="small"
                    loading={act.isPending}
                    onClick={() => act.mutate({ kind: "repair", asset: row })}
                  >
                    Repaired
                  </Button>
                ) : null}
                {row.status !== "ISSUED" && row.status !== "RETIRED" ? (
                  <Button
                    size="small"
                    danger
                    onClick={() =>
                      Modal.confirm({
                        title: `Write off ${row.assetCode}?`,
                        content:
                          "It stops counting as something the company can hand to anybody. The history stays.",
                        okText: "Write off",
                        okButtonProps: { danger: true },
                        onOk: () => act.mutateAsync({ kind: "retire", asset: row }),
                      })
                    }
                  >
                    Write off
                  </Button>
                ) : null}
              </Space>
            ),
          },
        ]}
      />
      )}

      <AddAssetsModal open={addOpen} onClose={() => setAddOpen(false)} onDone={refresh} />
      <IssueModal asset={issuing} onClose={() => setIssuing(null)} onDone={refresh} />
      <ReturnModal asset={returning} onClose={() => setReturning(null)} onDone={refresh} />
      <HistoryDrawer asset={historyFor} onClose={() => setHistoryFor(null)} />
    </>
  );
}

/** Puts new units on a hub's shelf — a delivery of five drills, say. */
function AddAssetsModal({
  open, onClose, onDone,
}: { open: boolean; onClose: () => void; onDone: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [stateId, setStateId] = useState<number | undefined>();
  const [cityId, setCityId] = useState<number | undefined>();

  const { data: products = [] } = useQuery({
    queryKey: ["shop-products"],
    queryFn: shopService.listProducts,
    enabled: open,
  });
  const { data: states = [] } = useQuery({ queryKey: ["geo-states"], queryFn: listHeroStates, enabled: open });
  const { data: cities = [] } = useQuery({
    queryKey: ["geo-cities", stateId],
    queryFn: () => listHeroCities(stateId!),
    enabled: open && Boolean(stateId),
  });
  const { data: hubs = [] } = useQuery({
    queryKey: ["geo-hubs", cityId],
    queryFn: () => listHeroHubs(cityId!),
    enabled: open && Boolean(cityId),
  });

  // Only lent products can have assets. Offering the shirts here would invite
  // somebody to start tracking towels one by one.
  const lendable = products.filter((product) => product.productType === "RETURNABLE_ASSET");

  const add = useMutation({
    mutationFn: (values: {
      productId: number; hubId: number; count: number;
      purchaseValue?: number; notes?: string;
    }) => assetService.add(values),
    onSuccess: (created) => {
      void message.success(
        `${created.length} added — ${created.map((asset) => asset.assetCode).join(", ")}`,
        6,
      );
      form.resetFields();
      onDone();
      onClose();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not add those"), 6),
  });

  return (
    <Modal
      title="Add assets"
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Add"
      confirmLoading={add.isPending}
      destroyOnHidden
    >
      {lendable.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="No returnable products yet. Set a product's type to Returnable asset on the Products tab first."
        />
      ) : (
        <Form form={form} layout="vertical" onFinish={(values) => add.mutate(values)}>
          <Form.Item name="productId" label="Product" rules={[{ required: true }]}>
            <Select
              placeholder="Which tool"
              options={lendable.map((product) => ({ value: product.id, label: product.name }))}
            />
          </Form.Item>
          <Space>
            <Select
              placeholder="State"
              style={{ width: 150 }}
              value={stateId}
              onChange={(value) => { setStateId(value); setCityId(undefined); form.setFieldValue("hubId", undefined); }}
              options={states.map((s) => ({ value: s.id, label: s.name }))}
            />
            <Select
              placeholder="City"
              style={{ width: 150 }}
              value={cityId}
              disabled={!stateId}
              onChange={(value) => { setCityId(value); form.setFieldValue("hubId", undefined); }}
              options={cities.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Space>
          <Form.Item name="hubId" label="Hub" rules={[{ required: true }]} style={{ marginTop: 16 }}>
            <Select
              placeholder={cityId ? "Which hub" : "Pick a state and city above"}
              disabled={!cityId}
              options={hubs.map((h) => ({ value: h.id, label: h.name }))}
            />
          </Form.Item>
          <Form.Item
            name="count"
            label="How many"
            initialValue={1}
            rules={[{ required: true }]}
            extra="Each gets its own code and its own history."
          >
            <InputNumber min={1} max={200} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item
            name="purchaseValue"
            label="What each cost (optional)"
            extra="For the books and for judging a loss. Never deducted from anybody on its own."
          >
            <InputNumber min={0} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item name="notes" label="Note (optional)">
            <Input placeholder="Supplier, invoice number" maxLength={200} />
          </Form.Item>
        </Form>
      )}
    </Modal>
  );
}

/** The office handing a tool straight to a hero, with no order behind it. */
function IssueModal({
  asset, onClose, onDone,
}: { asset: ShopAsset | null; onClose: () => void; onDone: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [heroSearch, setHeroSearch] = useState("");

  const { data: heroList } = useQuery({
    queryKey: ["assets-hero-picker", heroSearch],
    queryFn: () => listHeroes({ search: heroSearch, isActive: "true", limit: 20 }),
    enabled: Boolean(asset),
  });

  const issue = useMutation({
    mutationFn: (values: { heroId: number; remarks?: string }) =>
      assetService.issue(asset!.id, values),
    onSuccess: () => {
      void message.success(`${asset?.assetCode} issued`);
      form.resetFields();
      onDone();
      onClose();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not issue it"), 6),
  });

  return (
    <Modal
      title={asset ? `Issue ${asset.assetCode}` : "Issue"}
      open={Boolean(asset)}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Issue"
      confirmLoading={issue.isPending}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onFinish={(values) => issue.mutate(values)}>
        <Form.Item name="heroId" label="To which hero" rules={[{ required: true }]}>
          <Select
            showSearch
            placeholder="Search by name or phone"
            filterOption={false}
            onSearch={setHeroSearch}
            options={(heroList?.heroes ?? []).map((hero) => ({
              value: hero.id,
              label: `${hero.name ?? "Unnamed"} — ${hero.phone}`,
            }))}
          />
        </Form.Item>
        <Form.Item name="remarks" label="Note (optional)">
          <Input placeholder="Why, or what state it went out in" maxLength={200} />
        </Form.Item>
        <Text type="secondary" style={{ fontSize: 12 }}>
          Nothing is charged. This is the company&apos;s {asset?.product.name.toLowerCase()}, lent
          out — the hero owes nothing unless it comes back damaged or not at all.
        </Text>
      </Form>
    </Modal>
  );
}

/**
 * Taking a tool back.
 *
 * The deduction is whatever is typed here and nothing else. The asset's value
 * is shown for reference and is never filled in for you: a figure that appears
 * by itself is a figure nobody decided.
 */
function ReturnModal({
  asset, onClose, onDone,
}: { asset: ShopAsset | null; onClose: () => void; onDone: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [condition, setCondition] = useState<ShopAssetCondition>("GOOD");

  const settle = useMutation({
    mutationFn: (values: { repairable?: boolean; deductionAmount?: number; remarks?: string }) =>
      assetService.returnAsset(asset!.id, {
        condition,
        ...(condition === "DAMAGED" ? { repairable: values.repairable !== false } : {}),
        ...(condition === "GOOD" ? {} : { deductionAmount: values.deductionAmount ?? null }),
        ...(values.remarks ? { remarks: values.remarks } : {}),
      }),
    onSuccess: () => {
      void message.success(
        condition === "GOOD" ? "Back on the shelf, nothing charged" : "Recorded",
      );
      form.resetFields();
      setCondition("GOOD");
      onDone();
      onClose();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not record that"), 6),
  });

  return (
    <Modal
      title={asset ? `Take back ${asset.assetCode}` : "Take back"}
      open={Boolean(asset)}
      onCancel={onClose}
      onOk={() => form.submit()}
      okText="Save"
      confirmLoading={settle.isPending}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" onFinish={(values) => settle.mutate(values)}>
        <Form.Item label="What state did it come back in?">
          <Radio.Group
            value={condition}
            onChange={(e) => setCondition(e.target.value as ShopAssetCondition)}
            optionType="button"
            buttonStyle="solid"
            options={[
              { value: "GOOD", label: "Good" },
              { value: "DAMAGED", label: "Damaged" },
              { value: "LOST", label: "Not returned" },
            ]}
          />
        </Form.Item>

        {condition === "DAMAGED" ? (
          <Form.Item
            name="repairable"
            label="Can it be repaired?"
            initialValue={true}
            extra="Either way it does not go back on the shelf until somebody says it is fixed."
          >
            <Radio.Group
              optionType="button"
              options={[
                { value: true, label: "Yes — send for repair" },
                { value: false, label: "No — write-off candidate" },
              ]}
            />
          </Form.Item>
        ) : null}

        {condition === "GOOD" ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            It goes straight back on {asset?.hub.name}&apos;s shelf and the hero is charged
            nothing. That is the whole point of it having been lent rather than sold.
          </Text>
        ) : (
          <Form.Item
            name="deductionAmount"
            label="Deduction to approve (₹)"
            extra={
              asset?.purchaseValue
                ? `It cost ₹${asset.purchaseValue}. Leave this blank to charge nothing.`
                : "Leave blank to charge nothing."
            }
          >
            <InputNumber min={0} style={{ width: "100%" }} placeholder="0" />
          </Form.Item>
        )}

        <Form.Item name="remarks" label="Remarks" style={{ marginTop: 12 }}>
          <Input.TextArea rows={2} maxLength={400} placeholder="What happened" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

/** One asset's whole life, oldest first. */
function HistoryDrawer({ asset, onClose }: { asset: ShopAsset | null; onClose: () => void }) {
  const { data: events = [], isLoading } = useQuery({
    queryKey: ["shop-asset-history", asset?.id],
    queryFn: () => assetService.history(asset!.id),
    enabled: Boolean(asset),
  });

  return (
    <Drawer
      title={asset ? `${asset.assetCode} — ${asset.product.name}` : "Asset"}
      open={Boolean(asset)}
      onClose={onClose}
      width={560}
      loading={isLoading}
    >
      {asset ? (
        <>
          <Space direction="vertical" size={2} style={{ marginBottom: 20 }}>
            <Tag color={STATUS[asset.status].color}>{STATUS[asset.status].label}</Tag>
            <Text type="secondary" style={{ fontSize: 12 }}>
              Home: {asset.hub.name}, {asset.hub.city.name}
              {asset.serialNumber ? ` · Serial ${asset.serialNumber}` : ""}
              {asset.purchaseValue ? ` · Cost ₹${asset.purchaseValue}` : ""}
            </Text>
          </Space>

          {events.length === 0 ? (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing recorded yet" />
          ) : (
            <Timeline
              items={events.map((event) => ({
                color: STATUS[event.statusAfter].color === "default"
                  ? "gray"
                  : STATUS[event.statusAfter].color,
                children: (
                  <div>
                    <Text strong>{EVENT_LABEL[event.type]}</Text>
                    <div>
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {dayjs(event.createdAt).format("DD MMM YYYY, h:mm A")}
                        {event.hero ? ` · ${event.hero.name ?? event.hero.phone}` : ""}
                      </Text>
                    </div>
                    {Number(event.deductionAmount ?? 0) > 0 ? (
                      <div>
                        <Tag color="red">₹{event.deductionAmount} deducted</Tag>
                      </div>
                    ) : null}
                    {event.remarks ? (
                      <div style={{ fontSize: 12, marginTop: 2 }}>{event.remarks}</div>
                    ) : null}
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {event.createdBy?.name ?? "The hero's own order"}
                    </Text>
                  </div>
                ),
              }))}
            />
          )}
        </>
      ) : null}
    </Drawer>
  );
}


/**
 * What came back, in what state, and what it cost the hero.
 *
 * A tool handed back in good condition simply becomes AVAILABLE again, so it
 * leaves no trace on the shelf — which is why returns are read from the events
 * and not from a status. Damaged and not-returned are listed here too, because
 * the question "what happened at hand-back" is one question.
 */
function ReturnsTable({ rows, loading }: { rows: AssetReturnEvent[]; loading: boolean }) {
  return (
    <Table<AssetReturnEvent>
      rowKey="id"
      size="small"
      loading={loading}
      dataSource={rows}
      pagination={{ pageSize: 25, showSizeChanger: false }}
      locale={{
        emptyText: (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Nothing has been handed back yet" />
        ),
      }}
      columns={[
        {
          title: "When",
          dataIndex: "createdAt",
          width: 120,
          render: (at: string) => (
            <div>
              <div>{dayjs(at).format("DD MMM YYYY")}</div>
              <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(at).format("h:mm A")}</Text>
            </div>
          ),
        },
        {
          title: "Asset",
          width: 200,
          render: (_: unknown, row: AssetReturnEvent) => (
            <div>
              <Text strong>{row.asset.assetCode}</Text>
              <div>
                <Text type="secondary" style={{ fontSize: 11 }}>{row.asset.product.name}</Text>
              </div>
            </div>
          ),
        },
        {
          title: "Returned by",
          width: 180,
          render: (_: unknown, row: AssetReturnEvent) =>
            row.hero ? (
              <div>
                <div>{row.hero.name ?? "Unnamed"}</div>
                <Text type="secondary" style={{ fontSize: 11 }}>{row.hero.phone}</Text>
              </div>
            ) : (
              <Text type="secondary">—</Text>
            ),
        },
        {
          title: "Condition",
          dataIndex: "condition",
          width: 130,
          render: (condition: ShopAssetCondition | null) =>
            condition === "GOOD" ? (
              <Tag color="green">Good</Tag>
            ) : condition === "DAMAGED" ? (
              <Tag color="volcano">Damaged</Tag>
            ) : condition === "LOST" ? (
              <Tag color="red">Not returned</Tag>
            ) : (
              <Text type="secondary">—</Text>
            ),
        },
        {
          title: "Deducted",
          dataIndex: "deductionAmount",
          width: 120,
          align: "right" as const,
          // Blank, not ₹0, when nothing was charged: a zero invites the reading
          // that somebody considered a figure and settled on none.
          render: (amount: string | null) =>
            Number(amount ?? 0) > 0 ? (
              <Text strong style={{ color: "var(--jf-danger)" }}>₹{amount}</Text>
            ) : (
              <Text type="secondary">—</Text>
            ),
        },
        {
          title: "Where / remarks",
          render: (_: unknown, row: AssetReturnEvent) => (
            <div>
              {row.remarks ? <div style={{ fontSize: 12 }}>{row.remarks}</div> : null}
              <Text type="secondary" style={{ fontSize: 11 }}>
                {row.asset.hub.name}, {row.asset.hub.city.name}
                {row.createdBy ? ` · ${row.createdBy.name}` : ""}
              </Text>
            </div>
          ),
        },
      ]}
    />
  );
}
