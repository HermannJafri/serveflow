"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, DatePicker, Form, Modal, Select, Space, Typography } from "antd";
import { FileExcelOutlined, FilePdfOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { listActiveStates, listActiveCities, listActiveHubs } from "@/features/master/services/master-service";
import { listActiveCategories } from "@/features/catalog/services/catalog-service";
import {
  SALES_REPORT_STATUS_OPTIONS,
  downloadSalesReportExcel,
  downloadSalesReportPdf,
} from "../services/bookings-service";

const { RangePicker } = DatePicker;
const { Text } = Typography;

interface SalesReportFormValues {
  dateRange: [Dayjs, Dayjs];
  serviceCategoryIds?: number[];
  stateIds?: number[];
  cityIds?: number[];
  hubIds?: number[];
  statusCodes?: string[];
}

export function SalesReportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<SalesReportFormValues>();
  const [downloading, setDownloading] = useState<"pdf" | "xlsx" | null>(null);

  const { data: states = [] } = useQuery({ queryKey: ["states", "active"], queryFn: () => listActiveStates() });
  const { data: cities = [] } = useQuery({ queryKey: ["cities", "active"], queryFn: () => listActiveCities() });
  // With states picked, offer only their cities.
  const pickedStateIds = Form.useWatch("stateIds", form);
  const cityOptions = (pickedStateIds?.length ? cities.filter((c) => pickedStateIds.includes(c.stateId)) : cities)
    .map((c) => ({ value: c.id, label: c.name }));
  const { data: hubs = [] } = useQuery({ queryKey: ["hubs", "active"], queryFn: () => listActiveHubs() });
  const { data: categories = [] } = useQuery({ queryKey: ["categories", "active"], queryFn: () => listActiveCategories() });

  const download = async (format: "pdf" | "xlsx") => {
    try {
      const values = await form.validateFields();
      setDownloading(format);
      const filters = {
        dateFrom: values.dateRange[0].format("YYYY-MM-DD"),
        dateTo: values.dateRange[1].format("YYYY-MM-DD"),
        serviceCategoryIds: values.serviceCategoryIds,
        stateIds: values.stateIds,
        cityIds: values.cityIds,
        hubIds: values.hubIds,
        statusCodes: values.statusCodes,
      };
      await (format === "pdf" ? downloadSalesReportPdf(filters) : downloadSalesReportExcel(filters));
    } catch (err) {
      if (err instanceof Error) void message.error("Could not generate report");
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Modal
      rootClassName="booking-sales"
      title="Generate Sales Report"
      open={open}
      onCancel={onClose}
      width={640}
      footer={
        <Space wrap>
          <Button onClick={onClose}>Cancel</Button>
          <Button icon={<FileExcelOutlined />} loading={downloading === "xlsx"} onClick={() => download("xlsx")}>
            Download Excel
          </Button>
          <Button type="primary" icon={<FilePdfOutlined />} loading={downloading === "pdf"} onClick={() => download("pdf")}>
            Download PDF
          </Button>
        </Space>
      }
      destroyOnHidden
    >
      <Text type="secondary" style={{ display: "block", marginBottom: 16 }}>
        Pick a date range, then optionally narrow by status, service, state, city, or hub. Leave a filter empty to include everything for it.
      </Text>
      <Form
        form={form}
        layout="vertical"
        initialValues={{ dateRange: [dayjs().startOf("month"), dayjs()] }}
        onValuesChange={(changed: Partial<SalesReportFormValues>, all: SalesReportFormValues) => {
          // Changing the states drops any picked city outside them, or the
          // report would ask for a city in a state it then excludes.
          if (!("stateIds" in changed) || !all.stateIds?.length || !all.cityIds?.length) return;
          const keep = all.cityIds.filter((id) => all.stateIds!.includes(cities.find((c) => c.id === id)?.stateId ?? -1));
          if (keep.length !== all.cityIds.length) form.setFieldValue("cityIds", keep);
        }}
      >
        <Form.Item name="dateRange" label="Date Range" rules={[{ required: true, message: "Date range is required" }]}>
          <RangePicker
            classNames={{ popup: { root: "jf-desk-popup jf-home-calendar" } }}
            style={{ width: "100%" }}
            format="DD MMM YYYY"
            allowClear={false}
          />
        </Form.Item>
        <Form.Item name="statusCodes" label="Status">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All statuses"
            options={SALES_REPORT_STATUS_OPTIONS.map((s) => ({ value: s.code, label: s.label }))}
          />
        </Form.Item>
        <Form.Item name="serviceCategoryIds" label="Service">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All services"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
        </Form.Item>
        <Form.Item name="stateIds" label="State">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All states"
            options={states.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Form.Item>
        <Form.Item name="cityIds" label="City">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All cities"
            options={cityOptions}
          />
        </Form.Item>
        <Form.Item name="hubIds" label="Hub">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All hubs"
            options={hubs.map((h) => ({ value: h.id, label: h.name }))}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
