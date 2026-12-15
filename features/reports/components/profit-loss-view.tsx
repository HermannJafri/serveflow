"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, Input, InputNumber, Modal, Select, Space, Spin, Table, Tooltip, Typography } from "antd";
import type { TableProps } from "antd";
import { ArrowLeftOutlined, EditOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAccess } from "@/features/access/hooks/use-access";
import {
  getProfitLossReport,
  setProfitLossValue,
  type PnlCell,
  type PnlRow,
} from "../services/reports-service";
import { KpiTiles } from "./report-kpis";

const { Text } = Typography;

const NUM = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const fmt = (n: number) => NUM.format(Math.round(n));

/** The rows the sheet calls out: revenue and every total or profit. */
const STRONG = new Set(["revenue", "total_direct", "gross_profit", "total_operating", "ebitda", "ebit", "pat"]);

/** The financial year we are in: 2026 for April 2026 to March 2027. */
function currentFy() {
  const now = dayjs();
  return now.month() >= 3 ? now.year() : now.year() - 1;
}

const fyLabel = (y: number) => `FY ${y}-${String((y + 1) % 100).padStart(2, "0")}`;

interface Editing {
  row: PnlRow;
  month: string;
  cell: PnlCell;
}

export function ProfitLossView() {
  const { message } = App.useApp();
  const { can } = useAccess();
  const canEdit = can("reports.profit-loss.edit");
  const queryClient = useQueryClient();
  const [fy, setFy] = useState(currentFy());
  const [editing, setEditing] = useState<Editing | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState("");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["profit-loss", fy],
    queryFn: () => getProfitLossReport(fy),
  });

  const save = useMutation({
    mutationFn: setProfitLossValue,
    onSuccess: async () => {
      setEditing(null);
      await queryClient.invalidateQueries({ queryKey: ["profit-loss", fy] });
    },
    onError: () => void message.error("Couldn't save that number."),
  });

  const openEditor = (row: PnlRow, month: string) => {
    const cell = row.cells[month];
    setEditing({ row, month, cell });
    setAmount(cell.manual ? cell.manual.amount : cell.value);
    setNote(cell.manual?.note ?? "");
  };

  const fyOptions = useMemo(() => {
    const list: number[] = [];
    for (let y = currentFy(); y >= 2024; y--) list.push(y);
    return list.map((y) => ({ value: y, label: fyLabel(y) }));
  }, []);

  const columns: TableProps<PnlRow>["columns"] = useMemo(() => {
    if (!data) return [];
    const renderCell = (row: PnlRow, month: string) => {
      const cell = row.cells[month];
      const negative = cell.value < 0;
      const isPat = row.key === "pat";
      const color = isPat ? (negative ? "#cf1322" : "#389e0d") : negative ? "#cf1322" : undefined;
      const content = (
        <span style={{ color, fontWeight: STRONG.has(row.key) ? 600 : undefined }}>
          {cell.manual && <EditOutlined style={{ fontSize: 10, color: "#8c8c8c", marginRight: 4 }} />}
          {row.kind === "input" && cell.value === 0 && !cell.manual ? <Text type="secondary">—</Text> : fmt(cell.value)}
        </span>
      );
      if (row.kind === "total") return content;
      const tip = cell.manual
        ? `Typed in by hand${cell.manual.note ? `: ${cell.manual.note}` : ""}. Calculated amount: ${fmt(cell.auto ?? 0)}`
        : `Source: ${row.source ?? ""}`;
      return (
        <Tooltip title={tip}>
          <div
            style={{ cursor: canEdit ? "pointer" : "default", minHeight: 22 }}
            onClick={canEdit ? () => openEditor(row, month) : undefined}
          >
            {content}
          </div>
        </Tooltip>
      );
    };

    return [
      {
        title: "",
        dataIndex: "label",
        fixed: "left",
        width: 190,
        render: (label: string, row) => <Text strong={STRONG.has(row.key)}>{label}</Text>,
      },
      ...data.months.map((month) => ({
        title: (
          <span>
            {dayjs(`${month}-01`).format("MMM YY")}
            {data.warnings[month] && (
              <Tooltip title={data.warnings[month].join(". ")}>
                <Text type="warning"> *</Text>
              </Tooltip>
            )}
          </span>
        ),
        key: month,
        width: 105,
        align: "right" as const,
        render: (_: unknown, row: PnlRow) => renderCell(row, month),
      })),
      {
        title: "Total",
        key: "total",
        fixed: "right",
        width: 120,
        align: "right" as const,
        render: (_: unknown, row: PnlRow) => (
          <Text strong style={{ color: row.total < 0 ? "#cf1322" : undefined }}>{fmt(row.total)}</Text>
        ),
      },
    ];
  }, [data, canEdit]);

  const total = (key: string) => data?.rows.find((r) => r.key === key)?.total ?? 0;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, gap: 12, flexWrap: "wrap" }}>
        <Space align="center">
          <Link href="/reports">
            <Button icon={<ArrowLeftOutlined />}>Reports</Button>
          </Link>
          <Text strong style={{ fontSize: 18 }}>Profit &amp; Loss</Text>
        </Space>
        <Select value={fy} options={fyOptions} onChange={setFy} style={{ width: 140 }} />
      </div>

      {isError && <Alert type="error" showIcon message="Couldn't load the P&L." style={{ marginBottom: 16 }} />}

      <Spin spinning={isLoading}>
        {data && (
          <>
            <div style={{ marginBottom: 16 }}>
              <KpiTiles
                items={[
                  { label: `Revenue, ${fyLabel(fy)}`, value: `₹${fmt(total("revenue"))}`, color: "navy" },
                  { label: "Gross Profit", value: `₹${fmt(total("gross_profit"))}`, color: "info" },
                  { label: "EBITDA", value: `₹${fmt(total("ebitda"))}`, color: "orange" },
                  { label: "PAT", value: `₹${fmt(total("pat"))}`, color: total("pat") < 0 ? "red" : "green" },
                ]}
              />
            </div>
            <Card size="small">
              <Text type="secondary" style={{ display: "block", marginBottom: 8 }}>
                Numbers come from bookings, pay runs and expenses.{" "}
                <EditOutlined style={{ fontSize: 11 }} /> marks a number typed in by hand.
                {canEdit ? " Click any line's month to type a number in or restore the calculated amount." : ""}
                {Object.keys(data.warnings).length > 0 && " * The pay run for that month is not locked yet."}
              </Text>
              <Table<PnlRow>
                rowKey="key"
                size="small"
                columns={columns}
                dataSource={data.rows}
                pagination={false}
                scroll={{ x: 190 + 105 * 12 + 120 }}
                onRow={(row) => ({ style: row.kind === "total" ? { background: "rgba(0,0,0,0.03)" } : undefined })}
              />
            </Card>
          </>
        )}
      </Spin>

      <Modal
        open={editing != null}
        title={editing ? `${editing.row.label}, ${dayjs(`${editing.month}-01`).format("MMMM YYYY")}` : ""}
        onCancel={() => setEditing(null)}
        footer={
          editing && [
            editing.cell.manual && (
              <Button
                key="auto"
                loading={save.isPending}
                onClick={() => save.mutate({ month: editing.month, lineKey: editing.row.key, amount: null })}
              >
                Use the calculated amount (₹{fmt(editing.cell.auto ?? 0)})
              </Button>
            ),
            <Button key="cancel" onClick={() => setEditing(null)}>Cancel</Button>,
            <Button
              key="save"
              type="primary"
              loading={save.isPending}
              disabled={amount == null}
              onClick={() => save.mutate({ month: editing.month, lineKey: editing.row.key, amount, note: note || null })}
            >
              Save
            </Button>,
          ]
        }
      >
        {editing && (
          <Space direction="vertical" style={{ width: "100%" }}>
            <Text type="secondary">
              Calculated from {editing.row.source?.replace(/^From /, "") ?? "its records"}: ₹{fmt(editing.cell.auto ?? 0)}.
              A number typed here is used instead.
            </Text>
            <InputNumber<number>
              style={{ width: "100%" }}
              prefix="₹"
              value={amount}
              onChange={(v) => setAmount(v)}
              formatter={(v) => (v == null || v === ("" as unknown) ? "" : NUM.format(Number(v)))}
              parser={(v) => Number(String(v ?? "").replace(/[^\d.-]/g, ""))}
              autoFocus
            />
            <Input placeholder="Note (optional)" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
          </Space>
        )}
      </Modal>
    </div>
  );
}
