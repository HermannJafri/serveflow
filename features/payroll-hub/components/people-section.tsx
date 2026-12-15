"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Avatar, Button, Card, DatePicker, Drawer, Empty, Form, Input, InputNumber, Popconfirm, Segmented, Select,
  Skeleton, Space, Switch, Tabs, Tag, Timeline, Tooltip, Typography, type TableProps,
} from "antd";
import { BankOutlined, DownloadOutlined, MobileOutlined, PlusOutlined, WalletOutlined, WarningOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  createComponent, deleteComponent, listComponents, listPayslips, type PayrollComponent,
} from "@/features/payroll/services/payroll-service";
import {
  createRevision, deleteRevision, downloadPayslip, listPayrollPeople, listRevisions, listStructures, updatePayProfile,
  type PayGroup, type PayrollConfig, type PayrollPerson,
} from "../services/payroll-hub-service";
import { usePayrollCity } from "./payroll-city";
import { SectionTitle, money, monthLabel } from "./shared";

const { Text } = Typography;

type Filter = "ALL" | "ON" | "OFF" | "NO_PAYEE" | "NO_SALARY";

/** Everyone payroll could pay, with their pay and payroll settings. */
export function PeopleSection({ group, onGroupChange, config }: { group: PayGroup; onGroupChange: (g: PayGroup) => void; config: PayrollConfig | undefined }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);

  const cityId = usePayrollCity();
  const { data = [], isLoading } = useQuery({ queryKey: ["payroll-people", group, cityId], queryFn: () => listPayrollPeople(group, cityId) });

  const toggle = useMutation({
    mutationFn: ({ id, onPayroll }: { id: number; onPayroll: boolean }) => updatePayProfile(group, id, { onPayroll }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["payroll-people", group] });
      void qc.invalidateQueries({ queryKey: ["payroll-overview"] });
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not change this")),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((p) => {
      if (q && ![p.name, p.code, p.hub, p.designation].some((v) => v?.toLowerCase().includes(q))) return false;
      if (filter === "ON") return p.payable;
      if (filter === "OFF") return !p.payable;
      if (filter === "NO_PAYEE") return p.payable && !p.hasBank && !p.hasUpi;
      if (filter === "NO_SALARY") return p.payType === "SALARY" && p.monthlySalary <= 0;
      return true;
    });
  }, [data, filter, search]);

  const counts = {
    on: data.filter((p) => p.payable).length,
    off: data.filter((p) => !p.payable).length,
    noPayee: data.filter((p) => p.payable && !p.hasBank && !p.hasUpi).length,
    noSalary: data.filter((p) => p.payType === "SALARY" && p.monthlySalary <= 0).length,
  };

  const columns: TableProps<PayrollPerson>["columns"] = [
    {
      title: "Person",
      fixed: "left",
      render: (_, p) => (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Avatar src={p.photoUrl ?? undefined} size={34} style={{ background: "var(--jf-primary)" }}>{p.name?.[0]}</Avatar>
          <div>
            <Text strong>{p.name}</Text>
            <div><Text type="secondary" style={{ fontSize: 11.5 }}>{[p.code, p.designation ?? (group === "EMPLOYEE" ? p.role : null), p.hub].filter(Boolean).join(" · ")}</Text></div>
          </div>
        </div>
      ),
    },
    {
      title: "Pay",
      width: 160,
      sorter: (a, b) => a.monthlySalary - b.monthlySalary,
      render: (_, p) => p.payType === "COMMISSION"
        ? <Tag color="gold" style={{ margin: 0 }}>{p.commissionPercentage ?? 0}% commission</Tag>
        : p.monthlySalary > 0 ? <Text strong>{money(p.monthlySalary)}<Text type="secondary"> /mo</Text></Text>
        : <Tag color="warning" style={{ margin: 0 }}>No salary</Tag>,
    },
    { title: "Structure", width: 150, responsive: ["lg" as const], render: (_, p) => p.structureName ?? <Text type="secondary">—</Text> },
    {
      title: "Paid by",
      width: 120,
      render: (_, p) => {
        const missing = p.payoutMethod === "BANK" ? !p.hasBank : p.payoutMethod === "UPI" ? !p.hasUpi : false;
        const icon = p.payoutMethod === "BANK" ? <BankOutlined /> : p.payoutMethod === "UPI" ? <MobileOutlined /> : <WalletOutlined />;
        return (
          <Tooltip title={missing ? "Details missing" : undefined}>
            <Tag icon={missing ? <WarningOutlined /> : icon} color={missing ? "warning" : "default"} style={{ margin: 0 }}>
              {p.payoutMethod === "BANK" ? "Bank" : p.payoutMethod === "UPI" ? "UPI" : "Cash"}
            </Tag>
          </Tooltip>
        );
      },
    },
    ...(config?.features.statutory ? [{
      title: "Statutory",
      width: 130,
      render: (_: unknown, p: PayrollPerson) => (
        <Space size={4}>
          {p.profile.pfEnabled ? <Tag style={{ margin: 0 }}>PF</Tag> : null}
          {p.profile.esiEnabled ? <Tag style={{ margin: 0 }}>ESI</Tag> : null}
          {p.profile.ptEnabled ? <Tag style={{ margin: 0 }}>PT</Tag> : null}
          {!p.profile.pfEnabled && !p.profile.esiEnabled && !p.profile.ptEnabled ? <Text type="secondary">—</Text> : null}
        </Space>
      ),
    }] : []),
    {
      title: "Last payslip",
      width: 140,
      responsive: ["md" as const],
      render: (_, p) => p.lastPayslip
        ? <span>{money(p.lastPayslip.net)} <Text type="secondary" style={{ fontSize: 11.5 }}>{monthLabel(p.lastPayslip.year, p.lastPayslip.month, "MMM")}</Text></span>
        : <Text type="secondary">—</Text>,
    },
    {
      title: "On payroll",
      width: 110,
      render: (_, p) => (
        <Switch
          size="small"
          checked={p.profile.onPayroll}
          loading={toggle.isPending && toggle.variables?.id === p.subjectId}
          onClick={(checked, e) => { e.stopPropagation(); toggle.mutate({ id: p.subjectId, onPayroll: checked }); }}
        />
      ),
    },
  ];

  const open = data.find((p) => p.subjectId === openId) ?? null;

  return (
    <div>
      <SectionTitle title="People" subtitle="Pay, structure, payout and payroll settings for each person. Click anyone for full control." />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
        <Segmented value={group} onChange={(v) => { onGroupChange(v as PayGroup); setFilter("ALL"); }} options={[{ label: "Staff", value: "EMPLOYEE" }, { label: "Heroes", value: "HERO" }]} />
        <Input.Search allowClear placeholder="Search name, code, hub" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 240, maxWidth: "100%" }} />
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { label: `All (${data.length})`, value: "ALL" },
            { label: `On payroll (${counts.on})`, value: "ON" },
            { label: `Not on payroll (${counts.off})`, value: "OFF" },
            { label: `No bank/UPI (${counts.noPayee})`, value: "NO_PAYEE" },
            ...(counts.noSalary ? [{ label: `No salary (${counts.noSalary})`, value: "NO_SALARY" as const }] : []),
          ]}
        />
      </div>
      <Card styles={{ body: { padding: 0 } }}>
        {isLoading ? <div style={{ padding: 20 }}><Skeleton active /></div> : (
          <DataTable<PayrollPerson>
            rowKey="subjectId"
            dataSource={rows}
            columns={columns}
            size="middle"
            pagination={{ pageSize: 25, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: "max-content" }}
            onRow={(p) => ({ onClick: () => setOpenId(p.subjectId), style: { cursor: "pointer" } })}
            locale={{ emptyText: <Empty description="Nobody matches" /> }}
          />
        )}
      </Card>
      <PersonDrawer person={open} group={group} config={config} onClose={() => setOpenId(null)} />
    </div>
  );
}

function PersonDrawer({ person, group, config, onClose }: { person: PayrollPerson | null; group: PayGroup; config: PayrollConfig | undefined; onClose: () => void }) {
  return (
    <Drawer
      open={Boolean(person)}
      onClose={onClose}
      width={600}
      destroyOnHidden
      title={person ? (
        <div>
          <div>{person.name}</div>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>{[person.code, person.designation ?? person.role, person.hub].filter(Boolean).join(" · ")}</Text>
        </div>
      ) : null}
    >
      {person ? (
        <Tabs
          items={[
            { key: "pay", label: "Pay", children: <PayTab person={person} group={group} /> },
            { key: "settings", label: "Payroll settings", children: <SettingsTab person={person} group={group} config={config} /> },
            { key: "components", label: "Allowances & deductions", children: <ComponentsTab person={person} group={group} config={config} /> },
            { key: "payslips", label: "Payslips", children: <PayslipsTab person={person} group={group} /> },
          ]}
        />
      ) : null}
    </Drawer>
  );
}

function useRefreshPeople(group: PayGroup) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["payroll-people", group] });
    void qc.invalidateQueries({ queryKey: ["payroll-overview"] });
  };
}

function PayTab({ person, group }: { person: PayrollPerson; group: PayGroup }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const refreshPeople = useRefreshPeople(group);
  const [form] = Form.useForm<{ effectiveFrom: dayjs.Dayjs; payType: "SALARY" | "COMMISSION"; monthlySalary?: number; commissionPercentage?: number; reason?: string }>();
  const payType = Form.useWatch("payType", form) ?? person.payType;
  const { data: revisions = [], isLoading } = useQuery({
    queryKey: ["pay-revisions", group, person.subjectId],
    queryFn: () => listRevisions(group, person.subjectId),
  });
  const save = useMutation({
    mutationFn: (v: { effectiveFrom: dayjs.Dayjs; payType: "SALARY" | "COMMISSION"; monthlySalary?: number; commissionPercentage?: number; reason?: string }) =>
      createRevision(group, person.subjectId, {
        effectiveFrom: v.effectiveFrom.format("YYYY-MM-DD"),
        payType: v.payType,
        monthlySalary: v.monthlySalary,
        commissionPercentage: v.commissionPercentage,
        reason: v.reason,
      }),
    onSuccess: (_r, v) => {
      void message.success(v.effectiveFrom.isAfter(dayjs(), "day") ? `Saved: takes effect ${v.effectiveFrom.format("DD MMM YYYY")}` : "Pay updated");
      void qc.invalidateQueries({ queryKey: ["pay-revisions", group, person.subjectId] });
      refreshPeople();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save the pay change")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteRevision(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["pay-revisions", group, person.subjectId] }); refreshPeople(); },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not delete it")),
  });

  return (
    <div>
      <Card size="small" style={{ marginBottom: 16, background: "var(--jf-surface-muted)" }}>
        <Text type="secondary">Current pay</Text>
        <div style={{ fontSize: 26, fontWeight: 700 }}>
          {person.payType === "COMMISSION" ? `${person.commissionPercentage ?? 0}% commission` : person.monthlySalary > 0 ? `${money(person.monthlySalary)} / month` : "No salary set"}
        </div>
        {person.joiningDate ? <Text type="secondary" style={{ fontSize: 12 }}>Joined {dayjs(person.joiningDate).format("DD MMM YYYY")}</Text> : null}
      </Card>

      <Card size="small" title="Change pay" style={{ marginBottom: 16 }}>
        <Form
          form={form}
          layout="vertical"
          initialValues={{ effectiveFrom: dayjs(), payType: person.payType, monthlySalary: person.monthlySalary || undefined, commissionPercentage: person.commissionPercentage ?? undefined }}
          onFinish={(v) => save.mutate(v)}
        >
          {group === "HERO" ? (
            <Form.Item name="payType" label="Paid by" style={{ marginBottom: 12 }}>
              <Segmented block options={[{ label: "Monthly salary", value: "SALARY" }, { label: "Commission per job", value: "COMMISSION" }]} />
            </Form.Item>
          ) : null}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {payType === "COMMISSION" ? (
              <Form.Item name="commissionPercentage" label="Commission %" rules={[{ required: true }]}>
                <InputNumber min={0} max={100} suffix="%" style={{ width: "100%" }} />
              </Form.Item>
            ) : (
              <Form.Item name="monthlySalary" label="Monthly salary" rules={[{ required: true }]}>
                <InputNumber min={0} prefix="₹" style={{ width: "100%" }} />
              </Form.Item>
            )}
            <Form.Item name="effectiveFrom" label="Effective from" rules={[{ required: true }]}>
              <DatePicker style={{ width: "100%" }} format="DD MMM YYYY" />
            </Form.Item>
          </div>
          <Form.Item name="reason" label="Reason" style={{ marginBottom: 12 }}>
            <Input placeholder="e.g. Annual increment, Promotion" maxLength={255} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={save.isPending}>Save pay change</Button>
          <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
            A future date is kept and applied automatically on that day. Pay runs already locked are not changed.
          </Text>
        </Form>
      </Card>

      <Card size="small" title="Pay history">
        {isLoading ? <Skeleton active paragraph={{ rows: 2 }} /> : revisions.length === 0 ? (
          <Text type="secondary">No changes recorded yet. Changes made here are kept with their dates.</Text>
        ) : (
          <Timeline
            items={revisions.map((r) => {
              const future = dayjs(r.effectiveFrom).isAfter(dayjs(), "day");
              return {
                key: r.id,
                color: future ? "blue" : "green",
                children: (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <div>
                      <Text strong>{r.payType === "COMMISSION" ? `${r.commissionPercentage}% commission` : money(r.monthlySalary)}</Text>
                      {r.previousSalary != null && r.payType === "SALARY" ? <Text type="secondary"> (was {money(r.previousSalary)})</Text> : null}
                      <div><Text type="secondary" style={{ fontSize: 12 }}>{future ? "From" : "Since"} {dayjs(r.effectiveFrom).format("DD MMM YYYY")}{r.reason ? ` · ${r.reason}` : ""}</Text></div>
                    </div>
                    {future ? (
                      <Popconfirm title="Delete this upcoming change?" onConfirm={() => remove.mutate(r.id)}>
                        <Button size="small" type="link" danger>Delete</Button>
                      </Popconfirm>
                    ) : null}
                  </div>
                ),
              };
            })}
          />
        )}
      </Card>
    </div>
  );
}

function SettingsTab({ person, group, config }: { person: PayrollPerson; group: PayGroup; config: PayrollConfig | undefined }) {
  const { message } = App.useApp();
  const refreshPeople = useRefreshPeople(group);
  const [profile, setProfile] = useState(person.profile);
  const [seen, setSeen] = useState(person.profile);
  if (seen !== person.profile) { setSeen(person.profile); setProfile(person.profile); }
  const { data: structures = [] } = useQuery({ queryKey: ["salary-structures"], queryFn: listStructures });
  const save = useMutation({
    mutationFn: (patch: Partial<typeof profile>) => updatePayProfile(group, person.subjectId, patch),
    onSuccess: () => { refreshPeople(); void message.success("Saved"); },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save")),
  });
  const set = (patch: Partial<typeof profile>) => {
    setProfile((p) => ({ ...p, ...patch }));
    save.mutate(patch);
  };
  const row = (title: string, hint: string, control: React.ReactNode) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))" }}>
      <div>
        <Text strong>{title}</Text>
        <div><Text type="secondary" style={{ fontSize: 12 }}>{hint}</Text></div>
      </div>
      {control}
    </div>
  );
  const usable = structures.filter((s) => s.isActive && (!s.appliesTo || s.appliesTo === group));

  return (
    <div>
      {row("On payroll", "Off: left out of every pay run until switched back on", (
        <Switch checked={profile.onPayroll} onChange={(v) => set({ onPayroll: v })} />
      ))}
      {row("Salary structure", config?.features.structures ? "Adds the structure's components on top of their salary" : "Structures are switched off in payroll settings", (
        <Select
          allowClear
          disabled={!config?.features.structures}
          placeholder="None"
          style={{ width: 200 }}
          value={profile.structureId ?? undefined}
          onChange={(v) => set({ structureId: v ?? null })}
          options={usable.map((s) => ({ value: s.id, label: s.name }))}
        />
      ))}
      {row("Paid by", `Bank ${person.hasBank ? "✓" : "missing"} · UPI ${person.hasUpi ? "✓" : "missing"}`, (
        <Select
          style={{ width: 200 }}
          value={profile.payoutMethod ?? "AUTO"}
          onChange={(v) => set({ payoutMethod: v === "AUTO" ? null : (v as "BANK" | "UPI" | "CASH") })}
          options={[
            { value: "AUTO", label: `Automatic (${person.payoutMethod === "BANK" ? "Bank" : person.payoutMethod === "UPI" ? "UPI" : "Cash"})` },
            { value: "BANK", label: "Bank transfer" },
            { value: "UPI", label: "UPI" },
            { value: "CASH", label: "Cash" },
          ]}
        />
      ))}
      {config?.features.statutory ? (
        <>
          {row("Provident Fund (PF)", `${config.statutory.pfRate}% of basic, up to ${money(config.statutory.pfWageCeiling)}`, <Switch checked={profile.pfEnabled} onChange={(v) => set({ pfEnabled: v })} />)}
          {row("ESI", `${config.statutory.esiRate}% of gross, while gross is up to ${money(config.statutory.esiGrossLimit)}`, <Switch checked={profile.esiEnabled} onChange={(v) => set({ esiEnabled: v })} />)}
          {row("Professional tax", `${money(config.statutory.ptAmount)} a month from ${money(config.statutory.ptGrossThreshold)} gross`, <Switch checked={profile.ptEnabled} onChange={(v) => set({ ptEnabled: v })} />)}
        </>
      ) : (
        <Alert style={{ marginTop: 12 }} type="info" showIcon message="PF, ESI and professional tax are switched off in payroll settings." />
      )}
    </div>
  );
}

function ComponentsTab({ person, group, config }: { person: PayrollPerson; group: PayGroup; config: PayrollConfig | undefined }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<{ type: "ALLOWANCE" | "DEDUCTION"; name: string; amount: number; isRecurring: boolean }>();
  const key = ["payroll-components", group, person.subjectId];
  const { data = [], isLoading } = useQuery({ queryKey: key, queryFn: () => listComponents(group, person.subjectId) });
  const add = useMutation({
    mutationFn: (v: { type: "ALLOWANCE" | "DEDUCTION"; name: string; amount: number; isRecurring: boolean }) =>
      createComponent(group, person.subjectId, { ...v }),
    onSuccess: () => { form.resetFields(); void qc.invalidateQueries({ queryKey: key }); void message.success("Added"); },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not add it")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteComponent(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: key }),
  });
  const list = (type: "ALLOWANCE" | "DEDUCTION") => data.filter((c: PayrollComponent) => c.type === type);

  return (
    <div>
      {!config?.features.personComponents ? (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Per-person allowances and deductions are switched off in payroll settings, so these are not paid right now." />
      ) : null}
      {isLoading ? <Skeleton active /> : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
          {(["ALLOWANCE", "DEDUCTION"] as const).map((type) => (
            <Card key={type} size="small" title={type === "ALLOWANCE" ? "Allowances (added)" : "Deductions (taken off)"}>
              {list(type).length === 0 ? <Text type="secondary">None</Text> : list(type).map((c) => (
                <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0" }}>
                  <div>
                    <Text>{c.name}</Text> {!c.isRecurring ? <Tag style={{ margin: 0 }}>one-time</Tag> : null}
                    <div><Text strong>{money(Number(c.amount))}</Text></div>
                  </div>
                  <Popconfirm title="Remove?" onConfirm={() => remove.mutate(c.id)}>
                    <Button size="small" type="link" danger>Remove</Button>
                  </Popconfirm>
                </div>
              ))}
            </Card>
          ))}
        </div>
      )}
      <Card size="small" title="Add">
        <Form form={form} layout="vertical" initialValues={{ type: "ALLOWANCE", isRecurring: true }} onFinish={(v) => add.mutate(v)}>
          <Form.Item name="type" style={{ marginBottom: 12 }}>
            <Segmented block options={[{ label: "Allowance", value: "ALLOWANCE" }, { label: "Deduction", value: "DEDUCTION" }]} />
          </Form.Item>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 8 }}>
            <Form.Item name="name" rules={[{ required: true, message: "Name it" }]} style={{ marginBottom: 8 }}>
              <Input placeholder="e.g. Travel allowance, Uniform recovery" />
            </Form.Item>
            <Form.Item name="amount" rules={[{ required: true, message: "Amount" }]} style={{ marginBottom: 8 }}>
              <InputNumber min={1} prefix="₹" style={{ width: "100%" }} />
            </Form.Item>
          </div>
          <Form.Item name="isRecurring" style={{ marginBottom: 12 }}>
            <Segmented options={[{ label: "Every month", value: true }, { label: "Next pay run only", value: false }]} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={add.isPending} icon={<PlusOutlined />}>Add</Button>
        </Form>
      </Card>
    </div>
  );
}

function PayslipsTab({ person, group }: { person: PayrollPerson; group: PayGroup }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["payslips", group, person.subjectId],
    queryFn: () => listPayslips({ subjectType: group, subjectId: person.subjectId }),
  });
  if (isLoading) return <Skeleton active />;
  if (!data.length) return <Empty description="No payslips yet" />;
  return (
    <div>
      {data.map((p) => (
        <Card key={p.id} size="small" style={{ marginBottom: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <div>
              <Text strong>{monthLabel(p.year, p.month)}</Text>
              <div><Text type="secondary" style={{ fontSize: 12 }}>Gross {money(Number(p.basicSalary) + Number(p.allowancesTotal))} · Deductions {money(Number(p.deductionsTotal))}</Text></div>
            </div>
            <Space>
              <Text strong style={{ fontSize: 16 }}>{money(Number(p.netSalary))}</Text>
              <Button size="small" icon={<DownloadOutlined />} onClick={() => void downloadPayslip(p.id)}>PDF</Button>
            </Space>
          </div>
        </Card>
      ))}
    </div>
  );
}
