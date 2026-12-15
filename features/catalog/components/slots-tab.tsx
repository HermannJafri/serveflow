import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Space,
  Switch,
  Tag,
  TimePicker,
  Typography,
  type TableProps,
} from "antd";
import { ClockCircleOutlined, DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { toSlug } from "@/lib/utils/slug";
import { calculateHours } from "@/lib/utils/time";
import { formatTime12h } from "@/lib/utils/format-time";
import type { TimeSlot } from "../types";
import {
  createSlot,
  deleteSlot,
  listSlots,
  toggleSlot,
  updateSlot,
} from "../services/catalog-service";

const { Text } = Typography;

interface SlotFormValues {
  name: string;
  slug: string;
  fromTime: Dayjs;
  toTime: Dayjs;
}

export function SlotsTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TimeSlot | null>(null);
  const [form] = Form.useForm<SlotFormValues>();

  const { data: slots = [], isLoading } = useQuery({
    queryKey: ["slots"],
    queryFn: listSlots,
  });

  const invalidateSlots = () => {
    void queryClient.invalidateQueries({ queryKey: ["slots"] });
  };

  const saveMutation = useMutation({
    mutationFn: (values: SlotFormValues) => {
      const payload = {
        ...values,
        fromTime: values.fromTime.format("HH:mm"),
        toTime: values.toTime.format("HH:mm"),
      };

      return editing ? updateSlot(editing.id, payload) : createSlot(payload);
    },
    onSuccess: () => {
      void message.success(editing ? "Slot updated" : "Slot created");
      setOpen(false);
      setEditing(null);
      form.resetFields();
      invalidateSlots();
    },
    onError: () => {
      void message.error("Failed. Slug may already be taken");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleSlot,
    onSuccess: invalidateSlots,
    onError: () => {
      void message.error("Toggle failed");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSlot,
    onSuccess: () => {
      void message.success("Slot deleted");
      invalidateSlots();
    },
    onError: () => {
      void message.error("Delete failed");
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setOpen(true);
  };

  const openEdit = (slot: TimeSlot) => {
    setEditing(slot);
    form.setFieldsValue({
      name: slot.name,
      slug: slot.slug,
      fromTime: dayjs(slot.fromTime, "HH:mm"),
      toTime: dayjs(slot.toTime, "HH:mm"),
    });
    setOpen(true);
  };

  const columns: TableProps<TimeSlot>["columns"] = [
    { title: "Slot Name", dataIndex: "name", render: (name: string) => <Text strong>{name}</Text> },
    { title: "Slug", dataIndex: "slug", render: (slug: string) => <Text type="secondary">{slug}</Text> },
    {
      title: "From",
      dataIndex: "fromTime",
      width: 90,
      render: (time: string) => <Tag icon={<ClockCircleOutlined />}>{formatTime12h(time)}</Tag>,
    },
    {
      title: "To",
      dataIndex: "toTime",
      width: 90,
      render: (time: string) => <Tag icon={<ClockCircleOutlined />}>{formatTime12h(time)}</Tag>,
    },
    {
      title: "Total Hours",
      width: 110,
      render: (_, slot) => <Tag color="purple">{calculateHours(slot.fromTime, slot.toTime)}</Tag>,
    },
    {
      title: "Active",
      dataIndex: "isActive",
      width: 80,
      render: (isActive: boolean, slot) => (
        <Popconfirm title="Toggle this slot?" onConfirm={() => toggleMutation.mutate(slot.id)}>
          <Switch checked={isActive} size="small" />
        </Popconfirm>
      ),
    },
    {
      title: "",
      width: 90,
      render: (_, slot) => (
        <Space size={0}>
          <Button type="text" icon={<EditOutlined />} onClick={() => openEdit(slot)} />
          <Popconfirm
            title="Delete this slot?"
            description="This action cannot be undone."
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => deleteMutation.mutate(slot.id)}
          >
            <Button type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="toolbar-row">
        <Text type="secondary">Define available booking time windows.</Text>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          Add Slot
        </Button>
      </div>

      <DataTable
        rowKey="id"
        dataSource={slots}
        loading={isLoading}
        size="small"
        pagination={false}
        columns={columns}
      />

      <Drawer
        title={editing ? "Edit Slot" : "Add Time Slot"}
        open={open}
        size={440}
        onClose={() => {
          setOpen(false);
          setEditing(null);
          form.resetFields();
        }}
        extra={
          <Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>
            {editing ? "Save Changes" : "Create"}
          </Button>
        }
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item
            name="name"
            label="Slot Name"
            rules={[{ required: true, message: "Name is required" }]}
            extra="e.g. Morning, Afternoon, Evening"
          >
            <Input
              placeholder="e.g. Morning"
              onChange={(event) => {
                if (!editing) {
                  form.setFieldValue("slug", toSlug(event.target.value));
                }
              }}
            />
          </Form.Item>
          <Form.Item
            name="slug"
            label="Slug"
            rules={[
              { required: true },
              { pattern: /^[a-z0-9-]+$/, message: "Lowercase, numbers, hyphens only" },
            ]}
          >
            <Input placeholder="e.g. morning" />
          </Form.Item>
          <Form.Item label="Time Range" style={{ marginBottom: 0 }}>
            <Space style={{ width: "100%" }}>
              <Form.Item
                name="fromTime"
                label="From"
                rules={[{ required: true, message: "Required" }]}
                style={{ flex: 1 }}
              >
                <TimePicker format="h:mm A" minuteStep={15} style={{ width: "100%" }} />
              </Form.Item>
              <Form.Item
                name="toTime"
                label="To"
                rules={[{ required: true, message: "Required" }]}
                style={{ flex: 1 }}
              >
                <TimePicker format="h:mm A" minuteStep={15} style={{ width: "100%" }} />
              </Form.Item>
            </Space>
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
