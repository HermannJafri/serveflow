"use client";

import { PRODUCT_NAME } from "@/constants/product";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Button, Card, Col, DatePicker, Descriptions, Drawer, Empty, Form, Input, InputNumber, Modal,
  Row, Segmented, Select, Space, Spin, Statistic, Switch, Tag, Timeline, Tooltip, Typography,
  type TableProps,
} from "antd";
import {
  CopyOutlined, EyeOutlined, LinkOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, StopOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { TypewriterSearchInput } from "@/components/search/typewriter-search-input";
import { useAccess } from "@/features/access/hooks/use-access";
import { listCustomers } from "@/features/customers/services/customers-service";
import {
  ADVANCE_STATUS_META, advanceErrorMessage, cancelAdvance, createAdvance, getAdvance, listAdvances,
  refreshAdvance, renewAdvanceLink,
  type Advance, type AdvanceStatus,
} from "../services/advances-service";

const { Text, Title } = Typography;
const { RangePicker } = DatePicker;

const PAGE_SIZE = 20;
const inr = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const when = (d: string | null | undefined) => (d ? dayjs(d).format("DD MMM YYYY, h:mm A") : "—");

type StatusFilter = AdvanceStatus | "ALL";

/**
 * Money a customer pays before the booking it is for exists.
 *
 * The office makes a Zoho link here and sends it to the customer itself. The
 * advance is kept forever with everything that happened to it — who asked for
 * it, when it was paid, which bookings used how much, what went to the wallet
 * and what is still unused — so a customer's "I already paid" can be checked
 * against the record rather than taken on trust.
 */
export function AdvancesView() {
  const { can } = useAccess();
  const canCollect = can("advances.collect");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [range, setRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

  const filter = {
    page,
    limit: PAGE_SIZE,
    search: search.trim() || undefined,
    status: status === "ALL" ? undefined : status,
    unusedOnly,
    dateFrom: range?.[0]?.format("YYYY-MM-DD"),
    dateTo: range?.[1]?.format("YYYY-MM-DD"),
  };
  const { data, isLoading } = useQuery({
    queryKey: ["advances", filter],
    queryFn: () => listAdvances(filter),
  });
  const totals = data?.totals;

  const columns: TableProps<Advance>["columns"] = [
    { title: "Advance", dataIndex: "id", width: 90, render: (id: number) => <Text strong>#{id}</Text> },
    {
      title: "Customer",
      key: "customer",
      render: (_, a) => (
        <Space orientation="vertical" size={0}>
          <Text strong>{a.customer.name?.trim() || "Unnamed"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{a.customer.phone}</Text>
        </Space>
      ),
    },
    { title: "Amount", dataIndex: "amount", align: "right", render: (v: number) => <Text strong>{inr(v)}</Text> },
    {
      title: "Status",
      dataIndex: "status",
      render: (s: AdvanceStatus, a) => (
        <Space orientation="vertical" size={0}>
          <Tag color={ADVANCE_STATUS_META[s].colour}>{ADVANCE_STATUS_META[s].label}</Tag>
          {s === "PAID" && <Text type="secondary" style={{ fontSize: 11 }}>{when(a.paidAt)}</Text>}
          {s === "FAILED" && a.failureReason && <Text type="danger" style={{ fontSize: 11 }}>{a.failureReason}</Text>}
        </Space>
      ),
    },
    {
      title: "Used on bookings",
      dataIndex: "usedOnBookings",
      align: "right",
      render: (v: number) => (v > 0 ? inr(v) : <Text type="secondary">—</Text>),
    },
    {
      title: "To wallet",
      dataIndex: "movedToWallet",
      align: "right",
      render: (v: number) => (v > 0 ? inr(v) : <Text type="secondary">—</Text>),
    },
    {
      title: "Unused",
      dataIndex: "remaining",
      align: "right",
      render: (v: number, a) =>
        a.status !== "PAID" ? <Text type="secondary">—</Text> : (
          <Text strong style={{ color: v > 0 ? "var(--jf-warning)" : undefined }}>{inr(v)}</Text>
        ),
    },
    {
      title: "Created",
      key: "created",
      render: (_, a) => (
        <Space orientation="vertical" size={0}>
          <Text style={{ fontSize: 12 }}>{when(a.createdAt)}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>by {a.createdBy?.name ?? "—"}</Text>
        </Space>
      ),
    },
    {
      title: "",
      key: "open",
      width: 60,
      render: (_, a) => (
        <Tooltip title="Details and history">
          <Button size="small" icon={<EyeOutlined />} onClick={() => setOpenId(a.id)} />
        </Tooltip>
      ),
    },
  ];

  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title={`Received (${totals?.paidCount ?? 0} paid)`} prefix="₹" precision={2} value={totals?.received ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Used on bookings" prefix="₹" precision={2} value={totals?.usedOnBookings ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Moved to wallets" prefix="₹" precision={2} value={totals?.movedToWallet ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Still unused"
              prefix="₹"
              precision={2}
              value={totals?.unused ?? 0}
              styles={{ content: { color: "var(--jf-warning)" } }}
            />
          </Card>
        </Col>
      </Row>

      <div className="toolbar-row">
        <div className="toolbar-filters">
          <TypewriterSearchInput
            allowClear
            prefix={<SearchOutlined />}
            style={{ width: 260 }}
            phrases={["Search advance #, phone or name"]}
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          />
          <Select<StatusFilter>
            style={{ width: 190 }}
            value={status}
            disabled={unusedOnly}
            onChange={(v) => { setStatus(v); setPage(1); }}
            options={[
              { value: "ALL", label: "All statuses" },
              ...(Object.keys(ADVANCE_STATUS_META) as AdvanceStatus[]).map((s) => ({
                value: s,
                label: ADVANCE_STATUS_META[s].label,
              })),
            ]}
          />
          <RangePicker
            value={range}
            onChange={(dates) => { setRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null); setPage(1); }}
            format="DD MMM YYYY"
            placeholder={["Created from", "Created to"]}
            allowClear
          />
          <Space size={6}>
            <Switch size="small" checked={unusedOnly} onChange={(v) => { setUnusedOnly(v); setPage(1); }} />
            <Text>Paid with money unused</Text>
          </Space>
        </div>
        {canCollect && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
            New advance
          </Button>
        )}
      </div>

      <DataTable<Advance>
        rowKey="id"
        columns={columns}
        dataSource={data?.advances ?? []}
        loading={isLoading}
        onRow={(a) => ({ onDoubleClick: () => setOpenId(a.id) })}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: data?.total ?? 0,
          showSizeChanger: false,
          showTotal: (total) => `${total} advance${total === 1 ? "" : "s"}`,
          onChange: setPage,
        }}
      />

      <CreateAdvanceModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => { setCreating(false); setOpenId(id); }}
      />
      <AdvanceDrawer advanceId={openId} canCollect={canCollect} onClose={() => setOpenId(null)} />
    </Space>
  );
}

// ── New advance ───────────────────────────────────────────────────────────────

interface CreateValues {
  customerId?: number;
  phone?: string;
  name?: string;
  amount: number;
  note?: string;
}

function CreateAdvanceModal({ open, onClose, onCreated }: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: number) => void;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<CreateValues>();
  const [who, setWho] = useState<"existing" | "new">("existing");
  const [customerSearch, setCustomerSearch] = useState("");
  const query = customerSearch.trim();

  const { data: found, isFetching } = useQuery({
    queryKey: ["customer-search", query],
    queryFn: () => listCustomers({ search: query, limit: 20, isActive: true }),
    enabled: open && who === "existing" && query.length >= 2,
  });

  const mut = useMutation({
    mutationFn: (v: CreateValues) =>
      createAdvance(
        who === "existing"
          ? { customerId: v.customerId, amount: v.amount, note: v.note }
          : { phone: v.phone, name: v.name, amount: v.amount, note: v.note },
      ),
    onSuccess: (advance) => {
      void message.success(`Advance #${advance.id} created. Copy the link and send it to the customer.`);
      void qc.invalidateQueries({ queryKey: ["advances"] });
      form.resetFields();
      onCreated(advance.id);
    },
    onError: (err) => {
      // A link Zoho refused still leaves the advance on record (as Failed),
      // so the list is refreshed either way.
      void qc.invalidateQueries({ queryKey: ["advances"] });
      void message.error(advanceErrorMessage(err, "Could not create the advance."));
    },
  });

  return (
    <Modal
      open={open}
      title="New advance"
      onCancel={onClose}
      okText="Create payment link"
      okButtonProps={{ loading: mut.isPending, icon: <LinkOutlined /> }}
      onOk={() => form.submit()}
      destroyOnHidden
    >
      <Form<CreateValues> form={form} layout="vertical" onFinish={(v) => mut.mutate(v)} preserve={false}>
        <Form.Item label="Customer">
          <Segmented
            block
            value={who}
            onChange={(v) => setWho(v as "existing" | "new")}
            options={[
              { label: "Existing customer", value: "existing" },
              { label: "New number", value: "new" },
            ]}
          />
        </Form.Item>
        {who === "existing" ? (
          <Form.Item name="customerId" rules={[{ required: true, message: "Choose the customer" }]}>
            <Select
              showSearch
              filterOption={false}
              onSearch={setCustomerSearch}
              placeholder="Search by name or phone (2+ characters)"
              notFoundContent={isFetching ? <Spin size="small" /> : query.length >= 2 ? "No customer found" : null}
              options={(found?.customers ?? []).map((c) => ({
                value: c.id,
                label: `${c.name?.trim() || "Unnamed"} · ${c.phone}`,
              }))}
            />
          </Form.Item>
        ) : (
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                name="phone"
                label="Mobile number"
                rules={[
                  { required: true, message: "Enter the mobile number" },
                  { pattern: /^[6-9]\d{9}$/, message: "10 digits, starting 6-9" },
                ]}
              >
                <Input maxLength={10} inputMode="numeric" placeholder="0000000001" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="name" label="Name">
                <Input placeholder="Customer name" />
              </Form.Item>
            </Col>
          </Row>
        )}
        <Form.Item
          name="amount"
          label="Amount"
          rules={[{ required: true, message: "Enter the amount" }]}
        >
          <InputNumber min={1} max={500000} precision={2} prefix="₹" style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item name="note" label="Note (what it is for)">
          <Input.TextArea rows={2} maxLength={500} placeholder="e.g. Deep cleaning on 12 Oct, 3BHK" />
        </Form.Item>
        <Text type="secondary" style={{ fontSize: 12 }}>
          A Zoho payment link is made for this amount. Nothing is booked yet; the paid amount waits on the
          customer until a booking uses it.
        </Text>
      </Form>
    </Modal>
  );
}

// ── One advance: link, actions, history ───────────────────────────────────────

function AdvanceDrawer({ advanceId, canCollect, onClose }: {
  advanceId: number | null;
  canCollect: boolean;
  onClose: () => void;
}) {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { data: advance, isLoading } = useQuery({
    queryKey: ["advance", advanceId],
    queryFn: () => getAdvance(advanceId!),
    enabled: advanceId != null,
  });

  const settle = (next: Advance) => {
    qc.setQueryData(["advance", next.id], next);
    void qc.invalidateQueries({ queryKey: ["advances"] });
  };
  const failed = (fallback: string) => (err: unknown) => {
    void qc.invalidateQueries({ queryKey: ["advance", advanceId] });
    void qc.invalidateQueries({ queryKey: ["advances"] });
    void message.error(advanceErrorMessage(err, fallback));
  };

  const refreshMut = useMutation({
    mutationFn: () => refreshAdvance(advanceId!),
    onSuccess: (next) => {
      settle(next);
      void message.info(`Status: ${ADVANCE_STATUS_META[next.status].label}`);
    },
    onError: failed("Could not check with Zoho."),
  });
  const renewMut = useMutation({
    mutationFn: () => renewAdvanceLink(advanceId!),
    onSuccess: (next) => { settle(next); void message.success("Link ready. Copy it and send it to the customer."); },
    onError: failed("Could not make a new link."),
  });
  const cancelMut = useMutation({
    mutationFn: (reason: string) => cancelAdvance(advanceId!, reason),
    onSuccess: (next) => { settle(next); void message.success("Advance cancelled"); },
    onError: failed("Could not cancel."),
  });

  const copy = (text: string, what: string) => {
    navigator.clipboard.writeText(text).then(
      () => void message.success(`${what} copied`),
      () => void message.error("Could not copy. Select the link and copy it by hand."),
    );
  };

  const askCancel = () => {
    let reason = "";
    modal.confirm({
      title: `Cancel advance #${advanceId}?`,
      content: (
        <Space orientation="vertical" style={{ width: "100%" }}>
          <Text type="secondary">
            Zoho is checked first: if the customer has just paid, it is not cancelled.
          </Text>
          <Input.TextArea rows={2} maxLength={255} placeholder="Reason (required)" onChange={(e) => { reason = e.target.value; }} />
        </Space>
      ),
      okText: "Cancel advance",
      okButtonProps: { danger: true },
      cancelText: "Keep",
      onOk: () => {
        if (!reason.trim()) {
          void message.warning("Write why it is being cancelled.");
          return Promise.reject(new Error("reason required"));
        }
        return cancelMut.mutateAsync(reason.trim()).catch(() => undefined);
      },
    });
  };

  const a = advance;
  const open = advanceId != null;
  const linkable = a ? ["PENDING", "FAILED", "EXPIRED"].includes(a.status) : false;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={640}
      destroyOnHidden
      title={a ? `Advance #${a.id}` : "Advance"}
      extra={a && a.status !== "PAID" && (
        <Button icon={<ReloadOutlined />} loading={refreshMut.isPending} onClick={() => refreshMut.mutate()}>
          Check payment
        </Button>
      )}
    >
      {isLoading || !a ? (
        isLoading ? <Spin /> : <Empty description="Advance not found" />
      ) : (
        <Space orientation="vertical" size={16} style={{ width: "100%" }}>
          <Space align="center" wrap>
            <Title level={3} style={{ margin: 0 }}>{inr(a.amount)}</Title>
            <Tag color={ADVANCE_STATUS_META[a.status].colour} style={{ fontSize: 13, padding: "2px 8px" }}>
              {ADVANCE_STATUS_META[a.status].label}
            </Tag>
          </Space>

          {a.status === "PAID" && (
            <Row gutter={[8, 8]}>
              <Col span={8}><Card size="small"><Statistic title="Used on bookings" prefix="₹" precision={2} value={a.usedOnBookings} /></Card></Col>
              <Col span={8}><Card size="small"><Statistic title="Moved to wallet" prefix="₹" precision={2} value={a.movedToWallet} /></Card></Col>
              <Col span={8}>
                <Card size="small">
                  <Statistic title="Unused" prefix="₹" precision={2} value={a.remaining} styles={{ content: { color: a.remaining > 0 ? "var(--jf-warning)" : undefined } }} />
                </Card>
              </Col>
            </Row>
          )}

          {linkable && (
            <Card size="small" title="Payment link">
              {a.paymentUrl ? (
                <Space orientation="vertical" style={{ width: "100%" }}>
                  <Input readOnly value={a.paymentUrl} onFocus={(e) => e.target.select()} />
                  <Space wrap>
                    <Button type="primary" icon={<CopyOutlined />} onClick={() => copy(a.paymentUrl!, "Link")}>
                      Copy link
                    </Button>
                    <Button
                      icon={<CopyOutlined />}
                      onClick={() => copy(
                        `Hi ${a.customer.name?.trim() || ""}, please pay the advance of ${inr(a.amount)} for your ${PRODUCT_NAME} booking here: ${a.paymentUrl}`.replace("Hi ,", "Hi,"),
                        "Message",
                      )}
                    >
                      Copy with message
                    </Button>
                  </Space>
                  {a.linkExpiresAt && (
                    <Text type={dayjs(a.linkExpiresAt).isBefore(dayjs()) ? "danger" : "secondary"} style={{ fontSize: 12 }}>
                      Link {dayjs(a.linkExpiresAt).isBefore(dayjs()) ? "expired" : "valid till"} {when(a.linkExpiresAt)}
                    </Text>
                  )}
                </Space>
              ) : (
                <Text type="secondary">No working link right now.</Text>
              )}
              {a.status !== "PENDING" && (
                <Alert
                  style={{ marginTop: 12 }}
                  type="warning"
                  showIcon
                  title={a.status === "EXPIRED" ? "This link has expired." : `Not paid: ${a.failureReason ?? "the payment did not go through"}.`}
                  description="Make a new link and send that one instead."
                />
              )}
              {canCollect && (
                <Space wrap style={{ marginTop: 12 }}>
                  {(a.status !== "PENDING" || !a.paymentUrl) && (
                    <Button icon={<LinkOutlined />} loading={renewMut.isPending} onClick={() => renewMut.mutate()}>
                      Make new link
                    </Button>
                  )}
                  <Button danger icon={<StopOutlined />} loading={cancelMut.isPending} onClick={askCancel}>
                    Cancel advance
                  </Button>
                </Space>
              )}
            </Card>
          )}

          <Descriptions size="small" column={1} bordered>
            <Descriptions.Item label="Customer">
              {a.customer.name?.trim() || "Unnamed"} · {a.customer.phone}
            </Descriptions.Item>
            {a.note && <Descriptions.Item label="Note">{a.note}</Descriptions.Item>}
            <Descriptions.Item label="Created">{when(a.createdAt)} by {a.createdBy?.name ?? "—"}</Descriptions.Item>
            {a.paidAt && <Descriptions.Item label="Paid">{when(a.paidAt)}{a.paymentMethod ? ` · ${a.paymentMethod}` : ""}</Descriptions.Item>}
            {a.providerPaymentId && <Descriptions.Item label="Zoho payment ID">{a.providerPaymentId}</Descriptions.Item>}
            {a.providerReference && <Descriptions.Item label="Link reference">{a.providerReference}</Descriptions.Item>}
            {a.cancelledAt && (
              <Descriptions.Item label="Cancelled">
                {when(a.cancelledAt)} by {a.cancelledBy?.name ?? "—"}
                {a.cancelReason ? ` — ${a.cancelReason}` : ""}
              </Descriptions.Item>
            )}
          </Descriptions>

          <div>
            <Title level={5}>History</Title>
            <AdvanceTimeline advance={a} />
          </div>
        </Space>
      )}
    </Drawer>
  );
}

/** Everything that happened to an advance, oldest first. */
function AdvanceTimeline({ advance: a }: { advance: Advance }) {
  type Item = { at: string; color: string; children: React.ReactNode };
  const items: Item[] = [
    {
      at: a.createdAt,
      color: "blue",
      children: <Text>Link for {inr(a.amount)} made by <Text strong>{a.createdBy?.name ?? "—"}</Text></Text>,
    },
  ];
  if (a.paidAt) {
    items.push({
      at: a.paidAt,
      color: "green",
      children: <Text>Customer paid {inr(a.amount)}{a.paymentMethod ? ` by ${a.paymentMethod}` : ""}</Text>,
    });
  }
  for (const x of a.allocations) {
    items.push({
      at: x.createdAt,
      color: x.kind === "WALLET" ? "cyan" : "purple",
      children: x.kind === "WALLET" ? (
        <Text>{inr(x.amount)} left over moved to the customer&apos;s wallet · by {x.by}</Text>
      ) : (
        <Space orientation="vertical" size={0}>
          <Text style={{ textDecoration: x.status === "REVERSED" ? "line-through" : undefined }}>
            {inr(x.amount)} used on booking <Text strong copyable>{x.booking?.bookingNo ?? `#${x.paymentId ?? "?"}`}</Text>
            {" "}· by {x.by}
          </Text>
          {x.booking && <Text type="secondary" style={{ fontSize: 12 }}>Booking is {x.booking.status.replace(/_/g, " ").toLowerCase()}</Text>}
        </Space>
      ),
    });
    if (x.status === "REVERSED" && x.reversedAt) {
      items.push({
        at: x.reversedAt,
        color: "gold",
        children: (
          <Text>
            {inr(x.amount)} returned to this advance from {x.booking?.bookingNo ?? "the booking"}
            {x.reversedReason ? ` — ${x.reversedReason}` : ""}
          </Text>
        ),
      });
    }
  }
  if (a.cancelledAt) {
    items.push({
      at: a.cancelledAt,
      color: "red",
      children: <Text>Cancelled by {a.cancelledBy?.name ?? "—"}{a.cancelReason ? ` — ${a.cancelReason}` : ""}</Text>,
    });
  }
  items.sort((x, y) => dayjs(x.at).valueOf() - dayjs(y.at).valueOf());

  return (
    <Timeline
      items={items.map((it) => ({
        color: it.color,
        content: (
          <Space orientation="vertical" size={0}>
            {it.children}
            <Text type="secondary" style={{ fontSize: 11 }}>{when(it.at)}</Text>
          </Space>
        ),
      }))}
    />
  );
}
