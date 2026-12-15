"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, DatePicker, Modal, Select, Space, Tag, Tooltip, Typography, InputNumber, type TableProps } from "antd";
import { DownloadOutlined, EyeOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import apiClient from "@/services/api/client";
import { DataTable } from "@/components/shared/data-table";
import {
  downloadInvoiceRegistryExcel,
  getInvoiceRegistryStatuses,
  listInvoiceRegistry,
  viewLegacyInvoicePdf,
} from "../services/invoices-service";
import type { InvoiceRegistryFilter, InvoiceRegistryRow } from "../types";

const { Text } = Typography;

interface City {
  id: number;
  name: string;
}

const STATUS_COLOR: Record<string, string> = {
  PAID: "green",
  UNPAID: "red",
  PARTIALLY_PAID: "gold",
  CANCELED: "default",
  NEW: "blue",
  CREATED: "blue",
};

const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

export function InvoicesView() {
  const { message } = App.useApp();
  const [invoiceId, setInvoiceId] = useState<number | undefined>();
  const [bookingId, setBookingId] = useState<number | undefined>();
  const [cityId, setCityId] = useState<number | undefined>();
  const [type, setType] = useState<InvoiceRegistryFilter["type"] | undefined>();
  const [status, setStatus] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [viewingId, setViewingId] = useState<number | null>(null);

  const filter: InvoiceRegistryFilter = { invoiceId, bookingId, cityId, type, status, page, limit: 20 };

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-active"],
    queryFn: () => apiClient.get<{ data: City[] }>("/geography/cities", { params: { active: "true" } }).then((r) => r.data.data),
  });

  const { data: statuses = [] } = useQuery({
    queryKey: ["invoice-registry-statuses"],
    queryFn: getInvoiceRegistryStatuses,
    staleTime: 5 * 60_000,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["invoice-registry", filter],
    queryFn: () => listInvoiceRegistry(filter),
  });

  const columns: TableProps<InvoiceRegistryRow>["columns"] = useMemo(
    () => [
      { title: "Invoice ID", dataIndex: "id", width: 110, fixed: "left" },
      {
        title: "Billed To",
        dataIndex: "billedTo",
        width: 220,
        render: (_: string | null, row) => (
          <div>
            <div>{row.billedTo || <Text type="secondary">—</Text>}</div>
            {row.legacyOrderRef != null && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {row.isSubscription ? "PKG" : "ST"}# {row.legacyOrderRef}
              </Text>
            )}
          </div>
        ),
      },
      { title: "Service", dataIndex: "service", width: 200, render: (v: string | null) => v || <Text type="secondary">—</Text> },
      { title: "City", dataIndex: "cityName", width: 130, render: (v: string | null) => v || <Text type="secondary">—</Text> },
      {
        title: "Amount",
        dataIndex: "amount",
        width: 120,
        align: "right",
        render: (v: number) => INR.format(v),
      },
      {
        title: "Invoice Date",
        dataIndex: "invoiceDate",
        width: 120,
        render: (v: string | null) => (v ? dayjs(v).format("DD MMM YYYY") : "—"),
      },
      {
        title: "Status",
        dataIndex: "status",
        width: 130,
        render: (v: string | null) => (v ? <Tag color={STATUS_COLOR[v] ?? "default"}>{v}</Tag> : <Text type="secondary">Unknown</Text>),
      },
      {
        title: "Payment Mode",
        dataIndex: "paymentMode",
        width: 140,
        render: (v: string | null) => v || <Text type="secondary">—</Text>,
      },
      {
        title: "Action",
        key: "action",
        width: 90,
        fixed: "right",
        render: (_: unknown, row) => (
          <Tooltip title="View printable invoice">
            <Button
              size="small"
              icon={<EyeOutlined />}
              loading={viewingId === row.id}
              onClick={async () => {
                setViewingId(row.id);
                try {
                  await viewLegacyInvoicePdf(row.id);
                } catch {
                  void message.error("Couldn't open this invoice.");
                } finally {
                  setViewingId(null);
                }
              }}
            >
              View
            </Button>
          </Tooltip>
        ),
      },
    ],
    [message, viewingId],
  );

  // Export asks which invoice dates to take first; the list's own filters
  // (city, type, status…) go with it. No range exports every date.
  const [exportOpen, setExportOpen] = useState(false);
  const [exportRange, setExportRange] = useState<[Dayjs, Dayjs] | null>([dayjs().startOf("month"), dayjs()]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadInvoiceRegistryExcel({
        invoiceId, bookingId, cityId, type, status,
        dateFrom: exportRange?.[0].format("YYYY-MM-DD"),
        dateTo: exportRange?.[1].format("YYYY-MM-DD"),
      });
      setExportOpen(false);
    } catch {
      void message.error("Couldn't export invoices.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div>
      <div className="toolbar-row">
        <div className="toolbar-filters">
          <InputNumber
            placeholder="Invoice Id"
            style={{ width: 130 }}
            value={invoiceId}
            onChange={(v) => { setPage(1); setInvoiceId(v ?? undefined); }}
          />
          <InputNumber
            placeholder="Booking Id"
            style={{ width: 130 }}
            value={bookingId}
            onChange={(v) => { setPage(1); setBookingId(v ?? undefined); }}
          />
          <Select
            allowClear
            placeholder="All Cities"
            style={{ width: 160 }}
            value={cityId}
            onChange={(v) => { setPage(1); setCityId(v); }}
            options={cities.map((c) => ({ value: c.id, label: c.name }))}
          />
          <Select
            allowClear
            placeholder="Select Type"
            style={{ width: 130 }}
            value={type}
            onChange={(v) => { setPage(1); setType(v); }}
            options={[
              { value: "SUB", label: "Package" },
              { value: "ST", label: "Single" },
            ]}
          />
          <Select
            allowClear
            placeholder="Select Status"
            style={{ width: 160 }}
            value={status}
            onChange={(v) => { setPage(1); setStatus(v); }}
            options={statuses.map((s) => ({ value: s, label: s }))}
          />
        </div>
        <Space>
          <Button icon={<DownloadOutlined />} onClick={() => setExportOpen(true)}>
            Export Invoices
          </Button>
        </Space>
      </div>

      <Modal
        title="Export invoices"
        open={exportOpen}
        onCancel={() => setExportOpen(false)}
        okText="Download Excel"
        okButtonProps={{ icon: <DownloadOutlined />, loading: exporting }}
        onOk={() => void handleExport()}
        destroyOnHidden
      >
        <Space direction="vertical" style={{ width: "100%" }}>
          <Text type="secondary">Invoice dates to include. Clear it to export every date.</Text>
          <DatePicker.RangePicker
            style={{ width: "100%" }}
            format="DD MMM YYYY"
            value={exportRange}
            onChange={(dates) => setExportRange(dates?.[0] && dates?.[1] ? [dates[0], dates[1]] : null)}
            presets={[
              { label: "This month", value: [dayjs().startOf("month"), dayjs()] },
              { label: "Last month", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
              { label: "This year", value: [dayjs().startOf("year"), dayjs()] },
              {
                label: "This financial year",
                value: [dayjs(`${dayjs().month() >= 3 ? dayjs().year() : dayjs().year() - 1}-04-01`), dayjs()],
              },
            ]}
          />
          <Text type="secondary" style={{ fontSize: 12 }}>
            The city, type and status chosen above are applied too.
          </Text>
        </Space>
      </Modal>

      <DataTable<InvoiceRegistryRow>
        rowKey="id"
        loading={isLoading}
        columns={columns}
        dataSource={data?.invoices ?? []}
        pagination={{
          current: data?.page ?? page,
          pageSize: data?.limit ?? 20,
          total: data?.total ?? 0,
          showSizeChanger: false,
          onChange: (p) => setPage(p),
        }}
      />
    </div>
  );
}
