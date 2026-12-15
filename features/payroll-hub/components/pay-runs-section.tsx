"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Card, DatePicker, Empty, Modal, Segmented, Skeleton, Typography, type TableProps } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { listPayRuns, openPayRun, type PayGroup, type PayRun } from "../services/payroll-hub-service";
import { usePayrollCity } from "./payroll-city";
import { RunStatusTag, SectionTitle, groupLabel, money, monthLabel } from "./shared";

const { Text } = Typography;

/** Every pay run, newest first, and the way to start one. */
export function PayRunsSection({ onOpenRun }: { onOpenRun: (id: number) => void }) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [year, setYear] = useState<Dayjs>(() => dayjs());
  const [group, setGroup] = useState<"ALL" | PayGroup>("ALL");
  const [startOpen, setStartOpen] = useState(false);
  // A month is paid once it is over, so the latest one that can be started is last month.
  const [startMonth, setStartMonth] = useState<Dayjs>(() => dayjs().subtract(1, "month").startOf("month"));
  const [startGroup, setStartGroup] = useState<PayGroup>("EMPLOYEE");

  const cityId = usePayrollCity();
  const { data = [], isLoading } = useQuery({ queryKey: ["pay-runs", year.year(), cityId], queryFn: () => listPayRuns(year.year(), cityId) });

  const start = useMutation({
    mutationFn: () => openPayRun(startGroup, startMonth.year(), startMonth.month() + 1),
    onSuccess: (run) => {
      setStartOpen(false);
      void qc.invalidateQueries({ queryKey: ["pay-runs"] });
      void qc.invalidateQueries({ queryKey: ["payroll-overview"] });
      onOpenRun(run.id);
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not start the pay run")),
  });

  const rows = data.filter((r) => group === "ALL" || r.group === group);
  const columns: TableProps<PayRun>["columns"] = [
    { title: "Month", render: (_, r) => <Text strong>{monthLabel(r.year, r.month)}</Text> },
    { title: "Group", dataIndex: "group", render: (g: PayGroup) => groupLabel(g) },
    { title: "Status", dataIndex: "status", render: (s: PayRun["status"]) => <RunStatusTag status={s} /> },
    { title: "People", dataIndex: "headcount", align: "right" },
    { title: "Gross", dataIndex: "grossTotal", align: "right", render: (v: number) => money(v), responsive: ["md" as const] },
    { title: "Net pay", dataIndex: "netTotal", align: "right", render: (v: number) => <Text strong>{money(v)}</Text> },
    {
      title: "Last step",
      responsive: ["lg" as const],
      render: (_, r) => {
        const when = r.paidAt ?? r.lockedAt ?? r.submittedAt ?? r.computedAt ?? r.createdAt;
        return <Text type="secondary">{when ? dayjs(when).format("DD MMM YYYY") : "—"}</Text>;
      },
    },
  ];

  return (
    <div>
      <SectionTitle
        title="Pay runs"
        subtitle="Each month's payroll for staff and for heroes, from draft to paid"
        extra={<Button type="primary" icon={<PlusOutlined />} onClick={() => setStartOpen(true)}>Start a pay run</Button>}
      />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        <DatePicker picker="year" value={year} allowClear={false} onChange={(v) => v && setYear(v)} />
        <Segmented
          value={group}
          onChange={(v) => setGroup(v as typeof group)}
          options={[{ label: "All", value: "ALL" }, { label: "Staff", value: "EMPLOYEE" }, { label: "Heroes", value: "HERO" }]}
        />
      </div>
      <Card styles={{ body: { padding: 0 } }}>
        {isLoading ? (
          <div style={{ padding: 20 }}><Skeleton active /></div>
        ) : (
          <DataTable<PayRun>
            rowKey="id"
            dataSource={rows}
            columns={columns}
            pagination={false}
            scroll={{ x: "max-content" }}
            onRow={(r) => ({ onClick: () => onOpenRun(r.id), style: { cursor: "pointer" } })}
            locale={{ emptyText: <Empty description={`No pay runs in ${year.year()}`} /> }}
          />
        )}
      </Card>

      <Modal
        title="Start a pay run"
        open={startOpen}
        onCancel={() => setStartOpen(false)}
        okText="Start and calculate"
        confirmLoading={start.isPending}
        onOk={() => start.mutate()}
        destroyOnHidden
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div>
            <Text type="secondary">Who</Text>
            <Segmented block value={startGroup} onChange={(v) => setStartGroup(v as PayGroup)} options={[{ label: "Staff", value: "EMPLOYEE" }, { label: "Heroes", value: "HERO" }]} />
          </div>
          <div>
            <Text type="secondary">Month</Text>
            <DatePicker
              picker="month"
              value={startMonth}
              allowClear={false}
              onChange={(v) => v && setStartMonth(v.startOf("month"))}
              disabledDate={(d) => !d.isBefore(dayjs().startOf("month"), "month")}
              style={{ width: "100%" }}
              format="MMMM YYYY"
            />
          </div>
          <Text type="secondary" style={{ fontSize: 12.5 }}>
            Everyone on payroll is calculated from attendance, their components, structure and (for heroes) incentives and penalties.
            If this month already has a run, it opens instead. A month can be started once it is over —
            {" "}{dayjs().format("MMMM")} from {dayjs().add(1, "month").startOf("month").format("D MMM")}.
          </Text>
        </div>
      </Modal>
    </div>
  );
}
