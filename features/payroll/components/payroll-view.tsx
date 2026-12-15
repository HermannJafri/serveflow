"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import {
  App, Avatar, Button, Card, Col, DatePicker, Divider, Empty, Form, Input,
  InputNumber, List, Modal, Popconfirm, Row, Segmented, Select, Space, Spin, Statistic,
  Tabs, Tag, Typography, type TableProps,
} from "antd";
import {
  DeleteOutlined, DollarOutlined, DownloadOutlined, EditOutlined, FileTextOutlined,
  MinusCircleOutlined, PercentageOutlined, PlusCircleOutlined, PlusOutlined, SaveOutlined,
  TeamOutlined, UserOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs, { type Dayjs } from "dayjs";
import {
  createComponent, deleteComponent, downloadPayslipPdf, generatePayslip,
  listComponents, listPayrollEmployees, listPayrollHeroes, listPayslips,
  previewPayslip, setHeroEarningsConfig, setSalary,
  type HeroEarningsType, type PayrollComponent, type PayrollComponentType, type PayrollSubjectRow,
  type PayrollSubjectType, type PayslipPreview,
} from "../services/payroll-service";
import { listActiveHubs } from "@/features/master/services/master-service";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { HeroPayslipPanel } from "@/features/heroes/components/hero-payslip-panel";
import { PayslipViewModal } from "./payslip-view-modal";
import { MonthSummaryTab } from "./month-summary-tab";

const { Title, Text } = Typography;

export function PayrollView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  // The tab somebody asked for, which is not always the tab they get: a person
  // without the Employees right lands here on Employees and has to be moved.
  const [requestedTab, setRequestedTab] = useState<PayrollSubjectType>("EMPLOYEE");

  // Remembered with the tab it was made on, so a selection cannot survive into
  // a tab it does not belong to and show an employee under Heroes.
  const [selection, setSelection] = useState<
    { tab: PayrollSubjectType; row: PayrollSubjectRow } | null
  >(null);

  const emptyTabs: { key: string; label: React.ReactNode; children: React.ReactNode }[] = [];
  const allowedKeys = useAllowedTabs(
    "/hra/payroll#payroll",
    [{ key: "EMPLOYEE" }, { key: "HERO" }],
  ).map((item) => item.key);

  // Worked out while rendering rather than corrected afterwards. This used to
  // be an effect that noticed the wrong tab and set state to fix it, which is
  // a render spent showing something nobody is allowed to see, and a second
  // one to take it back.
  const tab: PayrollSubjectType =
    (allowedKeys.includes(requestedTab)
      ? requestedTab
      : (allowedKeys[0] as PayrollSubjectType | undefined)) ?? requestedTab;

  const selected = selection && selection.tab === tab ? selection.row : null;
  const onSelect = (row: PayrollSubjectRow | null) =>
    setSelection(row ? { tab, row } : null);

  const tabItems = [
    { key: "EMPLOYEE", label: <span><UserOutlined /> Employees</span>, children: <SubjectTab type="EMPLOYEE" selected={selected} onSelect={onSelect} /> },
    { key: "HERO",     label: <span><TeamOutlined /> Heroes</span>,    children: <SubjectTab type="HERO" selected={selected} onSelect={onSelect} /> },
  ].filter((item) => allowedKeys.includes(item.key));
  const allowedTabs = tabItems.length > 0 ? tabItems : emptyTabs;

  return (
    <div>
      {!hideHeader && (
        <>
          <Title level={3} style={{ marginBottom: 8 }}><DollarOutlined /> Payroll</Title>
          <Text type="secondary">Manage monthly salaries, allowances &amp; deductions, and generate payslips.</Text>
        </>
      )}

      {/* What the month comes to, above the people it is made of.
          Salaries are set one person at a time and payslips generated one at a
          time, so the only way to know a month's wage bill was to open
          everybody and add it up. It sits above the tabs rather than beside
          them because it is not a third kind of person — it is both of them,
          totalled, and it needs no permission the tabs below do not. */}
      {allowedTabs.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <MonthSummaryTab />
        </div>
      )}

      {allowedTabs.length > 0 ? (
        <Tabs
          activeKey={tab}
          onChange={(k) => { setRequestedTab(k as PayrollSubjectType); setSelection(null); }}
          style={{ marginTop: 16 }}
          items={allowedTabs}
        />
      ) : (
        <Empty style={{ marginTop: 32 }} description="No payroll tabs allowed" />
      )}
    </div>
  );
}

// ── Per-subject tab: left list of people, right panel for selected ──────

function SubjectTab({ type, selected, onSelect }: {
  type: PayrollSubjectType;
  selected: PayrollSubjectRow | null;
  onSelect: (s: PayrollSubjectRow | null) => void;
}) {
  const { data: subjects = [], isLoading } = useQuery({
    queryKey: ["payroll-subjects", type],
    queryFn:  () => (type === "EMPLOYEE" ? listPayrollEmployees() : listPayrollHeroes()),
  });

  // Hubs carry their city and state, which is how a hub filter can also answer
  // "everyone in Bihar" without the payroll endpoints having to return a state
  // of their own.
  const { data: hubs = [] } = useQuery({ queryKey: ["hubs", "active"], queryFn: () => listActiveHubs() });

  const [search, setSearch] = useState("");
  const [stateId, setStateId] = useState<number | null>(null);
  const [hubId, setHubId] = useState<number | null>(null);

  const stateOptions = Array.from(
    new Map(hubs.map((h) => [h.city.state.id, h.city.state.name])).entries(),
  ).map(([value, label]) => ({ value, label }));

  // Picking a state narrows the hub list, so the two filters cannot contradict
  // each other on screen.
  const hubOptions = hubs
    .filter((h) => stateId == null || h.city.state.id === stateId)
    .map((h) => ({ value: h.id, label: `${h.name} · ${h.city.name}` }));

  const hubStateById = new Map(hubs.map((h) => [h.id, h.city.state.id]));

  const term = search.trim().toLowerCase();
  const filtered = subjects.filter((s) => {
    if (hubId != null && s.hub?.id !== hubId) return false;
    if (stateId != null && (s.hub == null || hubStateById.get(s.hub.id) !== stateId)) return false;
    if (!term) return true;
    // Everything on the row is searchable, because whoever is looking has
    // whichever of these they were given — a name, a number, a staff code.
    return [s.name, s.phone, s.username, s.employeeCode, s.designation, s.department, s.hub?.name]
      .some((field) => field?.toLowerCase().includes(term));
  });

  const noun = type === "EMPLOYEE" ? "employees" : "heroes";

  return (
    <Row gutter={16}>
      <Col xs={24} md={8}>
        <Space.Compact style={{ width: "100%", marginBottom: 8 }}>
          <Input.Search
            allowClear
            placeholder={`Search ${noun}`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </Space.Compact>
        <Space size={8} style={{ width: "100%", marginBottom: 8 }}>
          <Select
            allowClear
            placeholder="All states"
            style={{ width: "50%", minWidth: 120 }}
            value={stateId ?? undefined}
            options={stateOptions}
            onChange={(value) => {
              setStateId(value ?? null);
              // A hub from the old state would filter everything away.
              if (value != null && hubId != null && hubStateById.get(hubId) !== value) setHubId(null);
            }}
          />
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All hubs"
            style={{ width: "50%", minWidth: 120 }}
            value={hubId ?? undefined}
            options={hubOptions}
            onChange={(value) => setHubId(value ?? null)}
          />
        </Space>
        <Card size="small"
              title={filtered.length === subjects.length
                ? `${subjects.length} ${noun}`
                : `${filtered.length} of ${subjects.length} ${noun}`}
              styles={{ body: { padding: 0, maxHeight: "calc(100vh - 320px)", overflowY: "auto" } }}>
          {isLoading ? <div style={{ padding: 40, textAlign: "center" }}><Spin /></div> :
           filtered.length === 0 ? <Empty style={{ padding: 24 }} description={subjects.length ? "No match" : undefined} /> :
            <List
              dataSource={filtered}
              renderItem={(s) => (
                <List.Item
                  onClick={() => onSelect(s)}
                  style={{
                    padding: "10px 14px", cursor: "pointer",
                    background: selected?.id === s.id ? "rgba(128,59,163,0.08)" : undefined,
                    borderLeft: selected?.id === s.id ? "3px solid #803ba3" : "3px solid transparent",
                  }}
                >
                  <List.Item.Meta
                    avatar={<Avatar icon={type === "EMPLOYEE" ? <UserOutlined /> : <TeamOutlined />} />}
                    title={<Text strong style={{ fontSize: 13 }}>{s.name ?? "—"}</Text>}
                    description={
                      <Space size={6}>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {type === "EMPLOYEE" ? s.employeeCode ?? s.username : s.phone}
                        </Text>
                        {s.monthlySalary != null && <Tag color="green">₹{Number(s.monthlySalary).toLocaleString("en-IN")}</Tag>}
                      </Space>
                    }
                  />
                </List.Item>
              )}
            />
          }
        </Card>
      </Col>

      <Col xs={24} md={16}>
        {selected
          ? <SubjectPanel type={type} subject={selected} />
          : <Card><Empty description={`Select a ${type === "EMPLOYEE" ? "an employee" : "a hero"} from the list`} /></Card>}
      </Col>
    </Row>
  );
}

// ── Right panel: salary + components + payslip generator + history ─────

function SubjectPanel({ type, subject }: { type: PayrollSubjectType; subject: PayrollSubjectRow }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [salaryEdit, setSalaryEdit] = useState(false);
  const [salaryVal, setSalaryVal] = useState<number | null>(subject.monthlySalary ?? null);
  const [commissionEdit, setCommissionEdit] = useState(false);
  const [commissionVal, setCommissionVal] = useState<number | null>(subject.commissionPercentage ?? null);
  const [compModalOpen, setCompModalOpen] = useState(false);
  const isCommission = type === "HERO" && subject.earningsType === "COMMISSION";

  const setSalMut = useMutation({
    mutationFn: (val: number) => setSalary(type, subject.id, val),
    onSuccess: () => {
      void message.success("Salary updated");
      setSalaryEdit(false);
      void qc.invalidateQueries({ queryKey: ["payroll-subjects", type] });
    },
    onError: () => void message.error("Failed to update salary"),
  });

  const setEarningsMut = useMutation({
    mutationFn: ({ earningsType, commissionPercentage }: { earningsType: HeroEarningsType; commissionPercentage?: number | null }) =>
      setHeroEarningsConfig(subject.id, earningsType, commissionPercentage),
    onSuccess: () => {
      void message.success("Earnings type updated");
      setCommissionEdit(false);
      void qc.invalidateQueries({ queryKey: ["payroll-subjects", type] });
      void qc.invalidateQueries({ queryKey: ["payslip-preview", type, subject.id] });
    },
    onError: () => void message.error("Failed to update earnings type"),
  });

  const { data: components = [] } = useQuery({
    queryKey: ["payroll-components", type, subject.id],
    queryFn:  () => listComponents(type, subject.id),
  });

  const allowances = components.filter((c) => c.type === "ALLOWANCE");
  const deductions = components.filter((c) => c.type === "DEDUCTION");

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      {/* Header card */}
      <Card>
        <Row align="middle" gutter={16}>
          <Col><Avatar size={48} icon={type === "EMPLOYEE" ? <UserOutlined /> : <TeamOutlined />} /></Col>
          <Col flex={1}>
            <Title level={5} style={{ margin: 0 }}>{subject.name ?? "—"}</Title>
            <Text type="secondary" style={{ fontSize: 12 }}>
              {type === "EMPLOYEE"
                ? `${subject.employeeCode ?? subject.username ?? "—"} · ${subject.designation ?? subject.role ?? "—"}`
                : `${subject.phone ?? "—"} · ${subject.referralCode ?? "—"}`}
            </Text>
            {type === "HERO" && (
              <div style={{ marginTop: 8 }}>
                <Segmented
                  size="small"
                  value={isCommission ? "COMMISSION" : "SALARY"}
                  options={[
                    { label: "Salary-Based", value: "SALARY" },
                    { label: "Commission-Based", value: "COMMISSION" },
                  ]}
                  onChange={(val) => {
                    if (val === "SALARY") {
                      setEarningsMut.mutate({ earningsType: "SALARY" });
                    } else {
                      setCommissionEdit(true);
                    }
                  }}
                />
              </div>
            )}
          </Col>
          <Col>
            {isCommission || commissionEdit ? (
              commissionEdit ? (
                <Space>
                  <InputNumber
                    suffix="%"
                    min={0.01}
                    max={100}
                    step={0.5}
                    value={commissionVal}
                    onChange={(v) => setCommissionVal(typeof v === "number" ? v : null)}
                    style={{ width: 140 }}
                    placeholder="e.g. 15"
                  />
                  <Button type="primary" icon={<SaveOutlined />} loading={setEarningsMut.isPending}
                    onClick={() => commissionVal != null && commissionVal > 0 &&
                      setEarningsMut.mutate({ earningsType: "COMMISSION", commissionPercentage: commissionVal })}>
                    Save
                  </Button>
                  <Button onClick={() => { setCommissionEdit(false); setCommissionVal(subject.commissionPercentage ?? null); }}>Cancel</Button>
                </Space>
              ) : (
                <Statistic
                  title="Commission Rate"
                  value={subject.commissionPercentage ?? 0}
                  suffix="%"
                  valueStyle={{ fontSize: 18 }}
                  prefix={<Button type="link" icon={<EditOutlined />} onClick={() => setCommissionEdit(true)} />}
                />
              )
            ) : salaryEdit ? (
              <Space>
                <InputNumber
                  prefix="₹"
                  min={0}
                  value={salaryVal}
                  onChange={(v) => setSalaryVal(typeof v === "number" ? v : null)}
                  style={{ width: 160 }}
                />
                <Button type="primary" icon={<SaveOutlined />} loading={setSalMut.isPending}
                  onClick={() => salaryVal != null && setSalMut.mutate(salaryVal)}>Save</Button>
                <Button onClick={() => { setSalaryEdit(false); setSalaryVal(subject.monthlySalary ?? null); }}>Cancel</Button>
              </Space>
            ) : (
              <Statistic
                title="Monthly Salary"
                value={subject.monthlySalary ?? 0}
                prefix="₹"
                valueStyle={{ fontSize: 18 }}
                suffix={<Button type="link" icon={<EditOutlined />} onClick={() => setSalaryEdit(true)} />}
              />
            )}
          </Col>
        </Row>
      </Card>

      {/* Components */}
      <Card title={<span>Allowances &amp; Deductions</span>}
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setCompModalOpen(true)}>Add</Button>}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Title level={5} style={{ marginTop: 0, color: "var(--jf-success)" }}>
              <PlusCircleOutlined /> Allowances
            </Title>
            {allowances.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="None" /> : (
              <ComponentList items={allowances} type={type} subjectId={subject.id} />
            )}
          </Col>
          <Col xs={24} md={12}>
            <Title level={5} style={{ marginTop: 0, color: "var(--jf-danger)" }}>
              <MinusCircleOutlined /> Deductions
            </Title>
            {deductions.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="None" /> : (
              <ComponentList items={deductions} type={type} subjectId={subject.id} />
            )}
          </Col>
        </Row>
      </Card>

      {/* Payslip generator */}
      <PayslipPanel type={type} subject={subject} />

      {type === "HERO" && (
        <HeroPayslipPanel heroId={subject.id} heroName={subject.name} />
      )}

      <ComponentModal
        open={compModalOpen}
        onClose={() => setCompModalOpen(false)}
        type={type}
        subjectId={subject.id}
      />
    </Space>
  );
}

function ComponentList({ items, type, subjectId }: { items: PayrollComponent[]; type: PayrollSubjectType; subjectId: number }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const delMut = useMutation({
    mutationFn: (id: number) => deleteComponent(id),
    onSuccess: () => {
      void message.success("Removed");
      void qc.invalidateQueries({ queryKey: ["payroll-components", type, subjectId] });
    },
  });
  return (
    <List
      size="small"
      dataSource={items}
      renderItem={(c) => (
        <List.Item
          actions={[
            <Popconfirm key="del" title="Remove this component?" onConfirm={() => delMut.mutate(c.id)}>
              <Button type="link" danger icon={<DeleteOutlined />} />
            </Popconfirm>,
          ]}
        >
          <List.Item.Meta
            title={<Space><Text strong>{c.name}</Text>{!c.isRecurring && <Tag>one-time</Tag>}</Space>}
            description={c.notes}
          />
          <Text strong style={{ color: c.type === "ALLOWANCE" ? "#16a34a" : "#dc2626" }}>
            {c.type === "ALLOWANCE" ? "+" : "−"}₹{Number(c.amount).toLocaleString("en-IN")}
          </Text>
        </List.Item>
      )}
    />
  );
}

function ComponentModal({ open, onClose, type, subjectId }: {
  open: boolean; onClose: () => void; type: PayrollSubjectType; subjectId: number;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm();
  const mut = useMutation({
    mutationFn: (vals: { name: string; type: PayrollComponentType; amount: number; isRecurring?: boolean; notes?: string }) =>
      createComponent(type, subjectId, vals),
    onSuccess: () => {
      void message.success("Component added");
      form.resetFields();
      onClose();
      void qc.invalidateQueries({ queryKey: ["payroll-components", type, subjectId] });
    },
    onError: () => void message.error("Failed to add"),
  });
  return (
    <Modal title="Add Allowance / Deduction" open={open} onCancel={onClose} footer={null} destroyOnHidden>
      <Form form={form} layout="vertical" initialValues={{ type: "ALLOWANCE", isRecurring: true }} onFinish={(v) => mut.mutate(v)}>
        <Form.Item name="name" label="Name" rules={[{ required: true }]}>
          <Input placeholder="e.g. HRA, Transport, Loan Repayment" />
        </Form.Item>
        <Form.Item name="type" label="Type" rules={[{ required: true }]}>
          <Select
            options={[
              { value: "ALLOWANCE", label: <span style={{ color: "var(--jf-success)" }}><PlusCircleOutlined /> Allowance (added to salary)</span> },
              { value: "DEDUCTION", label: <span style={{ color: "var(--jf-danger)" }}><MinusCircleOutlined /> Deduction (subtracted from salary)</span> },
            ]}
          />
        </Form.Item>
        <Form.Item name="amount" label="Amount (₹)" rules={[{ required: true }]}>
          <InputNumber min={0} style={{ width: "100%" }} prefix="₹" />
        </Form.Item>
        <Form.Item name="isRecurring" label="Apply every month" valuePropName="checked">
          <Select options={[{ value: true, label: "Yes — recurring" }, { value: false, label: "No — one-time only" }]} />
        </Form.Item>
        <Form.Item name="notes" label="Notes (optional)">
          <Input.TextArea rows={2} placeholder="Internal note" />
        </Form.Item>
        <Form.Item style={{ marginBottom: 0 }}>
          <Button type="primary" htmlType="submit" loading={mut.isPending} block>Save</Button>
        </Form.Item>
      </Form>
    </Modal>
  );
}

// ── Payslip generator + history ───────────────────────────────────────

function PayslipPanel({ type, subject }: { type: PayrollSubjectType; subject: PayrollSubjectRow }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [picked, setPicked] = useState<Dayjs>(dayjs().startOf("month"));
  const [viewingId, setViewingId] = useState<number | null>(null);
  const month = picked.month() + 1;
  const year  = picked.year();

  const { data: preview, isLoading: previewLoading } = useQuery({
    queryKey: ["payslip-preview", type, subject.id, month, year],
    queryFn:  () => previewPayslip(type, subject.id, month, year),
  });

  const { data: history = [] } = useQuery({
    queryKey: ["payslip-history", type, subject.id],
    queryFn:  () => listPayslips({ subjectType: type, subjectId: subject.id }),
  });

  const genMut = useMutation({
    mutationFn: () => generatePayslip(type, subject.id, month, year),
    onSuccess: () => {
      void message.success("Payslip generated");
      void qc.invalidateQueries({ queryKey: ["payslip-history", type, subject.id] });
    },
    onError: () => void message.error("Failed to generate"),
  });

  const histCols: TableProps<typeof history[number]>["columns"] = [
    { title: "Month", render: (_, r) => `${dayjs().month(r.month - 1).format("MMM")} ${r.year}` },
    { title: "Basic",      dataIndex: "basicSalary",     render: (v: number) => `₹${Number(v).toLocaleString("en-IN")}` },
    { title: "Allowances", dataIndex: "allowancesTotal", render: (v: number) => `₹${Number(v).toLocaleString("en-IN")}` },
    { title: "Deductions", dataIndex: "deductionsTotal", render: (v: number) => `₹${Number(v).toLocaleString("en-IN")}` },
    { title: "Net",        dataIndex: "netSalary",       render: (v: number) => <Text strong>₹{Number(v).toLocaleString("en-IN")}</Text> },
    { title: "Att.",       render: (_, r) => `${r.presentDays}/${r.workingDays}` },
    { title: "", render: (_, r) => <PrintPayslipButton id={r.id} onView={setViewingId} /> },
  ];

  return (
    <Card title={<><FileTextOutlined /> Payslip</>}
      extra={
        <Space>
          <DatePicker picker="month" value={picked} onChange={(v) => v && setPicked(v)} allowClear={false} />
          <Button type="primary" loading={genMut.isPending} onClick={() => genMut.mutate()}>
            Generate Payslip
          </Button>
        </Space>
      }>
      {previewLoading || !preview ? <Spin /> : <PreviewBox preview={preview} />}
      <Divider />
      <Title level={5}>Payslip History</Title>
      {history.length === 0 ? <Empty /> : (
        <DataTable size="small" rowKey="id" columns={histCols} dataSource={history} pagination={{ pageSize: 6 }} />
      )}
      <PayslipViewModal id={viewingId} onClose={() => setViewingId(null)} />
    </Card>
  );
}

function PreviewBox({ preview }: { preview: PayslipPreview }) {
  const isCommission = !!preview.isCommissionHero;
  return (
    <Row gutter={16}>
      <Col xs={24} md={12}>
        <Card size="small" type="inner" title={`${dayjs().month(preview.month - 1).format("MMMM")} ${preview.year} — Preview`}>
          <Row gutter={16}>
            <Col span={12}><Statistic title={isCommission ? "Tracked Days (info only)" : "Salary Base Days"} value={preview.workingDays} /></Col>
            <Col span={12}><Statistic title="Present Days" value={preview.presentDays} precision={preview.presentDays % 1 ? 1 : 0} /></Col>
          </Row>
          <Row gutter={16} style={{ marginTop: 8 }}>
            <Col span={8}><Statistic title="Full" value={preview.fullDays ?? preview.presentDays} /></Col>
            <Col span={8}><Statistic title="Half" value={preview.halfDays ?? 0} /></Col>
            <Col span={8}><Statistic title="LOP" value={preview.lopDays ?? 0} precision={(preview.lopDays ?? 0) % 1 ? 1 : 0} /></Col>
          </Row>
          {isCommission && (
            <Text type="secondary" style={{ fontSize: 11 }}>
              Attendance is tracked for visibility only — it does not affect this hero&apos;s pay.
            </Text>
          )}
          <Divider style={{ margin: "12px 0" }} />
          {isCommission ? (
            <Row gutter={8}>
              <Col span={12}><Text><PercentageOutlined /> Commission Rate</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text>{preview.commissionPercentage ?? 0}%</Text></Col>
              <Col span={12}><Text>Completed Services</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text>{preview.commissionCount ?? 0}</Text></Col>
              <Col span={12}><Text style={{ color: "var(--jf-success)" }}>Commission Earned</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text style={{ color: "var(--jf-success)" }}>₹{Number(preview.salaryEarned ?? preview.basicSalary).toLocaleString("en-IN")}</Text></Col>
              <Col span={12}><Text style={{ color: "var(--jf-success)" }}>+ Allowances</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text style={{ color: "var(--jf-success)" }}>₹{preview.allowancesTotal.toLocaleString("en-IN")}</Text></Col>
              <Col span={12}><Text style={{ color: "var(--jf-danger)" }}>− Deductions</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text style={{ color: "var(--jf-danger)" }}>₹{preview.deductionsTotal.toLocaleString("en-IN")}</Text></Col>
            </Row>
          ) : (
            <Row gutter={8}>
              <Col span={12}><Text>Monthly Salary</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text>₹{preview.basicSalary.toLocaleString("en-IN")}</Text></Col>
              <Col span={12}><Text>Per Day Salary</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text>₹{Number(preview.perDaySalary ?? 0).toLocaleString("en-IN")}</Text></Col>
              <Col span={12}><Text style={{ color: "var(--jf-success)" }}>Earned Salary</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text style={{ color: "var(--jf-success)" }}>₹{Number(preview.salaryEarned ?? preview.basicSalary).toLocaleString("en-IN")}</Text></Col>
              <Col span={12}><Text style={{ color: "var(--jf-success)" }}>+ Allowances</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text style={{ color: "var(--jf-success)" }}>₹{preview.allowancesTotal.toLocaleString("en-IN")}</Text></Col>
              <Col span={12}><Text style={{ color: "var(--jf-danger)" }}>− Deductions</Text></Col>
              <Col span={12} style={{ textAlign: "right" }}><Text style={{ color: "var(--jf-danger)" }}>₹{preview.deductionsTotal.toLocaleString("en-IN")}</Text></Col>
              {preview.attendanceAdjustment > 0 && (
                <>
                  <Col span={12}><Text style={{ color: "var(--jf-danger)" }}>− Attendance loss</Text></Col>
                  <Col span={12} style={{ textAlign: "right" }}><Text style={{ color: "var(--jf-danger)" }}>₹{preview.attendanceAdjustment.toLocaleString("en-IN")}</Text></Col>
                </>
              )}
            </Row>
          )}
          <Divider style={{ margin: "12px 0" }} />
          <Row>
            <Col span={12}><Title level={5} style={{ margin: 0 }}>Net Salary</Title></Col>
            <Col span={12} style={{ textAlign: "right" }}>
              <Title level={4} style={{ margin: 0, color: "var(--jf-primary-text)" }}>
                ₹{preview.netSalary.toLocaleString("en-IN")}
              </Title>
            </Col>
          </Row>
        </Card>
      </Col>
      <Col xs={24} md={12}>
        <Card size="small" type="inner" title="Component breakdown">
          {preview.components.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No allowances or deductions" /> : (
            <List
              size="small"
              dataSource={preview.components}
              renderItem={(c) => (
                <List.Item>
                  <Text>{c.name}</Text>
                  <Text strong style={{ color: c.type === "ALLOWANCE" ? "#16a34a" : "#dc2626" }}>
                    {c.type === "ALLOWANCE" ? "+" : "−"}₹{Number(c.amount).toLocaleString("en-IN")}
                  </Text>
                </List.Item>
              )}
            />
          )}
        </Card>
      </Col>
    </Row>
  );
}

function PrintPayslipButton({ id, onView }: { id: number; onView: (id: number) => void }) {
  const { message } = App.useApp();
  const [downloading, setDownloading] = useState(false);

  const download = async () => {
    setDownloading(true);
    try {
      await downloadPayslipPdf(id);
    } catch {
      void message.error("Could not download payslip");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Space size={4}>
      <Button type="link" onClick={() => onView(id)}>
        View
      </Button>
      <Button type="link" icon={<DownloadOutlined />} loading={downloading} onClick={download}>
        PDF
      </Button>
    </Space>
  );
}
