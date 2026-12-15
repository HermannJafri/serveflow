"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Badge, Button, Card, Col, DatePicker, Drawer, Empty, Form, Image, Input, InputNumber, Modal,
  Popconfirm, Radio, Row, Segmented, Select, Space, Statistic, Switch, Tabs, Tag, Tooltip, Typography, Upload,
  type TableProps, type UploadFile,
} from "antd";
import {
  CheckOutlined, CloseOutlined, FilePdfOutlined, HistoryOutlined, MinusCircleOutlined, PlusOutlined,
  UploadOutlined, WalletOutlined,
} from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { useAccess } from "@/features/access/hooks/use-access";
import { useAuthStore } from "@/stores/auth-store";
import {
  addCredit, approveExpense, cancelMyExpense, changeExpenseCategory, createExpense, expenseErrorMessage, getBookingOptions, getLedger,
  getMyExpenseSummary, getMyLedger, listExpenses, listFloats, listMyExpenses, rejectExpense,
  type Expense, type ExpenseStatus, type Float, type FloatRow, type MyExpenseSummary,
} from "../services/expenses-service";
import { rupees } from "../format";
import { ExpenseSummary } from "./expense-summary";
import { CompanyExpenses } from "./company-expenses";
import { staffCategoryHint } from "../category-hints";

const { Text } = Typography;

const STATUS_META: Record<ExpenseStatus, { label: string; color: string }> = {
  PENDING: { label: "Pending", color: "gold" },
  APPROVED: { label: "Approved", color: "green" },
  REJECTED: { label: "Rejected", color: "red" },
  CANCELLED: { label: "Withdrawn", color: "default" },
};

/** A float figure in words: below zero the company owes the person. */
const holds = (n: number) => (n < 0 ? `owed ${rupees(-n)}` : rupees(n));
const day = (d: string) => dayjs(d).format("D MMM YYYY");

/**
 * Staff expenses.
 *
 * Everyone with the page claims their own and sees their float. With
 * expenses.review the Approvals and Floats tabs open too; approving, rejecting
 * and moving float are offered only to an admin or super admin (`canReview`),
 * which is what the server enforces.
 */
export function ExpensesView() {
  const { can } = useAccess();
  const { data: summary } = useQuery({ queryKey: ["expenses", "me"], queryFn: getMyExpenseSummary });
  const mayReview = can("expenses.review");
  const { data: pending } = useQuery({
    queryKey: ["expenses", "pending-count"],
    queryFn: () => listExpenses({ status: "PENDING", limit: 1 }),
    enabled: mayReview,
    refetchInterval: 60_000,
  });

  const items = [
    { key: "mine", label: "My expenses", children: <MyExpenses summary={summary} /> },
    ...(mayReview
      ? [
          {
            key: "approvals",
            label: (
              <Space size={6}>
                Approvals
                {pending?.total ? <Badge count={pending.total} size="small" /> : null}
              </Space>
            ),
            children: <Approvals summary={summary} />,
          },
          // Where the money went: by city, category and person.
          { key: "summary", label: "Summary", children: <ExpenseSummary summary={summary} /> },
          { key: "floats", label: "Floats", children: <Floats canReview={!!summary?.canReview} /> },
        ]
      : []),
    // Rent, bills, ads, fees: what the company pays itself. Admin and super admin.
    ...(mayReview && summary?.canReview ? [{ key: "company", label: "Company expenses", children: <CompanyExpenses /> }] : []),
  ];
  return <Tabs items={items} destroyOnHidden />;
}

// ── My expenses ────────────────────────────────────────────────────────────

function FloatCards({ float }: { float?: Float }) {
  const f = float ?? { credited: 0, returned: 0, approved: 0, pending: 0, available: 0, afterPending: 0 };
  const owed = f.available < 0;
  return (
    <Row gutter={[12, 12]}>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic
            title={owed ? "Company owes you" : "Available to spend"}
            prefix="₹"
            precision={2}
            value={Math.abs(f.available)}
            styles={{ content: { color: owed ? "var(--jf-danger)" : "var(--jf-success)" } }}
          />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title="Credited to you" prefix="₹" precision={2} value={f.credited - f.returned} />
          {f.returned > 0 ? <Text type="secondary" style={{ fontSize: 12 }}>after {rupees(f.returned)} returned</Text> : null}
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title="Spent (approved)" prefix="₹" precision={2} value={f.approved} />
        </Card>
      </Col>
      <Col xs={12} md={6}>
        <Card size="small">
          <Statistic title="Waiting for approval" prefix="₹" precision={2} value={f.pending} styles={{ content: { color: f.pending > 0 ? "var(--jf-warning)" : undefined } }} />
          {f.pending > 0 ? (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {f.afterPending < 0 ? `${rupees(-f.afterPending)} owed to you once approved` : `${rupees(f.afterPending)} left once approved`}
            </Text>
          ) : null}
        </Card>
      </Col>
    </Row>
  );
}

function Receipt({ url }: { url: string | null }) {
  if (!url) return <Text type="secondary">No receipt</Text>;
  if (url.toLowerCase().endsWith(".pdf")) {
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <FilePdfOutlined /> PDF
      </a>
    );
  }
  return <Image src={url} width={44} height={44} style={{ objectFit: "cover", borderRadius: 6 }} alt="Receipt" />;
}

function StatusTag({ e }: { e: Expense }) {
  const meta = STATUS_META[e.status];
  const tag = <Tag color={meta.color}>{meta.label}</Tag>;
  if (e.status === "APPROVED" || e.status === "REJECTED") {
    const who = e.reviewedBy ? `${e.status === "APPROVED" ? "Approved" : "Rejected"} by ${e.reviewedBy.name}` : "";
    const when = e.reviewedAt ? ` on ${dayjs(e.reviewedAt).format("D MMM, h:mm a")}` : "";
    return (
      <Space orientation="vertical" size={2}>
        <Tooltip title={`${who}${when}`}>{tag}</Tooltip>
        {e.reviewNote ? (
          <Text type={e.status === "REJECTED" ? "danger" : "secondary"} style={{ fontSize: 12, maxWidth: 220 }}>
            {e.reviewNote}
          </Text>
        ) : null}
      </Space>
    );
  }
  return tag;
}

/** Red line under a claim whose note says it belongs in another category; admins get a button to move it. */
function HintLine({ e, labels, onMove, moving }: { e: Expense; labels?: Record<string, string>; onMove?: (category: string) => void; moving?: boolean }) {
  if (e.status !== "PENDING" && e.status !== "APPROVED") return null;
  const hint = staffCategoryHint(e.category, e.note);
  if (!hint) return null;
  const target = hint.suggest ? labels?.[hint.suggest] ?? hint.suggest : null;
  return (
    <Space orientation="vertical" size={2} style={{ marginTop: 4 }}>
      <Text type="danger" style={{ fontSize: 12, maxWidth: 300 }}>
        {target ? `Should be "${target}". ` : "Check this: "}
        {hint.message}
      </Text>
      {target && onMove ? (
        <Button size="small" danger loading={moving} onClick={() => onMove(hint.suggest!)}>
          Move to {target}
        </Button>
      ) : null}
    </Space>
  );
}

function WhatCell({ e, hint }: { e: Expense; hint?: React.ReactNode }) {
  return (
    <Space orientation="vertical" size={0}>
      <Text strong>{e.categoryLabel}</Text>
      {e.booking ? (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {e.booking.bookingNo}
          {e.booking.customerName ? ` · ${e.booking.customerName}` : ""}
        </Text>
      ) : null}
      {e.note ? <Text type="secondary" style={{ fontSize: 12, maxWidth: 260 }} ellipsis={{ tooltip: e.note }}>{e.note}</Text> : null}
      {hint}
    </Space>
  );
}

function MyExpenses({ summary }: { summary?: MyExpenseSummary }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [status, setStatus] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const labels = useMemo(() => Object.fromEntries((summary?.categories ?? []).map((c) => [c.key, c.label])), [summary]);

  const { data, isLoading } = useQuery({
    queryKey: ["expenses", "mine", status, page],
    queryFn: () => listMyExpenses({ status: status === "ALL" ? undefined : status, page, limit: 20 }),
  });
  const cancel = useMutation({
    mutationFn: cancelMyExpense,
    onSuccess: () => {
      void message.success("Expense withdrawn");
      void qc.invalidateQueries({ queryKey: ["expenses"] });
    },
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not withdraw it.")),
  });

  const columns: TableProps<Expense>["columns"] = [
    { title: "Date", key: "date", width: 120, render: (_, e) => day(e.expenseDate) },
    { title: "Expense", key: "what", render: (_, e) => <WhatCell e={e} hint={<HintLine e={e} labels={labels} />} /> },
    { title: "City", key: "city", width: 120, render: (_, e) => e.city.name },
    { title: "Amount", key: "amount", width: 110, align: "right", render: (_, e) => <Text strong>{rupees(e.amount)}</Text> },
    { title: "Receipt", key: "receipt", width: 90, render: (_, e) => <Receipt url={e.receiptUrl} /> },
    { title: "Status", key: "status", width: 200, render: (_, e) => <StatusTag e={e} /> },
    {
      title: "",
      key: "act",
      width: 110,
      render: (_, e) =>
        e.status === "PENDING" ? (
          <Popconfirm title="Withdraw this expense?" okText="Withdraw" onConfirm={() => cancel.mutate(e.id)}>
            <Button size="small">Withdraw</Button>
          </Popconfirm>
        ) : null,
    },
  ];

  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <FloatCards float={summary?.float} />
      <Card styles={{ body: { padding: 16 } }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <Segmented
            value={status}
            onChange={(v) => { setStatus(String(v)); setPage(1); }}
            options={[
              { label: "All", value: "ALL" },
              { label: "Pending", value: "PENDING" },
              { label: "Approved", value: "APPROVED" },
              { label: "Rejected", value: "REJECTED" },
              { label: "Withdrawn", value: "CANCELLED" },
            ]}
          />
          <Space>
            <Button icon={<HistoryOutlined />} onClick={() => setLedgerOpen(true)}>Float history</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)} disabled={!summary}>
              Add expense
            </Button>
          </Space>
        </div>
        <DataTable<Expense>
          rowKey="id"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={isLoading}
          locale={{ emptyText: <Empty description="No expenses yet. Add one when you spend for work." /> }}
          pagination={{ current: page, pageSize: 20, total: data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
        />
      </Card>
      {summary ? <AddExpenseDrawer open={adding} onClose={() => setAdding(false)} summary={summary} /> : null}
      <LedgerDrawer open={ledgerOpen} onClose={() => setLedgerOpen(false)} title="My float history" mine />
    </Space>
  );
}

interface AddForm {
  expenseDate: Dayjs;
  cityId: number;
  category: string;
  bookingId?: number;
  amount: number;
  note?: string;
}

function AddExpenseDrawer({ open, onClose, summary }: { open: boolean; onClose: () => void; summary: MyExpenseSummary }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<AddForm>();
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [bookingSearch, setBookingSearch] = useState("");
  const category = Form.useWatch("category", form);
  const cityId = Form.useWatch("cityId", form);
  const date = Form.useWatch("expenseDate", form);
  const amount = Form.useWatch("amount", form);
  const bookingId = Form.useWatch("bookingId", form);
  const meta = summary.categories.find((c) => c.key === category);
  const note = Form.useWatch("note", form);
  const hint = staffCategoryHint(category, note);
  const hintTarget = hint?.suggest ? summary.categories.find((c) => c.key === hint.suggest) : undefined;
  const showBooking = !!meta && (meta.bookingRequired || meta.key === "OTHER_TRAVEL" || meta.key === "MATERIALS");

  const { data: bookings = [], isFetching: bookingsLoading } = useQuery({
    queryKey: ["expenses", "booking-options", cityId, date?.format("YYYY-MM-DD"), bookingSearch],
    queryFn: () => getBookingOptions({ cityId: cityId!, date: date?.format("YYYY-MM-DD"), search: bookingSearch || undefined }),
    enabled: open && showBooking && !!cityId,
  });
  const chosen = bookings.find((b) => b.id === bookingId);

  const save = useMutation({
    mutationFn: (values: AddForm) =>
      createExpense({
        cityId: values.cityId,
        expenseDate: values.expenseDate.format("YYYY-MM-DD"),
        category: values.category,
        bookingId: showBooking ? values.bookingId ?? null : null,
        amount: values.amount,
        note: values.note?.trim() || undefined,
        receipt: (files[0]?.originFileObj as File | undefined) ?? null,
      }),
    onSuccess: () => {
      void message.success("Sent for approval");
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      form.resetFields();
      setFiles([]);
      setBookingSearch("");
      onClose();
    },
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not save the expense.")),
  });

  const after = summary.float.afterPending - (amount ?? 0);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Add expense"
      size={480}
      destroyOnHidden
      extra={
        <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>
          Send for approval
        </Button>
      }
    >
      <Form<AddForm>
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={{ expenseDate: dayjs(), cityId: summary.defaultCityId ?? undefined }}
        onFinish={(values) => {
          if (meta?.receiptRequired && files.length === 0) {
            void message.error(`Attach the ${meta.label} screenshot.`);
            return;
          }
          save.mutate(values);
        }}
      >
        <Form.Item name="expenseDate" label="Date" rules={[{ required: true, message: "Choose the date" }]}>
          <DatePicker
            style={{ width: "100%" }}
            format="D MMM YYYY"
            allowClear={false}
            disabledDate={(d) => d.isAfter(dayjs(), "day") || d.isBefore(dayjs().subtract(summary.maxAgeDays, "day"), "day")}
            onChange={() => form.setFieldValue("bookingId", undefined)}
          />
        </Form.Item>
        <Form.Item name="cityId" label="City" rules={[{ required: true, message: "Choose the city" }]}>
          <Select
            options={summary.cities.map((c) => ({ value: c.id, label: c.name }))}
            onChange={() => form.setFieldValue("bookingId", undefined)}
            showSearch={{ optionFilterProp: "label" }}
          />
        </Form.Item>

        <Form.Item name="category" label="Category" rules={[{ required: true, message: "Choose a category" }]}>
          <Select
            placeholder="What was it for?"
            options={summary.categories.map((c) => ({ value: c.key, label: c.label }))}
            onChange={() => form.setFieldValue("bookingId", undefined)}
          />
        </Form.Item>

        {showBooking ? (
          <Form.Item
            name="bookingId"
            label={meta?.bookingRequired ? "Booking the ride was for" : "Booking (optional)"}
            rules={meta?.bookingRequired ? [{ required: true, message: "Choose the booking" }] : []}
            extra={
              bookingSearch
                ? "Matching booking numbers in this city."
                : `Bookings in this city on ${date ? date.format("D MMM") : "that day"}. Type a booking number to find another.`
            }
          >
            <Select
              showSearch={{ filterOption: false, onSearch: (v) => setBookingSearch(v.trim()) }}
              allowClear
              loading={bookingsLoading}
              placeholder="Choose or search a booking"
              notFoundContent={bookingsLoading ? "Loading…" : "No bookings found"}
              options={bookings.map((b) => ({
                value: b.id,
                label: (
                  <Space size={6}>
                    <Text strong>{b.bookingNo}</Text>
                    <Text type="secondary">{b.customerName ?? ""}</Text>
                    {b.travelClaims > 0 ? <Tag color="orange">{b.travelClaims} ride claimed</Tag> : null}
                  </Space>
                ),
              }))}
            />
          </Form.Item>
        ) : null}
        {chosen && chosen.travelClaims > 0 ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            title={`A travel expense for ${chosen.bookingNo} has already been claimed. Add this one only if it was a second trip.`}
          />
        ) : null}

        <Form.Item
          name="amount"
          label="Amount"
          rules={[{ required: true, message: "Enter the amount" }]}
          extra={
            amount
              ? after < 0
                ? `This takes you ${rupees(-after)} over your float; the company will owe you that once approved.`
                : `You will have ${rupees(after)} left once your pending expenses and this one are approved.`
              : undefined
          }
        >
          <InputNumber prefix="₹" min={1} max={100000} precision={2} style={{ width: "100%" }} placeholder="0" />
        </Form.Item>

        <Form.Item
          name="note"
          label="Note"
          rules={meta?.noteRequired ? [{ required: true, whitespace: true, message: "Say what it was for" }] : []}
        >
          <Input.TextArea rows={3} maxLength={500} showCount placeholder={meta?.noteRequired ? "What was it for?" : "Anything the approver should know (optional)"} />
        </Form.Item>

        {hint ? (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            title={hintTarget ? `This looks like "${hintTarget.label}", not "${meta?.label ?? category}".` : "Check this before sending."}
            description={hint.message}
            action={
              hintTarget ? (
                <Button size="small" danger onClick={() => { form.setFieldValue("category", hintTarget.key); form.setFieldValue("bookingId", undefined); }}>
                  Change to {hintTarget.label}
                </Button>
              ) : undefined
            }
          />
        ) : null}

        <Form.Item
          label={meta?.receiptRequired ? "Screenshot" : "Screenshot or bill"}
          required={!!meta?.receiptRequired}
          extra="A photo, screenshot or PDF, up to 10 MB."
        >
          <Upload
            accept="image/*,.pdf"
            listType="picture"
            maxCount={1}
            fileList={files}
            beforeUpload={(file) => {
              if (file.size > 10 * 1024 * 1024) {
                void message.error("That file is over 10 MB.");
                return Upload.LIST_IGNORE;
              }
              return false;
            }}
            onChange={({ fileList }) => setFiles(fileList.slice(-1))}
          >
            <Button icon={<UploadOutlined />}>Attach</Button>
          </Upload>
        </Form.Item>
      </Form>
    </Drawer>
  );
}

// ── Approvals ──────────────────────────────────────────────────────────────

function Approvals({ summary }: { summary?: MyExpenseSummary }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const myId = useAuthStore((s) => s.user?.id);
  const myRole = useAuthStore((s) => s.user?.role);
  const [status, setStatus] = useState("PENDING");
  const [cityId, setCityId] = useState<number | undefined>();
  const [category, setCategory] = useState<string | undefined>();
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState<Expense | null>(null);
  const [reason, setReason] = useState("");

  const params = {
    status: status === "ALL" ? undefined : status,
    cityId,
    category,
    from: range?.[0].format("YYYY-MM-DD"),
    to: range?.[1].format("YYYY-MM-DD"),
    search: search || undefined,
    page,
    limit: 20,
  };
  const { data, isLoading } = useQuery({ queryKey: ["expenses", "review", params], queryFn: () => listExpenses(params) });

  const done = (text: string) => () => {
    void message.success(text);
    void qc.invalidateQueries({ queryKey: ["expenses"] });
  };
  const approve = useMutation({
    mutationFn: (id: number) => approveExpense(id),
    onSuccess: done("Approved"),
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not approve.")),
  });
  const reject = useMutation({
    mutationFn: (p: { id: number; reason: string }) => rejectExpense(p.id, p.reason),
    onSuccess: () => {
      done("Rejected")();
      setRejecting(null);
      setReason("");
    },
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not reject.")),
  });

  const move = useMutation({
    mutationFn: (p: { id: number; category: string }) => changeExpenseCategory(p.id, p.category),
    onSuccess: done("Category changed. Zoho Books is updated on the next sync."),
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not change the category.")),
  });
  const labels = useMemo(() => Object.fromEntries((summary?.categories ?? []).map((c) => [c.key, c.label])), [summary]);

  const canDecide = !!summary?.canReview;
  const columns: TableProps<Expense>["columns"] = [
    {
      title: "Person",
      key: "who",
      width: 170,
      render: (_, e) => (
        <Space orientation="vertical" size={0}>
          <Text strong>{e.user.name}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{e.city.name} · {day(e.expenseDate)}</Text>
        </Space>
      ),
    },
    {
      title: "Expense",
      key: "what",
      render: (_, e) => (
        <WhatCell
          e={e}
          hint={
            <HintLine
              e={e}
              labels={labels}
              onMove={canDecide ? (category) => move.mutate({ id: e.id, category }) : undefined}
              moving={move.isPending && move.variables?.id === e.id}
            />
          }
        />
      ),
    },
    { title: "Amount", key: "amount", width: 105, align: "right", render: (_, e) => <Text strong>{rupees(e.amount)}</Text> },
    { title: "Receipt", key: "receipt", width: 90, render: (_, e) => <Receipt url={e.receiptUrl} /> },
    {
      title: (
        <Tooltip title="What the person holds now, and after their pending expenses are approved. Below zero, the company owes them.">
          <span>Their float</span>
        </Tooltip>
      ),
      key: "float",
      width: 140,
      render: (_, e) =>
        e.float ? (
          <Space orientation="vertical" size={0}>
            <Text style={{ color: e.float.available < 0 ? "var(--jf-danger)" : undefined }}>{holds(e.float.available)} now</Text>
            {e.status === "PENDING" ? (
              <Text type="secondary" style={{ fontSize: 12, color: e.float.afterPending < 0 ? "var(--jf-danger)" : undefined }}>
                {holds(e.float.afterPending)} after pending
              </Text>
            ) : null}
          </Space>
        ) : null,
    },
    {
      title: "Status",
      key: "status",
      width: 200,
      render: (_, e) => {
        if (e.status !== "PENDING" || !canDecide) return <StatusTag e={e} />;
        const own = e.user.id === myId && myRole !== "SUPER_ADMIN";
        if (own) {
          return (
            <Tooltip title="Someone else has to decide your own expense.">
              <span><StatusTag e={e} /></span>
            </Tooltip>
          );
        }
        return (
          <Space size={6} wrap>
            <Popconfirm
              title={`Approve ${rupees(e.amount)} for ${e.user.name}?`}
              description={e.float && e.float.available - e.amount < 0 ? "This takes them below zero: the company will owe them the difference." : undefined}
              okText="Approve"
              onConfirm={() => approve.mutate(e.id)}
            >
              <Button size="small" type="primary" icon={<CheckOutlined />} loading={approve.isPending && approve.variables === e.id}>
                Approve
              </Button>
            </Popconfirm>
            <Button size="small" danger icon={<CloseOutlined />} onClick={() => setRejecting(e)}>
              Reject
            </Button>
          </Space>
        );
      },
    },
  ];

  const totals = data?.totals;
  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      {!canDecide ? (
        <Alert type="info" showIcon title="You can see these expenses. Approving and rejecting is for an admin or super admin." />
      ) : null}
      <Card styles={{ body: { padding: 16 } }}>
        <Space wrap size={10} style={{ marginBottom: 12 }}>
          <Segmented
            value={status}
            onChange={(v) => { setStatus(String(v)); setPage(1); }}
            options={[
              { label: `Pending${totals?.PENDING.count ? ` (${totals.PENDING.count})` : ""}`, value: "PENDING" },
              { label: "Approved", value: "APPROVED" },
              { label: "Rejected", value: "REJECTED" },
              { label: "All", value: "ALL" },
            ]}
          />
          <Select
            placeholder="All cities"
            allowClear
            style={{ width: 160 }}
            value={cityId}
            onChange={(v) => { setCityId(v); setPage(1); }}
            options={summary?.cities.map((c) => ({ value: c.id, label: c.name }))}
            showSearch={{ optionFilterProp: "label" }}
          />
          <Select
            placeholder="All categories"
            allowClear
            style={{ width: 180 }}
            value={category}
            onChange={(v) => { setCategory(v); setPage(1); }}
            options={summary?.categories.map((c) => ({ value: c.key, label: c.label }))}
          />
          <DatePicker.RangePicker
            value={range}
            onChange={(v) => { setRange(v && v[0] && v[1] ? [v[0], v[1]] : null); setPage(1); }}
            format="D MMM"
          />
          <Input.Search
            allowClear
            placeholder="Person, booking or note"
            style={{ width: 220 }}
            onSearch={(v) => { setSearch(v.trim()); setPage(1); }}
          />
        </Space>
        {totals ? (
          <Space wrap size={16} style={{ marginBottom: 12 }}>
            <Text type="secondary">Pending <Text strong>{rupees(totals.PENDING.amount)}</Text> ({totals.PENDING.count})</Text>
            <Text type="secondary">Approved <Text strong>{rupees(totals.APPROVED.amount)}</Text> ({totals.APPROVED.count})</Text>
            <Text type="secondary">Rejected <Text strong>{rupees(totals.REJECTED.amount)}</Text> ({totals.REJECTED.count})</Text>
          </Space>
        ) : null}
        <DataTable<Expense>
          rowKey="id"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={isLoading}
          locale={{ emptyText: <Empty description={status === "PENDING" ? "Nothing waiting for approval." : "No expenses match."} /> }}
          pagination={{ current: page, pageSize: 20, total: data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
        />
      </Card>

      <Modal
        open={!!rejecting}
        title={rejecting ? `Reject ${rupees(rejecting.amount)} from ${rejecting.user.name}` : ""}
        okText="Reject"
        okButtonProps={{ danger: true, disabled: !reason.trim(), loading: reject.isPending }}
        onOk={() => rejecting && reject.mutate({ id: rejecting.id, reason: reason.trim() })}
        onCancel={() => { setRejecting(null); setReason(""); }}
        destroyOnHidden
      >
        <Text type="secondary">They will see this reason, so say what to fix.</Text>
        <Input.TextArea
          rows={3}
          maxLength={300}
          showCount
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. Screenshot does not show the amount"
          style={{ marginTop: 8 }}
        />
      </Modal>
    </Space>
  );
}

// ── Floats ─────────────────────────────────────────────────────────────────

function Floats({ canReview }: { canReview: boolean }) {
  const [everyone, setEveryone] = useState(false);
  const [search, setSearch] = useState("");
  const [crediting, setCrediting] = useState<{ row?: FloatRow; kind: "CREDIT" | "RETURN" } | null>(null);
  const [ledgerFor, setLedgerFor] = useState<FloatRow | null>(null);
  const { data = [], isLoading } = useQuery({
    queryKey: ["expenses", "floats", everyone, search],
    queryFn: () => listFloats({ all: everyone, search: search || undefined }),
  });

  const totals = useMemo(
    () => data.reduce((t, r) => ({ held: t.held + Math.max(r.float.available, 0), owed: t.owed + Math.max(-r.float.available, 0), pending: t.pending + r.float.pending }), { held: 0, owed: 0, pending: 0 }),
    [data],
  );

  const columns: TableProps<FloatRow>["columns"] = [
    {
      title: "Person",
      key: "who",
      render: (_, r) => (
        <Space orientation="vertical" size={0}>
          <Text strong>{r.user.name}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.city?.name ?? "No city"} · {r.user.role.replace(/_/g, " ").toLowerCase()}</Text>
        </Space>
      ),
    },
    { title: "Credited", key: "cr", align: "right", render: (_, r) => rupees(r.float.credited) },
    { title: "Returned", key: "ret", align: "right", render: (_, r) => (r.float.returned ? rupees(r.float.returned) : "—") },
    { title: "Spent", key: "sp", align: "right", render: (_, r) => rupees(r.float.approved) },
    { title: "Pending", key: "pe", align: "right", render: (_, r) => (r.float.pending ? <Text style={{ color: "var(--jf-warning)" }}>{rupees(r.float.pending)}</Text> : "—") },
    {
      title: "Holds",
      key: "av",
      align: "right",
      render: (_, r) =>
        r.float.available < 0 ? (
          <Tooltip title="Spent more than they were given: the company owes them this.">
            <Text strong style={{ color: "var(--jf-danger)" }}>{holds(r.float.available)}</Text>
          </Tooltip>
        ) : (
          <Text strong>{rupees(r.float.available)}</Text>
        ),
    },
    {
      title: "",
      key: "act",
      width: 260,
      render: (_, r) => (
        <Space>
          {canReview ? (
            <>
              <Button size="small" icon={<PlusOutlined />} onClick={() => setCrediting({ row: r, kind: "CREDIT" })}>Credit</Button>
              <Button size="small" icon={<MinusCircleOutlined />} disabled={r.float.available <= 0} onClick={() => setCrediting({ row: r, kind: "RETURN" })}>Return</Button>
            </>
          ) : null}
          <Button size="small" icon={<HistoryOutlined />} onClick={() => setLedgerFor(r)}>History</Button>
        </Space>
      ),
    },
  ];

  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Row gutter={[12, 12]}>
        <Col xs={24} md={8}><Card size="small"><Statistic title="Held by staff" prefix="₹" precision={2} value={totals.held} /></Card></Col>
        <Col xs={24} md={8}><Card size="small"><Statistic title="Owed to staff" prefix="₹" precision={2} value={totals.owed} styles={{ content: { color: totals.owed > 0 ? "var(--jf-danger)" : undefined } }} /></Card></Col>
        <Col xs={24} md={8}><Card size="small"><Statistic title="Waiting for approval" prefix="₹" precision={2} value={totals.pending} /></Card></Col>
      </Row>
      <Card styles={{ body: { padding: 16 } }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <Space wrap>
            <Input.Search allowClear placeholder="Search people" style={{ width: 220 }} onSearch={(v) => setSearch(v.trim())} />
            <Space size={6}>
              <Switch size="small" checked={everyone} onChange={setEveryone} />
              <Text type="secondary">Show everyone, not only people with a float</Text>
            </Space>
          </Space>
          {canReview ? (
            <Button type="primary" icon={<WalletOutlined />} onClick={() => setCrediting({ kind: "CREDIT" })}>
              Credit money
            </Button>
          ) : null}
        </div>
        <DataTable<FloatRow>
          rowKey={(r) => r.user.id}
          columns={columns}
          dataSource={data}
          loading={isLoading}
          pagination={false}
          locale={{ emptyText: <Empty description={everyone ? "Nobody in your regions." : "Nobody holds a float yet. Use Credit money to give someone one."} /> }}
        />
      </Card>
      <CreditModal state={crediting} onClose={() => setCrediting(null)} />
      <LedgerDrawer open={!!ledgerFor} onClose={() => setLedgerFor(null)} title={ledgerFor ? `${ledgerFor.user.name} — float history` : ""} userId={ledgerFor?.user.id} />
    </Space>
  );
}

function CreditModal({ state, onClose }: { state: { row?: FloatRow; kind: "CREDIT" | "RETURN" } | null; onClose: () => void }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<{ userId: number; method: "CASH" | "ONLINE"; amount: number; note?: string }>();
  const kind = state?.kind ?? "CREDIT";
  // Picking a person: everyone in the admin's regions, float or not.
  const { data: people = [] } = useQuery({
    queryKey: ["expenses", "floats", true, ""],
    queryFn: () => listFloats({ all: true }),
    enabled: !!state && !state.row,
  });
  const save = useMutation({
    mutationFn: (v: { userId: number; method: "CASH" | "ONLINE"; amount: number; note?: string }) => addCredit({ ...v, kind }),
    onSuccess: (r) => {
      void message.success(`${kind === "CREDIT" ? "Credited" : "Return recorded"}. They now hold ${rupees(r.float.available)}.`);
      void qc.invalidateQueries({ queryKey: ["expenses"] });
      form.resetFields();
      onClose();
    },
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not save.")),
  });
  const row = state?.row;
  return (
    <Modal
      open={!!state}
      title={kind === "CREDIT" ? `Credit money${row ? ` to ${row.user.name}` : ""}` : `Record money returned by ${row?.user.name ?? ""}`}
      okText={kind === "CREDIT" ? "Credit" : "Record return"}
      onOk={() => form.submit()}
      okButtonProps={{ loading: save.isPending }}
      onCancel={onClose}
      destroyOnHidden
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={{ userId: row?.user.id }}
        onFinish={(v) => save.mutate({ ...v, userId: row?.user.id ?? v.userId })}
        preserve={false}
      >
        {row ? (
          <Text type="secondary" style={{ display: "block", marginBottom: 12 }}>
            {row.float.available < 0 ? `The company owes them ${rupees(-row.float.available)}.` : `They hold ${rupees(row.float.available)}.`}
          </Text>
        ) : (
          <Form.Item name="userId" label="Person" rules={[{ required: true, message: "Choose who" }]}>
            <Select
              showSearch={{ optionFilterProp: "label" }}
              placeholder="Choose a person"
              options={people.map((p) => ({ value: p.user.id, label: `${p.user.name}${p.city ? ` · ${p.city.name}` : ""}` }))}
            />
          </Form.Item>
        )}
        <Form.Item
          name="amount"
          label="Amount"
          rules={[{ required: true, message: "Enter the amount" }]}
          extra={kind === "RETURN" ? "Money they handed back, unspent." : "Money given to them to spend for work."}
        >
          <InputNumber prefix="₹" min={1} max={kind === "RETURN" ? Math.max(row?.float.available ?? 0, 1) : 1000000} precision={2} style={{ width: "100%" }} />
        </Form.Item>
        <Form.Item name="method" label={kind === "CREDIT" ? "Given by" : "Returned by"} rules={[{ required: true, message: "Choose cash or online" }]}>
          <Radio.Group
            optionType="button"
            buttonStyle="solid"
            options={[
              { value: "CASH", label: "Cash" },
              { value: "ONLINE", label: "Online" },
            ]}
          />
        </Form.Item>
        <Form.Item name="note" label="Note">
          <Input maxLength={300} placeholder={kind === "CREDIT" ? "e.g. October float" : "e.g. Returned at month end"} />
        </Form.Item>
      </Form>
    </Modal>
  );
}

function LedgerDrawer({ open, onClose, title, userId, mine }: { open: boolean; onClose: () => void; title: string; userId?: number; mine?: boolean }) {
  const { data, isLoading } = useQuery({
    queryKey: ["expenses", "ledger", mine ? "me" : userId],
    queryFn: () => (mine ? getMyLedger() : getLedger(userId!)),
    enabled: open && (mine || !!userId),
  });
  return (
    <Drawer open={open} onClose={onClose} title={title} size={460} destroyOnHidden>
      {data ? (
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <Card size="small">
            <Statistic
              title={data.float.available < 0 ? "Owed to them" : "Holds now"}
              prefix="₹"
              precision={2}
              value={Math.abs(data.float.available)}
              styles={{ content: { color: data.float.available < 0 ? "var(--jf-danger)" : undefined } }}
            />
          </Card>
          {data.entries.length === 0 ? <Empty description="Nothing yet." /> : null}
          {data.entries.map((e) => {
            const plus = e.type === "CREDIT";
            return (
              <div
                key={`${e.type}-${e.id}`}
                style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--jf-border-subtle)" }}
              >
                <div>
                  <Text strong>{e.label}</Text>
                  <div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {dayjs(e.at).format("D MMM YYYY, h:mm a")}
                      {e.by ? ` · by ${e.by}` : ""}
                    </Text>
                  </div>
                  {e.note ? <Text type="secondary" style={{ fontSize: 12 }}>{e.note}</Text> : null}
                </div>
                <Text strong style={{ color: plus ? "var(--jf-success)" : undefined, whiteSpace: "nowrap" }}>
                  {plus ? "+" : "−"}{rupees(e.amount)}
                </Text>
              </div>
            );
          })}
        </Space>
      ) : (
        <Text type="secondary">{isLoading ? "Loading…" : ""}</Text>
      )}
    </Drawer>
  );
}
