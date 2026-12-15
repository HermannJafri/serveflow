"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert, App, Badge, Button, Card, Descriptions, Divider, Drawer, Empty, Form, Input, InputNumber, Modal, Popconfirm,
  Segmented, Skeleton, Space, Steps, Switch, Table, Tabs, Tag, Timeline, Tooltip, Typography, type TableProps,
} from "antd";
import {
  ArrowLeftOutlined, CalculatorOutlined, CheckCircleOutlined, DeleteOutlined, DownloadOutlined, FileExcelOutlined, LockOutlined,
  PauseCircleOutlined, PlusOutlined, RollbackOutlined, SendOutlined, WalletOutlined, WarningOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { useAccess } from "@/features/access/hooks/use-access";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  addPayRunAdjustment, downloadBankFile, getCommissionAtRate, downloadPayslip, downloadRegister, getPayRun, holdPayRunItem, lockPayRun,
  deletePayRun, markPayRunPaid, recalculatePayRun, removePayRunAdjustment, reopenPayRun, submitPayRun,
  type PayRunDetail, type PayRunItem,
} from "../services/payroll-hub-service";
import { LopLeaveCard } from "./lop-leave-card";
import { TierCorrectionButton } from "./tier-correction-button";
import { usePayrollCity } from "./payroll-city";
import { Kpi, RunStatusTag, SOURCE_META, kpiGrid, money, monthLabel } from "./shared";

const { Text, Title } = Typography;

const STEP_OF: Record<string, number> = { DRAFT: 1, IN_REVIEW: 2, LOCKED: 3, PAID: 4 };

type Filter = "ALL" | "WARNINGS" | "HELD" | "UNPAID" | "CHANGED";

/**
 * One pay run, stage by stage. Draft: calculate, adjust, hold. In review: the
 * frozen register for approval. Locked: payslips written, pay out. Paid: done.
 * Every figure on the screen is the stored snapshot, so what was reviewed is
 * exactly what is locked and paid.
 *
 * Each city goes through the stages on its own. With a city chosen at the top,
 * the buttons move that city only; on All cities the run shows the stage of
 * the city furthest behind, and a strip says where each city stands.
 */
export function PayRunDetail({ runId, onBack }: { runId: number; onBack: () => void }) {
  const { message, modal } = App.useApp();
  const qc = useQueryClient();
  const { isSuperAdmin, can } = useAccess();
  const approver = isSuperAdmin || can("payroll.runs.approve");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const [openItem, setOpenItem] = useState<PayRunItem | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [payOpen, setPayOpen] = useState(false);

  const cityId = usePayrollCity();
  const { data, isLoading, isError } = useQuery({ queryKey: ["pay-run", runId, cityId], queryFn: () => getPayRun(runId, cityId) });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["pay-run", runId] });
    void qc.invalidateQueries({ queryKey: ["pay-runs"] });
    void qc.invalidateQueries({ queryKey: ["payroll-overview"] });
  };
  const act = useMutation({
    mutationFn: async (action: "recalc" | "submit" | "reopen" | "lock") => {
      if (action === "recalc") return recalculatePayRun(runId, cityId);
      if (action === "submit") return submitPayRun(runId, cityId);
      if (action === "reopen") return reopenPayRun(runId, cityId);
      return lockPayRun(runId, cityId);
    },
    onSuccess: (_r, action) => {
      refresh();
      void message.success(
        action === "recalc" ? "Recalculated from the latest attendance and settings"
          : action === "submit" ? "Sent for review"
          : action === "reopen" ? "Back to draft"
          : "Locked: payslips are ready",
      );
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "That did not work")),
  });
  const remove = useMutation({
    mutationFn: () => deletePayRun(runId, cityId),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["pay-runs"] });
      void qc.invalidateQueries({ queryKey: ["payroll-overview"] });
      void message.success(
        r.payslipsRemoved
          ? `Pay run deleted, with its ${r.payslipsRemoved} payslips. The month can be generated again.`
          : "Pay run deleted. The month can be generated again.",
      );
      onBack();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not delete the pay run")),
  });
  // Taking a payment back — recorded by mistake, or so a super admin can
  // unlock the run and correct it. Super admin only, like unlocking.
  const [unmarking, setUnmarking] = useState(false);
  const pay = useMutation({
    mutationFn: (body: { itemIds?: number[]; paymentRef?: string; unpaid?: boolean }) => {
      setUnmarking(!!body.unpaid);
      return markPayRunPaid(runId, body, cityId);
    },
    onSuccess: (r) => {
      refresh();
      setSelected([]);
      setPayOpen(false);
      void message.success(
        unmarking ? "Marked unpaid" : r.remaining === 0 ? "Everyone is paid. Pay run complete." : `Recorded. ${r.remaining} still to pay.`,
      );
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not record the payment")),
  });

  const items = useMemo(() => data?.items ?? [], [data]);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (q && ![item.name, item.snapshot?.info.code, item.snapshot?.info.hub].some((v) => v?.toLowerCase().includes(q))) return false;
      if (filter === "WARNINGS") return item.warnings.length > 0;
      if (filter === "HELD") return item.status === "HELD";
      if (filter === "UNPAID") return item.status === "INCLUDED" && !item.paidAt;
      if (filter === "CHANGED") return item.variancePercent != null && Math.abs(item.variancePercent) >= (data?.config.varianceAlertPercent ?? 20);
      return true;
    });
  }, [items, filter, search, data]);

  if (isError) return <Alert type="error" showIcon message="Could not load the pay run" action={<Button onClick={onBack}>Back</Button>} />;
  if (isLoading || !data) return <Skeleton active paragraph={{ rows: 12 }} />;

  const { run, summary } = data;
  const draft = run.status === "DRAFT";
  const locked = run.status === "LOCKED" || run.status === "PAID";
  // Some cities can be locked and paid while another is still in draft.
  const anyLocked = items.some((i) => i.stage === "LOCKED");
  const cityName = cityId && data.cities.length === 1 ? data.cities[0].city : null;
  const scopeWord = cityName ?? (cityId ? "this city" : data.cities.length > 1 ? "every city in view" : null);
  const change = data.previous && data.previous.netTotal > 0
    ? Math.round(((run.netTotal - data.previous.netTotal) / data.previous.netTotal) * 1000) / 10
    : null;

  const confirmLock = () =>
    modal.confirm({
      title: cityName ? `Approve and lock ${cityName}?` : "Approve and lock this pay run?",
      content: (
        <div>
          {scopeWord && !cityName ? (
            <p>This locks <b>{scopeWord}</b> that is waiting for approval. To lock one city, choose it at the top first.</p>
          ) : null}
          <p>
            {summary.included} payslips will be written for a net total of <b>{money(run.netTotal)}</b>.
            Incentives, penalties and one-time components paid here are used up.
          </p>
          <p style={{ marginBottom: 0 }}>After locking, figures do not change; corrections go into a later month.</p>
        </div>
      ),
      okText: "Approve & lock",
      icon: <LockOutlined />,
      onOk: () => act.mutateAsync("lock"),
    });

  const columns: TableProps<PayRunItem>["columns"] = [
    {
      title: "Person",
      fixed: "left",
      render: (_, item) => (
        <div>
          <Space size={6}>
            <Text strong>{item.name}</Text>
            {item.status === "HELD" ? <Tag color="orange" style={{ margin: 0 }}>Held</Tag> : null}
          </Space>
          <div>
            <Text type="secondary" style={{ fontSize: 11.5 }}>
              {[item.snapshot?.info.code, item.snapshot?.info.hub, item.snapshot?.payType === "COMMISSION" ? "Commission" : null].filter(Boolean).join(" · ")}
            </Text>
          </div>
        </div>
      ),
    },
    {
      title: "Paid days",
      width: 110,
      responsive: ["md" as const],
      render: (_, item) => {
        const a = item.snapshot?.attendance;
        if (!a || item.snapshot?.payType === "COMMISSION") return <Text type="secondary">{item.snapshot?.commission?.jobs ?? 0} jobs</Text>;
        return (
          <Tooltip title={`${a.fullDays} full, ${a.halfDays} half, ${a.lopDays} unpaid`}>
            <span>{a.presentDays} / {a.workingDays}</span>
          </Tooltip>
        );
      },
    },
    { title: "Gross", dataIndex: "gross", width: 120, align: "right", render: (v: number) => money(v), sorter: (a, b) => a.gross - b.gross },
    { title: "Deductions", dataIndex: "deductions", width: 120, align: "right", render: (v: number) => (v ? <Text type="danger">−{money(v)}</Text> : "—") },
    {
      title: "Net pay",
      dataIndex: "net",
      width: 130,
      align: "right",
      sorter: (a, b) => a.net - b.net,
      render: (v: number) => <Text strong>{money(v)}</Text>,
    },
    {
      title: "vs last month",
      width: 120,
      align: "right",
      responsive: ["lg" as const],
      render: (_, item) => {
        if (item.variancePercent == null) return <Text type="secondary">{item.previousNet == null ? "New" : "—"}</Text>;
        const big = Math.abs(item.variancePercent) >= data.config.varianceAlertPercent;
        return (
          <Tooltip title={`Last month ${money(item.previousNet)}`}>
            <Tag color={big ? (item.variancePercent > 0 ? "green" : "red") : "default"} style={{ margin: 0 }}>
              {item.variancePercent > 0 ? "+" : ""}{item.variancePercent}%
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: "",
      width: 150,
      render: (_, item) => (
        <Space size={4} wrap>
          {item.warnings.length ? (
            <Tooltip title={item.warnings.join(" · ")}>
              <Tag color="warning" icon={<WarningOutlined />} style={{ margin: 0 }}>{item.warnings.length}</Tag>
            </Tooltip>
          ) : null}
          {item.stage === "LOCKED" && item.status === "INCLUDED" ? (
            item.paidAt ? <Tag color="success" style={{ margin: 0 }}>Paid</Tag> : <Tag style={{ margin: 0 }}>Unpaid</Tag>
          ) : null}
        </Space>
      ),
    },
  ];

  const included = items.filter((i) => i.status === "INCLUDED");

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={onBack}>Pay runs</Button>
        <Title level={4} style={{ margin: 0 }}>
          {run.group === "EMPLOYEE" ? "Staff" : "Hero"} payroll · {monthLabel(run.year, run.month)}
        </Title>
        <RunStatusTag status={run.status} />
        <div style={{ flex: 1 }} />
        <Space wrap>
          <Button icon={<FileExcelOutlined />} onClick={() => void downloadRegister(runId, cityId)}>Register</Button>
          {anyLocked ? <Button icon={<DownloadOutlined />} onClick={() => void downloadBankFile(runId, cityId)}>Bank / UPI file</Button> : null}
          {draft && approver && run.group === "HERO" ? <TierCorrectionButton runId={runId} onDone={refresh} /> : null}
          {draft ? (
            <>
              <Button icon={<CalculatorOutlined />} loading={act.isPending && act.variables === "recalc"} onClick={() => act.mutate("recalc")}>
                Recalculate
              </Button>
              <Button type="primary" icon={<SendOutlined />} loading={act.isPending && act.variables === "submit"} onClick={() => act.mutate("submit")}>
                Send for review
              </Button>
            </>
          ) : null}
          {run.status === "IN_REVIEW" ? (
            <>
              {approver ? <Button icon={<RollbackOutlined />} onClick={() => act.mutate("reopen")}>Send back</Button> : null}
              {approver || !data.config.features.approvalRequired ? (
                <Button type="primary" icon={<LockOutlined />} onClick={confirmLock}>Approve & lock</Button>
              ) : (
                <Tag color="processing">Waiting for a super admin to approve</Tag>
              )}
            </>
          ) : null}
          {locked && isSuperAdmin && items.some((i) => i.paidAt) ? (
            <Popconfirm
              title="Mark everyone in view unpaid?"
              description="Takes back the payment record so the run can be unlocked and corrected. No money moves."
              onConfirm={() => pay.mutate({ unpaid: true })}
            >
              <Button danger icon={<RollbackOutlined />} loading={pay.isPending && unmarking}>Mark all unpaid</Button>
            </Popconfirm>
          ) : null}
          {run.status === "LOCKED" && approver ? (
            <>
              {isSuperAdmin ? (
                <Popconfirm
                  title={cityName ? `Unlock ${cityName}?` : "Unlock this pay run?"}
                  description={`${cityName ?? (scopeWord ? "Every city in view" : "It")} goes back to draft to be recalculated. Only possible while nobody is marked paid.`}
                  onConfirm={() => act.mutate("reopen")}
                >
                  <Button icon={<RollbackOutlined />}>Unlock</Button>
                </Popconfirm>
              ) : null}
              <Button type="primary" icon={<WalletOutlined />} onClick={() => { setSelected([]); setPayOpen(true); }}>
                Mark all paid
              </Button>
            </>
          ) : null}
          {/* A run holds every city, so it is deleted from the All cities view only. */}
          {approver && !cityId && run.status !== "PAID" && (!anyLocked || isSuperAdmin) ? (
            <Button
              danger
              icon={<DeleteOutlined />}
              loading={remove.isPending}
              onClick={() => modal.confirm({
                title: `Delete the ${monthLabel(run.year, run.month)} ${run.group === "EMPLOYEE" ? "staff" : "hero"} pay run?`,
                content: anyLocked
                  ? "Its payslips are deleted too, and the incentives, penalties and one-time items it paid are released, so a new run picks them up. Nobody in it may be marked paid."
                  : "Its calculations, holds and adjustments are deleted. You can start the month again afterwards.",
                okText: "Delete",
                okButtonProps: { danger: true },
                onOk: () => remove.mutateAsync(),
              })}
            >
              Delete run
            </Button>
          ) : null}
        </Space>
      </div>

      {!cityId && data.cities.length > 1 && new Set(data.cities.map((c) => c.status)).size > 1 ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message={
            <Space size={[12, 4]} wrap>
              <Text>Cities are at different stages:</Text>
              {data.cities.map((c) => (
                <Space key={c.city} size={4}>
                  <Text strong>{c.city}</Text>
                  <RunStatusTag status={c.status} />
                </Space>
              ))}
            </Space>
          }
          description="Choose a city at the top to send it for review, lock it or pay it on its own."
        />
      ) : null}

      <Card size="small" style={{ marginBottom: 16 }} styles={{ body: { padding: "16px 20px 8px" } }}>
        <Steps
          size="small"
          current={STEP_OF[run.status]}
          status={run.status === "PAID" ? "finish" : "process"}
          items={[
            { title: "Calculate", description: run.computedAt ? `Updated ${dayjs(run.computedAt).format("DD MMM, HH:mm")}` : "From attendance" },
            { title: "Adjust", description: "Bonuses, recoveries, holds" },
            { title: "Review", description: run.submittedAt ? dayjs(run.submittedAt).format("DD MMM") : "Check and approve" },
            { title: "Lock", description: run.lockedAt ? dayjs(run.lockedAt).format("DD MMM") : "Payslips written" },
            { title: "Pay", description: run.paidAt ? dayjs(run.paidAt).format("DD MMM") : "Bank / UPI" },
          ]}
        />
      </Card>

      <div style={kpiGrid}>
        <Kpi icon={<WalletOutlined />} label="Net pay" value={money(run.netTotal)} hint={change != null ? `${change > 0 ? "+" : ""}${change}% vs last month` : "Total to pay"} color="#7c3aed" />
        <Kpi icon={<PlusOutlined />} label="Gross" value={money(run.grossTotal)} hint="Earnings before deductions" color="#16a34a" />
        <Kpi icon={<CalculatorOutlined />} label="Deductions" value={money(run.deductionsTotal)} hint={summary.lop ? `${money(summary.lop)} loss of pay` : "LOP, penalties, statutory"} color="#dc2626" />
        <Kpi
          icon={<CheckCircleOutlined />}
          label={locked ? "Paid" : "People"}
          value={locked ? `${summary.paid} / ${summary.included}` : summary.included}
          hint={summary.held ? `${summary.held} held` : "Included in this run"}
          color="#0891b2"
          onClick={() => setFilter(locked ? "UNPAID" : "HELD")}
        />
        <Kpi
          icon={<WarningOutlined />}
          label="Need a look"
          value={summary.withWarnings}
          hint="Warnings or big changes"
          color="#d97706"
          onClick={() => setFilter("WARNINGS")}
          active={filter === "WARNINGS"}
        />
      </div>

      <Tabs
        items={[
          {
            key: "register",
            label: "Register",
            children: (
              <>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12, alignItems: "center" }}>
                  <Input.Search allowClear placeholder="Search name, code or hub" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 260, maxWidth: "100%" }} />
                  <Segmented<Filter>
                    value={filter}
                    onChange={setFilter}
                    options={[
                      { label: `All (${items.length})`, value: "ALL" },
                      { label: `Needs a look (${summary.withWarnings})`, value: "WARNINGS" },
                      { label: "Big changes", value: "CHANGED" },
                      { label: `Held (${summary.held})`, value: "HELD" },
                      ...(locked ? [{ label: "Unpaid", value: "UNPAID" as const }] : []),
                    ]}
                  />
                  <div style={{ flex: 1 }} />
                  {locked && isSuperAdmin && selected.length ? (
                    <Popconfirm
                      title={`Mark ${selected.length} unpaid?`}
                      description="Takes back their payment record. No money moves."
                      onConfirm={() => pay.mutate({ itemIds: selected, unpaid: true })}
                    >
                      <Button danger>Mark {selected.length} unpaid</Button>
                    </Popconfirm>
                  ) : null}
                  {locked && approver && selected.length ? (
                    <Button type="primary" onClick={() => setPayOpen(true)}>Mark {selected.length} paid</Button>
                  ) : null}
                </div>
                <Card styles={{ body: { padding: 0 } }}>
                  <DataTable<PayRunItem>
                    rowKey="id"
                    dataSource={visible}
                    columns={columns}
                    size="middle"
                    pagination={{ pageSize: 25, showSizeChanger: false, hideOnSinglePage: true }}
                    scroll={{ x: "max-content" }}
                    onRow={(item) => ({ onClick: () => setOpenItem(item), style: { cursor: "pointer" } })}
                    rowSelection={locked && approver ? {
                      selectedRowKeys: selected,
                      onChange: (keys) => setSelected(keys as number[]),
                      getCheckboxProps: (item) => ({ disabled: item.status !== "INCLUDED" || item.stage !== "LOCKED" || Boolean(item.paidAt) }),
                    } : undefined}
                    summary={() => (
                      <Table.Summary fixed>
                        <Table.Summary.Row style={{ fontWeight: 650 }}>
                          <Table.Summary.Cell index={0} colSpan={locked && approver ? 2 : 1}>Total · {included.length} included</Table.Summary.Cell>
                          <Table.Summary.Cell index={1} className="ant-table-cell" />
                          <Table.Summary.Cell index={2} align="right">{money(run.grossTotal)}</Table.Summary.Cell>
                          <Table.Summary.Cell index={3} align="right">−{money(run.deductionsTotal)}</Table.Summary.Cell>
                          <Table.Summary.Cell index={4} align="right">{money(run.netTotal)}</Table.Summary.Cell>
                          <Table.Summary.Cell index={5} colSpan={2} />
                        </Table.Summary.Row>
                      </Table.Summary>
                    )}
                    locale={{ emptyText: <Empty description={items.length ? "Nobody matches this filter" : "Nobody is on payroll for this group"} /> }}
                  />
                </Card>
                <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>
                  Click anyone to see how their pay was worked out{draft ? ", add a bonus or recovery, or hold their pay" : ""}.
                </Text>
              </>
            ),
          },
          {
            key: "attention",
            label: <Badge count={summary.withWarnings + data.notOnPayroll.length} size="small" offset={[8, 0]}>Needs attention</Badge>,
            children: <AttentionTab data={data} onOpen={setOpenItem} />,
          },
          {
            key: "adjustments",
            label: `Adjustments (${data.adjustments.length})`,
            children: <AdjustmentsTab data={data} onChanged={refresh} />,
          },
          { key: "activity", label: "Activity", children: <ActivityTab data={data} /> },
        ]}
      />

      <ItemDrawer
        detail={data}
        item={openItem ? items.find((i) => i.id === openItem.id) ?? openItem : null}
        onClose={() => setOpenItem(null)}
        onChanged={refresh}
      />

      <Modal
        title={selected.length ? `Mark ${selected.length} paid` : "Mark everyone paid"}
        open={payOpen}
        onCancel={() => setPayOpen(false)}
        okText="Mark paid"
        confirmLoading={pay.isPending}
        onOk={() => {
          const ref = (document.getElementById("pay-ref-input") as HTMLInputElement | null)?.value;
          pay.mutate({ itemIds: selected.length ? selected : undefined, paymentRef: ref || undefined });
        }}
        destroyOnHidden
      >
        <p>
          {selected.length
            ? `${selected.length} people will be marked paid.`
            : `Everyone still unpaid (${included.filter((i) => !i.paidAt).length} people, ${money(included.filter((i) => !i.paidAt).reduce((s, i) => s + i.net, 0))}) will be marked paid.`}
        </p>
        <Input id="pay-ref-input" placeholder="Payment reference (UTR / batch no.), optional" />
      </Modal>
    </div>
  );
}

// ── One person: every line, with the reason for it ─────────────────────────

function ItemDrawer({
  detail, item, onClose, onChanged,
}: {
  detail: PayRunDetail;
  item: PayRunItem | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<{ kind: "EARNING" | "DEDUCTION"; label: string; amount: number; note?: string }>();
  const runId = detail.run.id;
  // This person's own stage: their city may be locked while the run is not.
  const draft = item?.stage === "DRAFT";
  const canHold = item?.stage === "DRAFT" || item?.stage === "IN_REVIEW";
  const adjust = useMutation({
    mutationFn: (v: { kind: "EARNING" | "DEDUCTION"; label: string; amount: number; note?: string }) =>
      addPayRunAdjustment(runId, { ...v, subjectId: item!.subjectId }),
    onSuccess: () => {
      form.resetFields();
      onChanged();
      void message.success("Added and recalculated");
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not add the adjustment")),
  });
  const hold = useMutation({
    mutationFn: (held: boolean) => holdPayRunItem(runId, item!.id, held, held ? "Held by payroll" : undefined),
    onSuccess: () => onChanged(),
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not change this")),
  });
  const removeAdj = useMutation({
    mutationFn: (adjustmentId: number) => removePayRunAdjustment(runId, adjustmentId),
    onSuccess: () => onChanged(),
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not remove it")),
  });

  const s = item?.snapshot;
  const earnings = s?.lines.filter((l) => l.kind === "EARNING") ?? [];
  const deductions = s?.lines.filter((l) => l.kind === "DEDUCTION") ?? [];
  const personAdjustments = detail.adjustments.filter((a) => a.subjectId === item?.subjectId);

  const lineRow = (l: NonNullable<typeof s>["lines"][number]) => (
    <div key={l.code} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))" }}>
      <div style={{ minWidth: 0 }}>
        <Space size={6} wrap>
          <Text strong>{l.label}</Text>
          <Tag color={SOURCE_META[l.source].color} style={{ margin: 0, fontSize: 11 }}>{SOURCE_META[l.source].label}</Tag>
        </Space>
        <div><Text type="secondary" style={{ fontSize: 12 }}>{l.explanation}</Text></div>
      </div>
      <Text strong style={{ whiteSpace: "nowrap", color: l.kind === "DEDUCTION" ? "var(--jf-danger)" : undefined }}>
        {l.kind === "DEDUCTION" ? "−" : ""}{money(l.amount, 2)}
      </Text>
    </div>
  );

  return (
    <Drawer
      open={Boolean(item)}
      onClose={onClose}
      width={560}
      title={item ? item.name : ""}
      extra={item?.payslipId ? (
        <Button icon={<DownloadOutlined />} onClick={() => void downloadPayslip(item.payslipId!)}>Payslip</Button>
      ) : null}
      destroyOnHidden
    >
      {!item || !s ? null : (
        <div>
          {item.status === "HELD" ? (
            <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Held: left out of this run's totals, payslips and payout" />
          ) : null}
          {item.warnings.length ? (
            <Alert type="warning" showIcon style={{ marginBottom: 12 }} message={item.warnings.join(" · ")} />
          ) : null}

          <Card size="small" style={{ marginBottom: 12, background: "var(--jf-surface-muted)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <div>
                <Text type="secondary">Net pay</Text>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{money(item.net, 2)}</div>
                {item.previousNet != null ? <Text type="secondary" style={{ fontSize: 12 }}>Last month {money(item.previousNet)}</Text> : null}
              </div>
              <div style={{ textAlign: "right" }}>
                <div><Text type="secondary">Gross </Text><Text strong>{money(item.gross, 2)}</Text></div>
                <div><Text type="secondary">Deductions </Text><Text strong type="danger">−{money(item.deductions, 2)}</Text></div>
              </div>
            </div>
          </Card>

          <Descriptions size="small" column={2} style={{ marginBottom: 12 }}
            items={[
              { key: "type", label: "Pay type", children: s.payType === "COMMISSION" ? `Commission${s.commission?.percentage != null ? ` ${s.commission.percentage}%` : ""}` : `Salary ${money(s.monthlySalary)}` },
              { key: "days", label: s.payType === "COMMISSION" ? "Jobs" : "Paid days", children: s.payType === "COMMISSION" ? s.commission?.jobs ?? 0 : `${s.attendance.presentDays} of ${s.attendance.workingDays}` },
              { key: "structure", label: "Structure", children: s.structureName ?? "—" },
              { key: "payout", label: "Paid by", children: s.payoutMethod === "BANK" ? `Bank ${s.payee.accountNumber ? `•••• ${s.payee.accountNumber.slice(-4)}` : ""}` : s.payoutMethod === "UPI" ? `UPI ${s.payee.upiId ?? ""}` : "Cash" },
            ]}
          />

          <Divider titlePlacement="start" style={{ margin: "8px 0" }}>Earnings</Divider>
          {earnings.length ? earnings.map(lineRow) : <Text type="secondary">None</Text>}
          <Divider titlePlacement="start" style={{ margin: "16px 0 8px" }}>Deductions</Divider>
          {deductions.length ? deductions.map(lineRow) : <Text type="secondary">None</Text>}

          {s.walletEntries.length ? (
            <details style={{ marginTop: 12 }}>
              <summary style={{ cursor: "pointer" }}><Text type="secondary">{s.walletEntries.length} wallet entries behind incentives / penalties</Text></summary>
              <div style={{ marginTop: 6 }}>
                {/* Oldest first, each with its day; undated entries (runs calculated before dates were kept) last. */}
                {[...s.walletEntries].sort((a, b) => (a.at ?? "~").localeCompare(b.at ?? "~")).map((e) => (
                  <div key={e.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 12.5 }}>
                    <span>
                      {e.at ? <Text type="secondary" style={{ display: "inline-block", minWidth: 52, fontSize: 12.5 }}>{dayjs(e.at).format("D MMM")}</Text> : null}
                      {e.label}
                    </span>
                    <span style={{ color: e.kind === "PENALTY" ? "var(--jf-danger)" : undefined }}>{e.kind === "PENALTY" ? "−" : ""}{money(e.amount, 2)}</span>
                  </div>
                ))}
              </div>
            </details>
          ) : null}

          {draft && item.subjectType === "EMPLOYEE" ? <LopLeaveCard runId={runId} item={item} onChanged={onChanged} /> : null}

          {canHold ? (
            <Card size="small" style={{ marginTop: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <Text strong><PauseCircleOutlined /> Hold this person&apos;s pay</Text>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>Held pay is left out of totals, payslips and payout</Text></div>
                </div>
                <Switch checked={item.status === "HELD"} loading={hold.isPending} onChange={(v) => hold.mutate(v)} />
              </div>
            </Card>
          ) : null}

          {draft && detail.config.features.adjustments && s?.payType === "COMMISSION" ? (
            <CommissionRerate
              runId={runId}
              itemId={item!.id}
              defaultPercentage={s.commission?.percentage ?? null}
              adding={adjust.isPending}
              onAdd={(v) => adjust.mutate(v)}
            />
          ) : null}

          {draft && detail.config.features.adjustments ? (
            <Card size="small" title="Add a bonus or recovery" style={{ marginTop: 16 }}>
              <Form form={form} layout="vertical" initialValues={{ kind: "EARNING" }} onFinish={(v) => adjust.mutate(v)}>
                <Form.Item name="kind" style={{ marginBottom: 12 }}>
                  <Segmented block options={[{ label: "Add to pay", value: "EARNING" }, { label: "Deduct from pay", value: "DEDUCTION" }]} />
                </Form.Item>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 8 }}>
                  <Form.Item name="label" rules={[{ required: true, message: "Name it" }]} style={{ marginBottom: 8 }}>
                    <Input placeholder="e.g. Diwali bonus, Advance recovery" maxLength={120} />
                  </Form.Item>
                  <Form.Item name="amount" rules={[{ required: true, message: "Amount" }]} style={{ marginBottom: 8 }}>
                    <InputNumber min={1} prefix="₹" style={{ width: "100%" }} />
                  </Form.Item>
                </div>
                <Form.Item name="note" style={{ marginBottom: 8 }}>
                  <Input placeholder="Note (shown on the payslip line), optional" />
                </Form.Item>
                <Button type="primary" htmlType="submit" loading={adjust.isPending} icon={<PlusOutlined />}>Add and recalculate</Button>
              </Form>
              {personAdjustments.length ? (
                <div style={{ marginTop: 12 }}>
                  {personAdjustments.map((a) => (
                    <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 0" }}>
                      <span>{a.kind === "DEDUCTION" ? "−" : "+"}{money(a.amount)} · {a.label}</span>
                      <Popconfirm title="Remove this adjustment?" onConfirm={() => removeAdj.mutate(a.id)}>
                        <Button size="small" type="link" danger>Remove</Button>
                      </Popconfirm>
                    </div>
                  ))}
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>
      )}
    </Drawer>
  );
}

/**
 * Each job's commission is frozen at the rate when it was completed, so a new
 * rate does not reach jobs already done. This prices the month's jobs at the
 * rate given and adds the difference as one adjustment.
 */
function CommissionRerate({
  runId, itemId, defaultPercentage, adding, onAdd,
}: {
  runId: number;
  itemId: number;
  defaultPercentage: number | null;
  adding: boolean;
  onAdd: (v: { kind: "EARNING" | "DEDUCTION"; label: string; amount: number; note?: string }) => void;
}) {
  const [pct, setPct] = useState<number | null>(defaultPercentage);
  const [asked, setAsked] = useState<number | null>(null);
  const preview = useQuery({
    queryKey: ["payroll", "commission-at-rate", runId, itemId, asked],
    queryFn: () => getCommissionAtRate(runId, itemId, asked!),
    enabled: asked != null,
  });
  const r = preview.data;
  const rates = r?.byRate.map((b) => `${b.rate}%`).join(", ");
  return (
    <Card size="small" title="Commission at another rate" style={{ marginTop: 16 }}>
      <Text type="secondary" style={{ fontSize: 12 }}>
        Each job paid the rate set when it was finished, so changing the rate does not change jobs already done. Work
        the month out at a new rate and add the difference.
      </Text>
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <InputNumber min={1} max={100} value={pct} onChange={(v) => setPct(v)} suffix="%" style={{ width: 120 }} />
        <Button onClick={() => pct && setAsked(pct)} loading={preview.isFetching} disabled={!pct}>Work it out</Button>
      </div>
      {preview.isError ? <Text type="danger">{getApiErrorMessage(preview.error, "Could not work it out")}</Text> : null}
      {r && asked === r.percentage ? (
        <div style={{ marginTop: 12 }}>
          <div>{r.jobs} jobs paid {money(r.current)}{rates ? ` at ${rates}` : ""}.</div>
          <div>At {r.percentage}%: <strong>{money(r.atRate)}</strong></div>
          {r.unknownRate > 0 ? <Text type="warning">{r.unknownRate} jobs have no rate on record and are kept as they are.</Text> : null}
          <div style={{ marginTop: 8 }}>
            {r.difference === 0 ? (
              <Text type="secondary">No difference.</Text>
            ) : (
              <Button
                type="primary"
                loading={adding}
                onClick={() => onAdd({
                  kind: r.difference > 0 ? "EARNING" : "DEDUCTION",
                  label: `Commission at ${r.percentage}%${rates ? ` (was ${rates})` : ""}`,
                  amount: Math.abs(r.difference),
                  note: `${r.jobs} jobs: ${money(r.current)} → ${money(r.atRate)}`,
                })}
              >
                {r.difference > 0 ? "Add" : "Deduct"} {money(Math.abs(r.difference))}
              </Button>
            )}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

// ── Tabs ───────────────────────────────────────────────────────────────────

function AttentionTab({ data, onOpen }: { data: PayRunDetail; onOpen: (item: PayRunItem) => void }) {
  const flagged = data.items.filter((i) => i.warnings.length > 0);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
      <Card size="small" title={`People with warnings (${flagged.length})`}>
        {flagged.length === 0 ? <Text type="secondary">None. Everyone calculated cleanly.</Text> : flagged.map((i) => (
          <div key={i.id} role="button" tabIndex={0} onClick={() => onOpen(i)} onKeyDown={(e) => e.key === "Enter" && onOpen(i)}
            style={{ padding: "8px 0", borderBottom: "1px solid var(--jf-border-subtle, rgba(0,0,0,0.06))", cursor: "pointer" }}>
            <Text strong>{i.name}</Text>
            <div><Text type="warning" style={{ fontSize: 12.5 }}>{i.warnings.join(" · ")}</Text></div>
          </div>
        ))}
      </Card>
      <Card size="small" title={`Not in this run (${data.notOnPayroll.length})`}>
        {data.notOnPayroll.length === 0 ? <Text type="secondary">Everyone in the group is on payroll.</Text> : data.notOnPayroll.map((p) => (
          <div key={p.subjectId} style={{ display: "flex", justifyContent: "space-between", padding: "6px 0" }}>
            <span>{p.name} {p.code ? <Text type="secondary">· {p.code}</Text> : null}</span>
            <Tag style={{ margin: 0 }}>{p.reason}</Tag>
          </div>
        ))}
        {data.notOnPayroll.length ? (
          <Text type="secondary" style={{ display: "block", marginTop: 8, fontSize: 12 }}>Set their salary or put them back on payroll under People, then recalculate.</Text>
        ) : null}
      </Card>
    </div>
  );
}

function AdjustmentsTab({ data, onChanged }: { data: PayRunDetail; onChanged: () => void }) {
  const { message } = App.useApp();
  const remove = useMutation({
    mutationFn: (id: number) => removePayRunAdjustment(data.run.id, id),
    onSuccess: () => onChanged(),
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not remove it")),
  });
  const name = new Map(data.items.map((i) => [i.subjectId, i.name]));
  if (!data.adjustments.length) {
    return <Empty description={data.run.status === "DRAFT" ? "No adjustments. Open anyone in the register to add a bonus or recovery." : "No adjustments in this run."} />;
  }
  return (
    <Card styles={{ body: { padding: 0 } }}>
      <DataTable
        rowKey="id"
        dataSource={data.adjustments}
        pagination={false}
        columns={[
          { title: "Person", render: (_, a) => name.get(a.subjectId) ?? `#${a.subjectId}` },
          { title: "Adjustment", dataIndex: "label" },
          { title: "Amount", align: "right", render: (_, a) => <Text strong type={a.kind === "DEDUCTION" ? "danger" : undefined}>{a.kind === "DEDUCTION" ? "−" : "+"}{money(a.amount)}</Text> },
          { title: "Note", dataIndex: "note", render: (v: string | null) => v ?? "—" },
          { title: "Added", dataIndex: "createdAt", render: (v: string) => dayjs(v).format("DD MMM, HH:mm") },
          ...(data.run.status === "DRAFT" ? [{
            title: "",
            render: (_: unknown, a: { id: number }) => (
              <Popconfirm title="Remove this adjustment?" onConfirm={() => remove.mutate(a.id)}>
                <Button size="small" type="link" danger>Remove</Button>
              </Popconfirm>
            ),
          }] : []),
        ]}
      />
    </Card>
  );
}

const ACTION_LABEL: Record<string, string> = {
  RUN_CREATED: "Pay run started",
  RUN_CALCULATED: "Recalculated",
  ITEM_RECALCULATED: "Recalculated one person",
  ADJUSTMENT_ADDED: "Adjustment added",
  ADJUSTMENT_REMOVED: "Adjustment removed",
  ITEM_HELD: "Pay held",
  ITEM_RELEASED: "Hold released",
  RUN_SUBMITTED: "Sent for review",
  RUN_SENT_BACK: "Sent back to draft",
  RUN_LOCKED: "Approved and locked",
  RUN_UNLOCKED: "Unlocked by super admin",
  RUN_DELETED: "Deleted",
  PAYMENT_MARKED: "Marked paid",
  PAYMENT_UNMARKED: "Payment unmarked",
  NOTES_UPDATED: "Notes updated",
};

/** The city a stage change was made for, when it was made for one. */
function cityOf(detail: string | null): string | null {
  if (!detail) return null;
  try {
    const parsed = JSON.parse(detail) as { city?: unknown };
    return typeof parsed.city === "string" ? parsed.city : null;
  } catch {
    return null;
  }
}

function ActivityTab({ data }: { data: PayRunDetail }) {
  const name = new Map(data.items.map((i) => [i.subjectId, i.name]));
  if (!data.audit.length) return <Empty description="No activity yet" />;
  return (
    <Card size="small">
      <Timeline
        items={data.audit.map((a) => ({
          key: a.id,
          children: (
            <div>
              <Text strong>{ACTION_LABEL[a.action] ?? a.action}</Text>
              {a.subjectId ? <Text> · {name.get(a.subjectId) ?? `#${a.subjectId}`}</Text> : null}
              {cityOf(a.detail) ? <Text> · {cityOf(a.detail)}</Text> : null}
              <div>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {dayjs(a.createdAt).format("DD MMM YYYY, HH:mm")}{a.actorName ? ` · ${a.actorName}` : ""}
                </Text>
              </div>
            </div>
          ),
        }))}
      />
    </Card>
  );
}
