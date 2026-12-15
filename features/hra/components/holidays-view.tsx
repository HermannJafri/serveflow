"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Tag, Typography, type TableProps } from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { listActiveStates } from "@/features/master/services/master-service";
import { createHoliday, deleteHoliday, listHolidays, updateHoliday, type EditableHolidayType, type Holiday } from "../services/hra-service";

const { Title, Text } = Typography;
const WEEKDAYS = [
  { value: "MON", label: "Monday" },
  { value: "TUE", label: "Tuesday" },
  { value: "WED", label: "Wednesday" },
  { value: "THU", label: "Thursday" },
  { value: "FRI", label: "Friday" },
  { value: "SAT", label: "Saturday" },
  { value: "SUN", label: "Sunday" },
];

const TYPE_COLOR: Record<Holiday["type"], string> = {
  WEEKLY_HOLIDAY: "blue",
  PUBLIC_HOLIDAY: "red",
  CELEBRATION: "gold",
  NATIONAL: "red",
  REGIONAL: "blue",
  COMPANY:  "purple",
  OPTIONAL: "default",
};

const TYPE_LABEL: Record<Holiday["type"], string> = {
  WEEKLY_HOLIDAY: "Weekly holiday",
  PUBLIC_HOLIDAY: "Public holiday",
  CELEBRATION: "Celebration",
  NATIONAL: "Public holiday",
  REGIONAL: "Public holiday",
  COMPANY: "Weekly holiday",
  OPTIONAL: "Celebration",
};

export function HraHolidaysView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [year, setYear] = useState(dayjs().year());
  const [editing, setEditing] = useState<Holiday | null>(null);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();
  const selectedType = Form.useWatch("type", form);

  const { data: holidays = [], isLoading } = useQuery({
    queryKey: ["hra-holidays", year],
    queryFn:  () => listHolidays({ year }),
  });
  const { data: states = [] } = useQuery({ queryKey: ["states", "active"], queryFn: listActiveStates });

  const saveMut = useMutation({
    mutationFn: async (v: { date?: string; name: string; type: EditableHolidayType; weekday?: Holiday["weekday"]; stateId?: number }) => {
      if (editing) return updateHoliday(editing.id, v);
      return createHoliday(v);
    },
    onSuccess: () => {
      void message.success(editing ? "Holiday updated" : "Holiday added");
      setOpen(false);
      setEditing(null);
      form.resetFields();
      void qc.invalidateQueries({ queryKey: ["hra-holidays"] });
    },
  });

  const deleteMut = useMutation({
    mutationFn: deleteHoliday,
    onSuccess: () => {
      void message.success("Holiday removed");
      void qc.invalidateQueries({ queryKey: ["hra-holidays"] });
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setOpen(true);
  };

  const openEdit = (h: Holiday) => {
    setEditing(h);
    form.setFieldsValue({
      date:    dayjs(h.date),
      name:    h.name,
      type:    h.type,
      weekday: h.weekday ?? undefined,
      stateId: h.stateId,
    });
    setOpen(true);
  };

  const columns: TableProps<Holiday>["columns"] = [
    {
      title: "Date",
      dataIndex: "date",
      render: (d: string) => (
        <div>
          <Text strong>{dayjs(d).format("DD MMM YYYY")}</Text>
          <div><Text type="secondary" style={{ fontSize: 11 }}>{dayjs(d).format("dddd")}</Text></div>
        </div>
      ),
      width: 160,
    },
    { title: "Name", dataIndex: "name", render: (n: string) => <Text strong>{n}</Text> },
    {
      title: "Repeats",
      width: 120,
      render: (_, h) => h.type === "WEEKLY_HOLIDAY" && h.weekday
        ? <Tag color="purple">{WEEKDAYS.find((day) => day.value === h.weekday)?.label ?? h.weekday}</Tag>
        : <Text type="secondary">One date</Text>,
    },
    {
      title: "Type",
      dataIndex: "type",
      width: 110,
      render: (t: Holiday["type"]) => <Tag color={TYPE_COLOR[t]}>{TYPE_LABEL[t]}</Tag>,
    },
    {
      title: "State",
      width: 120,
      render: (_, h) => h.state?.name ?? <Text type="secondary">All states</Text>,
    },
    {
      title: "Actions",
      width: 140,
      render: (_, h) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(h)} />
          <Popconfirm title="Remove this holiday?" onConfirm={() => deleteMut.mutate(h.id)}>
            <Button size="small" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        {!hideHeader && (
          <div>
            <Title level={3} style={{ margin: 0 }}>Holiday Calendar</Title>
            <Text type="secondary">Weekly holidays, public holidays, and celebration days</Text>
          </div>
        )}
        <Space>
          <InputNumber min={2024} max={2035} value={year} onChange={(v) => v && setYear(v)} addonBefore="Year" />
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Add Holiday</Button>
        </Space>
      </div>

      <Card>
        <DataTable<Holiday> rowKey="id" loading={isLoading} dataSource={holidays} columns={columns} pagination={false} />
      </Card>

      <Modal
        title={editing ? "Edit Holiday" : "Add Holiday"}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMut.isPending}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(v) => saveMut.mutate({
            date:    v.type === "WEEKLY_HOLIDAY" ? undefined : v.date.format("YYYY-MM-DD"),
            name:    v.name,
            type:    v.type,
            weekday: v.type === "WEEKLY_HOLIDAY" ? v.weekday : null,
            stateId: v.stateId,
          })}
        >
          {selectedType === "WEEKLY_HOLIDAY" ? (
            <Form.Item name="weekday" label="Weekly Day" rules={[{ required: true }]}>
              <Select options={WEEKDAYS} placeholder="Select weekly off day" />
            </Form.Item>
          ) : (
            <Form.Item name="date" label="Date" rules={[{ required: true }]}>
              <DatePicker style={{ width: "100%" }} format="DD MMM YYYY" />
            </Form.Item>
          )}
          <Form.Item name="name" label="Holiday Name" rules={[{ required: true }]}>
            <Input placeholder="e.g. Republic Day" />
          </Form.Item>
          <Form.Item name="type" label="Type" rules={[{ required: true }]}>
            <Select options={[
              { label: "Weekly holiday", value: "WEEKLY_HOLIDAY" },
              { label: "Public holiday", value: "PUBLIC_HOLIDAY" },
              { label: "Celebration (not a holiday)", value: "CELEBRATION" },
            ]} />
          </Form.Item>
          <Form.Item name="stateId" label="State (optional)" extra="Leave blank if applies to all states">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="All states"
              options={states.map((state) => ({ value: state.id, label: `${state.name} (${state.code})` }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
