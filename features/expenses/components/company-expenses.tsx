"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Button, Card, Col, DatePicker, Drawer, Empty, Form, Image, Input, InputNumber, Modal, Radio, Row,
  Select, Space, Statistic, Switch, Tag, Tooltip, Typography, Upload, type TableProps, type UploadFile,
} from "antd";
import { CloudSyncOutlined, DeleteOutlined, EditOutlined, FilePdfOutlined, PlusOutlined, UploadOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import {
  createCompanyExpense, deleteCompanyExpense, expenseErrorMessage, getCompanyExpenseMeta, listCompanyExpenses,
  markCompanyExpensePaid, updateCompanyExpense, type CompanyExpense, type CompanyExpenseMeta,
} from "../services/expenses-service";
import { rupees } from "../format";
import { companyCategoryHint } from "../category-hints";

const { Text } = Typography;
const { RangePicker } = DatePicker;
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
const day = (d: string) => dayjs(d).format("D MMM YYYY");
/** GST state codes Jiffit has branches in, by the two digits a GSTIN starts with. */
const GST_STATE: Record<string, { code: string; name: string }> = {
  "09": { code: "UP", name: "Uttar Pradesh" },
  "10": { code: "BR", name: "Bihar" },
  "20": { code: "JH", name: "Jharkhand" },
};
const STATE_NAME: Record<string, string> = { UP: "Uttar Pradesh", BR: "Bihar", JH: "Jharkhand" };

/**
 * Company expenses: what the company pays itself - rent, electricity, ads, CA
 * and legal fees, bulk chemicals, software. Admin and super admin only.
 * Each entry goes to Zoho Books on its own (within about 15 minutes); an
 * edit updates it there and a delete removes it, so nothing is typed into
 * Zoho by hand.
 */
export function CompanyExpenses() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const { data: meta } = useQuery({ queryKey: ["expenses", "company", "meta"], queryFn: getCompanyExpenseMeta });
  const [cityId, setCityId] = useState<number | undefined>();
  const [category, setCategory] = useState<string | undefined>();
  const [range, setRange] = useState<[Dayjs, Dayjs] | null>([dayjs().startOf("month"), dayjs()]);
  const [search, setSearch] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [paying, setPaying] = useState<CompanyExpense | null>(null);
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<CompanyExpense | "new" | null>(null);
  const [removing, setRemoving] = useState<CompanyExpense | null>(null);
  const [reason, setReason] = useState("");

  const params = {
    cityId,
    category,
    from: range?.[0].format("YYYY-MM-DD"),
    to: range?.[1].format("YYYY-MM-DD"),
    search: search || undefined,
    deleted,
    unpaid: unpaidOnly,
    page,
    limit: 20,
  };
  const { data, isLoading } = useQuery({ queryKey: ["expenses", "company", "list", params], queryFn: () => listCompanyExpenses(params) });

  const remove = useMutation({
    mutationFn: () => deleteCompanyExpense(removing!.id, reason),
    onSuccess: () => {
      void message.success("Deleted. It will be removed from Zoho Books too.");
      void qc.invalidateQueries({ queryKey: ["expenses", "company"] });
      setRemoving(null);
      setReason("");
    },
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not delete it.")),
  });

  const columns: TableProps<CompanyExpense>["columns"] = [
    { title: "Date", key: "date", width: 115, render: (_, e) => day(e.expenseDate) },
    {
      title: "Expense",
      key: "what",
      render: (_, e) => (
        <Space orientation="vertical" size={0}>
          <Text strong>{e.categoryLabel}</Text>
          <Text>{e.vendorName}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {[e.billNumber ? `Bill ${e.billNumber}` : null, e.vendorGstin].filter(Boolean).join(" · ")}
          </Text>
          {e.note ? <Text type="secondary" style={{ fontSize: 12, maxWidth: 280 }} ellipsis={{ tooltip: e.note }}>{e.note}</Text> : null}
          {e.status === "DELETED" && e.deleteReason ? <Text type="danger" style={{ fontSize: 12 }}>Deleted: {e.deleteReason}</Text> : null}
          {e.status === "ACTIVE" ? <CompanyHint e={e} meta={meta} /> : null}
        </Space>
      ),
    },
    { title: "City", key: "city", width: 100, render: (_, e) => e.city.name },
    {
      title: "Amount",
      key: "amount",
      width: 130,
      align: "right",
      render: (_, e) => (
        <Space orientation="vertical" size={0} style={{ alignItems: "flex-end" }}>
          <Text strong>{rupees(e.amount)}</Text>
          {e.gstRate > 0 ? <Text type="secondary" style={{ fontSize: 12 }}>incl. {rupees(e.gstAmount)} GST ({e.gstRate}%)</Text> : null}
        </Space>
      ),
    },
    {
      title: "Payment",
      key: "paid",
      width: 130,
      render: (_, e) =>
        e.paymentStatus === "UNPAID" ? (
          <Space orientation="vertical" size={4}>
            <Tag color="red">Not paid</Tag>
            {e.status === "ACTIVE" ? <Button size="small" onClick={() => setPaying(e)}>Mark paid</Button> : null}
          </Space>
        ) : (
          <Space orientation="vertical" size={0}>
            <Tag color={e.paidVia === "BANK" ? "blue" : "gold"}>{e.paidVia === "BANK" ? "Bank" : "Cash"}</Tag>
            {e.onCredit && e.paidOn ? <Text type="secondary" style={{ fontSize: 12 }}>paid {day(e.paidOn)}</Text> : null}
            {e.paymentRef ? <Text type="secondary" style={{ fontSize: 12 }}>{e.paymentRef}</Text> : null}
          </Space>
        ),
    },
    { title: "Bill", key: "bill", width: 70, render: (_, e) => <Bill url={e.receiptUrl} /> },
    { title: "Zoho Books", key: "zoho", width: 120, render: (_, e) => <ZohoTag e={e} /> },
    {
      title: "",
      key: "act",
      width: 90,
      render: (_, e) =>
        e.status === "ACTIVE" ? (
          <Space size={4}>
            <Tooltip title="Edit"><Button size="small" icon={<EditOutlined />} onClick={() => setEditing(e)} /></Tooltip>
            <Tooltip title="Delete"><Button size="small" danger icon={<DeleteOutlined />} onClick={() => setRemoving(e)} /></Tooltip>
          </Space>
        ) : null,
    },
  ];

  const top = data?.byCategory.slice(0, 2) ?? [];

  return (
    <Space orientation="vertical" size={16} style={{ width: "100%" }}>
      <Alert
        type="info"
        showIcon
        title="Rent, bills, ads, fees, bulk material - anything the company pays itself. Each entry goes to Zoho Books on its own within about 15 minutes, so do not enter these in Zoho any more."
      />
      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small"><Statistic title={deleted ? "Deleted in this view" : "Total in this view"} prefix="₹" precision={2} value={data?.totalAmount ?? 0} /></Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title={`Owed to vendors (${data?.unpaid.count ?? 0} bills)`}
              prefix="₹"
              precision={2}
              value={data?.unpaid.amount ?? 0}
              styles={{ content: { color: data?.unpaid.amount ? "var(--jf-danger)" : undefined } }}
            />
          </Card>
        </Col>
        {top.map((c) => (
          <Col xs={12} md={6} key={c.category}>
            <Card size="small"><Statistic title={`${c.label} (${c.count})`} prefix="₹" precision={2} value={c.amount} /></Card>
          </Col>
        ))}
      </Row>
      <Card styles={{ body: { padding: 16 } }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
          <Space wrap>
            <RangePicker
              value={range}
              format="D MMM YYYY"
              onChange={(v) => { setRange(v && v[0] && v[1] ? [v[0], v[1]] : null); setPage(1); }}
            />
            <Select
              allowClear
              placeholder="All cities"
              style={{ width: 140 }}
              value={cityId}
              onChange={(v) => { setCityId(v); setPage(1); }}
              options={meta?.cities.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              allowClear
              placeholder="All categories"
              style={{ width: 210 }}
              value={category}
              onChange={(v) => { setCategory(v); setPage(1); }}
              options={meta?.categories.map((c) => ({ value: c.key, label: c.label }))}
            />
            <Input.Search
              allowClear
              placeholder="Vendor, bill no., note"
              style={{ width: 220 }}
              onSearch={(v) => { setSearch(v.trim()); setPage(1); }}
            />
            <Space size={6}>
              <Switch size="small" checked={unpaidOnly} onChange={(v) => { setUnpaidOnly(v); setPage(1); }} />
              <Text type="secondary">Not paid only</Text>
            </Space>
            <Space size={6}>
              <Switch size="small" checked={deleted} onChange={(v) => { setDeleted(v); setPage(1); }} />
              <Text type="secondary">Deleted</Text>
            </Space>
          </Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing("new")} disabled={!meta}>
            Add company expense
          </Button>
        </div>
        <DataTable<CompanyExpense>
          rowKey="id"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={isLoading}
          locale={{ emptyText: <Empty description={deleted ? "Nothing deleted in this view." : "No company expenses in this view yet."} /> }}
          pagination={{ current: page, pageSize: 20, total: data?.total ?? 0, onChange: setPage, showSizeChanger: false }}
        />
      </Card>

      {meta && editing ? (
        <CompanyExpenseDrawer meta={meta} expense={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : null}

      {paying ? <MarkPaidModal expense={paying} onClose={() => setPaying(null)} /> : null}

      <Modal
        open={!!removing}
        title="Delete this expense?"
        okText="Delete"
        okButtonProps={{ danger: true, disabled: !reason.trim(), loading: remove.isPending }}
        onOk={() => remove.mutate()}
        onCancel={() => { setRemoving(null); setReason(""); }}
        destroyOnHidden
      >
        {removing ? (
          <Space orientation="vertical" style={{ width: "100%" }}>
            <Text>
              {removing.categoryLabel} · {removing.vendorName} · {rupees(removing.amount)} on {day(removing.expenseDate)}
            </Text>
            <Text type="secondary">It stays here as deleted, with your reason, and is removed from Zoho Books.</Text>
            <Input.TextArea rows={3} maxLength={300} showCount placeholder="Why is it being deleted?" value={reason} onChange={(e) => setReason(e.target.value)} />
          </Space>
        ) : null}
      </Modal>
    </Space>
  );
}

function CompanyHint({ e, meta }: { e: CompanyExpense; meta?: CompanyExpenseMeta }) {
  const hint = companyCategoryHint(e.category, e.note, e.vendorName);
  if (!hint) return null;
  const target = hint.suggest ? meta?.categories.find((c) => c.key === hint.suggest)?.label ?? hint.suggest : null;
  return (
    <Text type="danger" style={{ fontSize: 12, maxWidth: 300 }}>
      {target ? `Should be "${target}" - edit to change. ` : "Check this: "}
      {hint.message}
    </Text>
  );
}

function Bill({ url }: { url: string | null }) {
  if (!url) return <Text type="secondary">—</Text>;
  if (url.toLowerCase().endsWith(".pdf")) {
    return <a href={url} target="_blank" rel="noreferrer"><FilePdfOutlined /> PDF</a>;
  }
  return <Image src={url} width={40} height={40} style={{ objectFit: "cover", borderRadius: 6 }} alt="Bill" />;
}

function ZohoTag({ e }: { e: CompanyExpense }) {
  if (e.status === "DELETED") {
    return e.zoho.status === "REVERSED" ? <Tag>Removed</Tag> : e.zoho.status === "SYNCED" ? <Tag color="orange">Removing…</Tag> : <Tag>Not sent</Tag>;
  }
  if (e.zoho.status === "SYNCED") {
    return <Tag color="green" icon={<CloudSyncOutlined />}>{e.onCredit ? "Bill in Zoho" : "In Zoho"}</Tag>;
  }
  if (e.zoho.status === "FAILED") {
    return <Tooltip title={e.zoho.error ?? "Zoho refused it"}><Tag color="red">Failed</Tag></Tooltip>;
  }
  return <Tooltip title="Goes to Zoho Books within about 15 minutes"><Tag color="default">Waiting</Tag></Tooltip>;
}

function MarkPaidModal({ expense, onClose }: { expense: CompanyExpense; onClose: () => void }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<{ paidOn: Dayjs; paidVia: "BANK" | "CASH"; paymentRef?: string }>();
  const save = useMutation({
    mutationFn: (v: { paidOn: Dayjs; paidVia: "BANK" | "CASH"; paymentRef?: string }) =>
      markCompanyExpensePaid(expense.id, { paidOn: v.paidOn.format("YYYY-MM-DD"), paidVia: v.paidVia, paymentRef: v.paymentRef?.trim() || undefined }),
    onSuccess: () => {
      void message.success("Marked paid. The payment goes to Zoho Books against the bill.");
      void qc.invalidateQueries({ queryKey: ["expenses", "company"] });
      onClose();
    },
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not mark it paid.")),
  });
  return (
    <Modal open title="Mark paid" okText="Mark paid" confirmLoading={save.isPending} onOk={() => form.submit()} onCancel={onClose} destroyOnHidden>
      <Text>
        {expense.vendorName} · {rupees(expense.amount)} · bill of {day(expense.expenseDate)}
      </Text>
      <Form form={form} layout="vertical" style={{ marginTop: 12 }} initialValues={{ paidOn: dayjs(), paidVia: "BANK" }} onFinish={(v) => save.mutate(v)}>
        <Form.Item name="paidOn" label="Paid on" rules={[{ required: true, message: "Choose the date" }]}>
          <DatePicker style={{ width: "100%" }} format="D MMM YYYY" allowClear={false} disabledDate={(d) => d.isAfter(dayjs(), "day")} />
        </Form.Item>
        <Form.Item name="paidVia" label="Paid from" rules={[{ required: true }]}>
          <Radio.Group optionType="button" options={[{ value: "BANK", label: "Bank / UPI" }, { value: "CASH", label: "Cash" }]} />
        </Form.Item>
        <Form.Item name="paymentRef" label="UTR / payment ref">
          <Input maxLength={100} placeholder="Optional" />
        </Form.Item>
      </Form>
    </Modal>
  );
}

interface FormValues {
  expenseDate: Dayjs;
  cityId: number;
  category: string;
  vendorName: string;
  billNumber?: string;
  amount: number;
  hasGst: boolean;
  vendorGstin?: string;
  gstRate?: number;
  hsnSac?: string;
  paymentStatus: "PAID" | "UNPAID";
  paidVia?: "BANK" | "CASH";
  paidOn?: Dayjs;
  paymentRef?: string;
  note?: string;
}

function CompanyExpenseDrawer({ meta, expense, onClose }: { meta: CompanyExpenseMeta; expense: CompanyExpense | null; onClose: () => void }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<FormValues>();
  const [files, setFiles] = useState<UploadFile[]>([]);
  const [removeBill, setRemoveBill] = useState(false);
  const hasGst = Form.useWatch("hasGst", form);
  const amount = Form.useWatch("amount", form);
  const gstRate = Form.useWatch("gstRate", form);
  const category = Form.useWatch("category", form);
  const paymentStatus = Form.useWatch("paymentStatus", form);
  const note = Form.useWatch("note", form);
  const vendorName = Form.useWatch("vendorName", form);
  const hint = companyCategoryHint(category, note, vendorName);
  const hintTarget = hint?.suggest ? meta.categories.find((c) => c.key === hint.suggest) : undefined;
  const currentLabel = meta.categories.find((c) => c.key === category)?.label ?? category;
  const gstin = Form.useWatch("vendorGstin", form);
  const cityId = Form.useWatch("cityId", form);
  const branchState = meta.cities.find((c) => c.id === cityId)?.stateCode ?? null;
  const vendorState = gstin && gstin.length >= 2 ? GST_STATE[gstin.slice(0, 2)] : undefined;
  const otherBranch = vendorState ? meta.cities.find((c) => c.stateCode === vendorState.code) : undefined;
  const crossState = !!(hasGst && gstin && GSTIN.test(gstin) && branchState && (!vendorState || vendorState.code !== branchState));
  const gst = hasGst && amount && gstRate ? Math.round((amount - amount / (1 + gstRate / 100)) * 100) / 100 : 0;

  const save = useMutation({
    mutationFn: (v: FormValues) => {
      const payload = {
        expenseDate: v.expenseDate.format("YYYY-MM-DD"),
        cityId: v.cityId,
        category: v.category,
        vendorName: v.vendorName.trim(),
        vendorGstin: v.hasGst ? v.vendorGstin?.trim().toUpperCase() : undefined,
        billNumber: v.billNumber?.trim() || undefined,
        amount: v.amount,
        gstRate: v.hasGst ? v.gstRate ?? 0 : 0,
        hsnSac: v.hsnSac?.replace(/\s/g, "") || undefined,
        paymentStatus: v.paymentStatus,
        paidVia: v.paymentStatus === "PAID" ? v.paidVia : undefined,
        paidOn: v.paymentStatus === "PAID" ? (v.paidOn ?? v.expenseDate).format("YYYY-MM-DD") : undefined,
        paymentRef: v.paymentStatus === "PAID" ? v.paymentRef?.trim() || undefined : undefined,
        note: v.note?.trim() || undefined,
        bill: (files[0]?.originFileObj as File | undefined) ?? null,
        removeBill: !files.length && removeBill,
      };
      return expense ? updateCompanyExpense(expense.id, payload) : createCompanyExpense(payload);
    },
    onSuccess: () => {
      void message.success(expense ? "Updated. Zoho Books will be updated too." : "Saved. It will go to Zoho Books within about 15 minutes.");
      void qc.invalidateQueries({ queryKey: ["expenses", "company"] });
      onClose();
    },
    onError: (err) => void message.error(expenseErrorMessage(err, "Could not save the expense.")),
  });

  return (
    <Drawer
      open
      onClose={onClose}
      title={expense ? "Edit company expense" : "Add company expense"}
      size={500}
      destroyOnHidden
      extra={<Button type="primary" loading={save.isPending} onClick={() => form.submit()}>Save</Button>}
    >
      <Form<FormValues>
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={
          expense
            ? {
                expenseDate: dayjs(expense.expenseDate),
                cityId: expense.city.id,
                category: expense.category,
                vendorName: expense.vendorName,
                billNumber: expense.billNumber ?? undefined,
                amount: expense.amount,
                hasGst: expense.gstRate > 0,
                vendorGstin: expense.vendorGstin ?? undefined,
                gstRate: expense.gstRate > 0 ? expense.gstRate : 18,
                hsnSac: expense.hsnSac ?? undefined,
                paymentStatus: expense.paymentStatus,
                paidVia: expense.paidVia ?? "BANK",
                paidOn: expense.paidOn ? dayjs(expense.paidOn) : dayjs(expense.expenseDate),
                paymentRef: expense.paymentRef ?? undefined,
                note: expense.note ?? undefined,
              }
            : { expenseDate: dayjs(), cityId: meta.defaultCityId ?? undefined, hasGst: false, gstRate: 18, paymentStatus: "PAID", paidVia: "BANK" }
        }
        onFinish={(v) => save.mutate(v)}
      >
        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="expenseDate" label="Date" rules={[{ required: true, message: "Choose the date" }]}>
              <DatePicker style={{ width: "100%" }} format="D MMM YYYY" allowClear={false} disabledDate={(d) => d.isAfter(dayjs(), "day")} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="cityId" label="Branch" rules={[{ required: true, message: "Choose the branch" }]}>
              <Select options={meta.cities.map((c) => ({ value: c.id, label: c.name }))} />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="category" label="Category" rules={[{ required: true, message: "Choose a category" }]}>
          <Select showSearch={{ optionFilterProp: "label" }} placeholder="What was it for?" options={meta.categories.map((c) => ({ value: c.key, label: c.label }))} />
        </Form.Item>

        <Form.Item name="vendorName" label="Paid to (vendor)" rules={[{ required: true, whitespace: true, message: "Who was paid?" }]}>
          <Input maxLength={150} placeholder="e.g. Sharma Properties, Meta Platforms, BCC Legal" />
        </Form.Item>

        {hint ? (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            title={hintTarget ? `This looks like "${hintTarget.label}", not "${currentLabel}".` : "Check this before saving."}
            description={hint.message}
            action={
              hintTarget ? (
                <Button size="small" danger onClick={() => form.setFieldValue("category", hintTarget.key)}>
                  Change to {hintTarget.label}
                </Button>
              ) : undefined
            }
          />
        ) : null}

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="amount" label="Amount paid" rules={[{ required: true, message: "Enter the amount" }]} extra={hasGst ? "Including GST" : undefined}>
              <InputNumber prefix="₹" min={1} max={10000000} precision={2} style={{ width: "100%" }} placeholder="0" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="billNumber" label="Bill / invoice no.">
              <Input maxLength={60} placeholder="Optional" />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="hasGst" label="GST bill?" valuePropName="checked" extra="Turn on when the vendor gave a GST bill with their GSTIN, so the GST can be claimed back.">
          <Switch checkedChildren="Yes" unCheckedChildren="No" />
        </Form.Item>
        {hasGst ? (
          <Row gutter={12}>
            <Col span={14}>
              <Form.Item
                name="vendorGstin"
                label="Vendor GSTIN"
                normalize={(v: string) => v?.toUpperCase().replace(/\s/g, "")}
                rules={[
                  { required: true, message: "Enter the GSTIN from the bill" },
                  { pattern: GSTIN, message: "15 characters, like 10ABCDE1234F1Z5" },
                ]}
              >
                <Input maxLength={15} placeholder="10ABCDE1234F1Z5" />
              </Form.Item>
            </Col>
            <Col span={10}>
              <Form.Item name="gstRate" label="GST rate" rules={[{ required: true, message: "Choose the rate" }]} extra={gst ? `GST in this: ${rupees(gst)}` : undefined}>
                <Select options={meta.gstRates.filter((r) => r > 0).map((r) => ({ value: r, label: `${r}%` }))} />
              </Form.Item>
            </Col>
          </Row>
        ) : null}

        {crossState ? (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            title={
              vendorState
                ? `The vendor is in ${vendorState.name}, the branch is in ${STATE_NAME[branchState!] ?? branchState}, so this is booked with IGST.`
                : `The vendor is outside ${STATE_NAME[branchState!] ?? branchState}, so this is booked with IGST.`
            }
            description={
              otherBranch
                ? `If the bill shows CGST + SGST, it is made out to the company’s ${vendorState!.name} GSTIN: choose ${otherBranch.name} as the branch. Choose the branch whose GSTIN is printed on the bill.`
                : "If the bill shows CGST + SGST instead, check the company GSTIN printed on it and choose that branch."
            }
          />
        ) : null}

        <Form.Item
          name="hsnSac"
          label="HSN / SAC code"
          normalize={(v: string) => v?.replace(/[^\d]/g, "")}
          rules={[{ pattern: /^\d{4,8}$/, message: "4 to 8 digits, as on the bill" }]}
          extra="From the bill, if printed. Helps the CA file GST."
        >
          <Input maxLength={8} placeholder="Optional, e.g. 85081900" style={{ maxWidth: 220 }} />
        </Form.Item>

        <Form.Item name="paymentStatus" label="Payment">
          <Radio.Group
            optionType="button"
            options={[
              { value: "PAID", label: "Paid" },
              { value: "UNPAID", label: "Not paid yet" },
            ]}
          />
        </Form.Item>
        {paymentStatus === "UNPAID" ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            title="Goes to Zoho as a bill: the cost and GST count from the bill date, and the vendor shows as owed. Press Mark paid in the list when you pay."
          />
        ) : (
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="paidVia" label="Paid from" rules={[{ required: true, message: "Bank or cash?" }]}>
                <Radio.Group optionType="button" options={[{ value: "BANK", label: "Bank" }, { value: "CASH", label: "Cash" }]} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="paidOn" label="Paid on">
                <DatePicker style={{ width: "100%" }} format="D MMM YYYY" disabledDate={(d) => d.isAfter(dayjs(), "day")} placeholder="Bill date" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="paymentRef" label="UTR / ref">
                <Input maxLength={100} placeholder="Optional" />
              </Form.Item>
            </Col>
          </Row>
        )}

        <Form.Item
          name="note"
          label="Note"
          rules={category === "MISCELLANEOUS" ? [{ required: true, whitespace: true, message: "Say what it was for" }] : []}
        >
          <Input.TextArea rows={2} maxLength={500} showCount placeholder={category === "MISCELLANEOUS" ? "What was it for?" : "Optional, e.g. rent for November"} />
        </Form.Item>

        <Form.Item label="Bill" extra="A photo or PDF of the bill, up to 10 MB. It is attached in Zoho Books too.">
          {expense?.receiptUrl && !files.length && !removeBill ? (
            <Space style={{ marginBottom: 8 }}>
              <Bill url={expense.receiptUrl} />
              <Button size="small" onClick={() => setRemoveBill(true)}>Remove</Button>
            </Space>
          ) : null}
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
            <Button icon={<UploadOutlined />}>{expense?.receiptUrl ? "Replace bill" : "Attach bill"}</Button>
          </Upload>
        </Form.Item>
      </Form>
    </Drawer>
  );
}
