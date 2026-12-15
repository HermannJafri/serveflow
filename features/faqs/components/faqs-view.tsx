"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import {
  App, Button, Drawer, Form, Input, InputNumber, Modal, Row, Space, Switch, Tag, Typography,
} from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { faqsService, type Faq } from "../services/faqs-service";

const { Text } = Typography;
const { TextArea } = Input;

export function FaqsView() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Faq | null>(null);
  const [form] = Form.useForm();

  const { data: faqs = [], isLoading } = useQuery({
    queryKey: ["faqs"],
    queryFn: () => faqsService.list(),
  });

  const createMut = useMutation({
    mutationFn: faqsService.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["faqs"] }); message.success("FAQ added"); close(); },
    onError: () => message.error("Failed to add FAQ"),
  });
  const updateMut = useMutation({
    mutationFn: ({ id, p }: { id: number; p: Partial<Faq> }) => faqsService.update(id, p),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["faqs"] }); message.success("Updated"); close(); },
    onError: () => message.error("Failed to update"),
  });
  const delMut = useMutation({
    mutationFn: (id: number) => faqsService.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["faqs"] }); message.success("Deleted"); },
  });
  const toggleMut = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      faqsService.update(id, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["faqs"] }),
  });

  function openCreate() {
    setEditing(null); form.resetFields();
    form.setFieldsValue({ isActive: true, sortOrder: 0 });
    setOpen(true);
  }
  function openEdit(f: Faq) {
    setEditing(f);
    form.setFieldsValue({ category: f.category, question: f.question, answer: f.answer, sortOrder: f.sortOrder, isActive: f.isActive });
    setOpen(true);
  }
  function close() { setOpen(false); setEditing(null); form.resetFields(); }
  async function submit() {
    const v = await form.validateFields();
    if (editing) updateMut.mutate({ id: editing.id, p: v });
    else createMut.mutate(v);
  }

  return (
    <div style={{ padding: "0 4px" }}>
      <Row justify="end" align="middle" style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>New FAQ</Button>
      </Row>

      <DataTable rowKey="id" dataSource={faqs} loading={isLoading} size="middle"
        pagination={{ pageSize: 20 }}
        scroll={{ x: "max-content", y: "calc(100vh - 320px)" }}
        columns={[
          { title: "Sort", dataIndex: "sortOrder", width: 60 },
          { title: "Category", dataIndex: "category", width: 130,
            render: (c: string | null) => c ? <Tag color="cyan">{c}</Tag> : <Text type="secondary">—</Text>,
          },
          { title: "Question", dataIndex: "question", render: (q: string) => <Text strong>{q}</Text> },
          { title: "Answer", dataIndex: "answer",
            render: (a: string) => <Text ellipsis={{ tooltip: a }} style={{ maxWidth: 320 }}>{a}</Text>,
          },
          { title: "Active", dataIndex: "isActive", width: 80,
            render: (v: boolean, r: Faq) =>
              <Switch checked={v} size="small"
                onChange={(c) => toggleMut.mutate({ id: r.id, isActive: c })}
              />,
          },
          { title: "", width: 80,
            render: (_: unknown, r: Faq) =>
              <Space>
                <Button icon={<EditOutlined />} size="small" onClick={() => openEdit(r)} />
                <Button icon={<DeleteOutlined />} size="small" danger
                  onClick={() => Modal.confirm({ title: "Delete this FAQ?", okType: "danger", onOk: () => delMut.mutate(r.id) })} />
              </Space>,
          },
        ]}
      />

      <Drawer
        open={open}
        title={editing ? "Edit FAQ" : "New FAQ"}
        onClose={close}
        size={480}
        destroyOnHidden
        extra={
          <Button
            type="primary"
            loading={createMut.isPending || updateMut.isPending}
            onClick={submit}
          >
            {editing ? "Save" : "Create"}
          </Button>
        }
      >
        <Form form={form} layout="vertical" className="dashboard-compact-form">
          <Form.Item name="category" label="Category (optional)" tooltip="Group related FAQs e.g. 'Attendance', 'Payments'">
            <Input placeholder="Attendance / Payments / Bookings ..." maxLength={80} />
          </Form.Item>
          <Form.Item name="question" label="Question" rules={[{ required: true }]}>
            <Input maxLength={300} />
          </Form.Item>
          <Form.Item name="answer" label="Answer" rules={[{ required: true }]}>
            <TextArea rows={4} showCount maxLength={2000} />
          </Form.Item>
          <Row gutter={12}>
            <Form.Item name="sortOrder" label="Sort Order">
              <InputNumber min={0} />
            </Form.Item>
            <Form.Item name="isActive" label="Active" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Row>
        </Form>
      </Drawer>
    </div>
  );
}
