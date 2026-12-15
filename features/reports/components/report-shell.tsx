"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { App, Button, Card, DatePicker, Space, Spin, Typography } from "antd";
import { ArrowLeftOutlined, FileExcelOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { downloadReportExcel, type ReportKind } from "../services/reports-service";

const { RangePicker } = DatePicker;
const { Text } = Typography;

export type DateRangeValue = [dayjs.Dayjs, dayjs.Dayjs];

/** Old reports defaulted to "this month so far". */
export function defaultRange(): DateRangeValue {
  return [dayjs().startOf("month"), dayjs()];
}

/**
 * Quick ranges for every report, so a month or a year is one click rather
 * than two trips through the calendar.
 */
function rangePresets(): { label: string; value: DateRangeValue }[] {
  // Worked out when the picker renders, not at load: a tab left open past
  // midnight would otherwise offer yesterday as "Today".
  return [
    { label: "Today", value: [dayjs().startOf("day"), dayjs()] },
    { label: "Last 7 days", value: [dayjs().subtract(6, "day").startOf("day"), dayjs()] },
    { label: "This month", value: [dayjs().startOf("month"), dayjs()] },
    { label: "Last month", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
    { label: "Last 3 months", value: [dayjs().subtract(2, "month").startOf("month"), dayjs()] },
    { label: "This year", value: [dayjs().startOf("year"), dayjs()] },
    { label: "Last year", value: [dayjs().subtract(1, "year").startOf("year"), dayjs().subtract(1, "year").endOf("year")] },
    { label: "This financial year", value: [financialYearStart(), dayjs()] },
    { label: "All time", value: allTimeRange() },
  ];
}

/**
 * From the first order on record (the old Jiffit's, imported) to today. Early
 * enough to take in all of it; a range starting before any data costs nothing.
 */
export function allTimeRange(): DateRangeValue {
  return [dayjs("2022-01-01"), dayjs()];
}

/** 1 April of the financial year we are in (India: April to March). */
function financialYearStart() {
  const now = dayjs();
  const year = now.month() >= 3 ? now.year() : now.year() - 1;
  return dayjs(`${year}-04-01`);
}

interface Props {
  title: string;
  /**
   * Which export the toolbar's Excel button should request. Omitted on a
   * report that has no export yet, which hides the button rather than
   * offering one that would hand back a different report's spreadsheet.
   */
  kind?: ReportKind;
  /** Report-specific filter values, sent alongside the date range on export. */
  exportParams?: Record<string, unknown>;
  range: DateRangeValue;
  onRangeChange: (range: DateRangeValue) => void;
  /** Report-specific selects, rendered next to the date picker. */
  filters?: ReactNode;
  onClear?: () => void;
  loading?: boolean;
  granularityNote?: string;
  children: ReactNode;
}

export function ReportShell({
  title, kind, exportParams, range, onRangeChange, filters, onClear, loading, granularityNote, children,
}: Props) {
  const { message } = App.useApp();
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (!kind) return;
    setExporting(true);
    try {
      await downloadReportExcel(kind, {
        dateFrom: range[0].format("YYYY-MM-DD"),
        dateTo: range[1].format("YYYY-MM-DD"),
        ...exportParams,
      });
    } catch {
      void message.error("Could not generate the Excel file");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <Space align="center">
          <Link href="/reports">
            <Button icon={<ArrowLeftOutlined />}>Reports</Button>
          </Link>
          <Text strong style={{ fontSize: 18 }}>{title}</Text>
          {granularityNote && <Text type="secondary">({granularityNote})</Text>}
        </Space>
        {kind && (
          <Button icon={<FileExcelOutlined />} loading={exporting} onClick={() => void handleExport()}>
            Export Excel
          </Button>
        )}
      </div>

      <Card size="small" style={{ marginBottom: 16 }}>
        <Space wrap>
          <RangePicker
            value={range}
            onChange={(dates) => dates?.[0] && dates?.[1] && onRangeChange([dates[0], dates[1]])}
            format="DD MMM YYYY"
            presets={rangePresets()}
            allowClear={false}
          />
          {filters}
          {onClear && <Button onClick={onClear}>Clear</Button>}
        </Space>
      </Card>

      <Spin spinning={Boolean(loading)}>{children}</Spin>
    </div>
  );
}
