"use client";

import { localLink } from "@/lib/app-mode";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import {
  App, Button, DatePicker, Drawer, Form, Input, Modal, Row, Select, Space, Tag, Typography, Upload,
} from "antd";
import {
  DeleteOutlined, EditOutlined, EyeOutlined, FilePdfOutlined,
  FileImageOutlined, PlusOutlined, UploadOutlined,
} from "@ant-design/icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { UploadFile } from "antd";
import dayjs from "dayjs";
import { listHeroes } from "@/features/heroes/services/heroes-service";
import {
  certificatesService, type HeroCertificate, type CreateCertificatePayload,
} from "../services/certificates-service";

const { Text } = Typography;
const { TextArea } = Input;

interface HeroLite { id: number; name: string | null; phone: string }

export function CertificatesTab() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [editing, setEditing] = useState<HeroCertificate | null>(null);
  const [form] = Form.useForm();

  const { data: certs = [], isLoading } = useQuery({
    queryKey: ["certificates"],
    queryFn: () => certificatesService.list(),
  });

  // Heroes a certificate can go to: verified and active (the list allows 500).
  const { data: heroesResult } = useQuery({
    queryKey: ["heroes-for-cert", "active"],
    queryFn: () => listHeroes({ limit: 500, accountState: "ACTIVE" }),
  });
  const heroes: HeroLite[] = ((heroesResult as { heroes?: HeroLite[] } | undefined)?.heroes ?? []) as HeroLite[];

  const createMut = useMutation({
    mutationFn: (p: CreateCertificatePayload) => certificatesService.create(p),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["certificates"] }); message.success("Certificate uploaded"); close(); },
    onError: () => message.error("Failed to upload"),
  });
  const updateMut = useMutation({
    mutationFn: ({ id, p }: { id: number; p: Partial<HeroCertificate> }) =>
      certificatesService.update(id, p as never),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["certificates"] }); message.success("Updated"); close(); },
  });
  const delMut = useMutation({
    mutationFn: (id: number) => certificatesService.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["certificates"] }); message.success("Deleted"); },
  });

  function openCreate() {
    setEditing(null); setFileList([]); form.resetFields();
    setModalOpen(true);
  }
  function openEdit(c: HeroCertificate) {
    setEditing(c); setFileList([]);
    form.setFieldsValue({
      heroId: c.heroId,
      title: c.title,
      description: c.description,
      issuedDate: c.issuedDate ? dayjs(c.issuedDate) : null,
      validUntil: c.validUntil ? dayjs(c.validUntil) : null,
    });
    setModalOpen(true);
  }
  function close() { setModalOpen(false); setEditing(null); setFileList([]); form.resetFields(); }

  async function submit() {
    const v = await form.validateFields();
    const payload = {
      heroId: v.heroId,
      title: v.title,
      description: v.description,
      issuedDate: v.issuedDate ? dayjs(v.issuedDate).format("YYYY-MM-DD") : undefined,
      validUntil: v.validUntil ? dayjs(v.validUntil).format("YYYY-MM-DD") : undefined,
    };
    if (editing) {
      updateMut.mutate({ id: editing.id, p: payload as never });
      return;
    }
    const file = fileList[0]?.originFileObj;
    if (!file) {
      message.error("Please attach a certificate file (image or PDF)");
      return;
    }
    createMut.mutate({ ...payload, file } as CreateCertificatePayload);
  }

  const columns = [
    { title: "Hero", width: 200,
      render: (_: unknown, r: HeroCertificate) =>
        <Space direction="vertical" size={0}>
          <Text strong>{r.hero?.name ?? "—"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.hero?.phone}</Text>
        </Space>,
    },
    { title: "Title", dataIndex: "title", render: (t: string, r: HeroCertificate) =>
        <Space direction="vertical" size={0}>
          <Text strong>{t}</Text>
          {r.description && <Text type="secondary" style={{ fontSize: 12 }} ellipsis={{ tooltip: r.description }}>{r.description}</Text>}
        </Space>,
    },
    { title: "Type", dataIndex: "fileType", width: 90,
      render: (t: string) => t === "PDF"
        ? <Tag color="red" icon={<FilePdfOutlined />}>PDF</Tag>
        : <Tag color="purple" icon={<FileImageOutlined />}>Image</Tag>,
    },
    { title: "Issued", dataIndex: "issuedDate", width: 110,
      render: (d: string | null) => d ? dayjs(d).format("DD MMM YYYY") : <Text type="secondary">—</Text>,
    },
    { title: "Valid Until", dataIndex: "validUntil", width: 110,
      render: (d: string | null) => d ? dayjs(d).format("DD MMM YYYY") : <Text type="secondary">—</Text>,
    },
    { title: "Active", dataIndex: "isActive", width: 80,
      render: (v: boolean) => v ? <Tag color="green">Active</Tag> : <Tag>Hidden</Tag>,
    },
    { title: "", width: 130,
      render: (_: unknown, r: HeroCertificate) =>
        <Space>
          <Button icon={<EyeOutlined />} size="small" onClick={() => {
            const url = localLink(r.fileUrl);
            if (url) window.open(url, "_blank", "noopener,noreferrer");
          }} />
          <Button icon={<EditOutlined />} size="small" onClick={() => openEdit(r)} />
          <Button icon={<DeleteOutlined />} size="small" danger
            onClick={() => Modal.confirm({ title: "Delete this certificate?", okType: "danger", onOk: () => delMut.mutate(r.id) })} />
        </Space>,
    },
  ];

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <div>
          <Text style={{ fontSize: 15, fontWeight: 600 }}>Hero Certificates</Text>
          <div><Text type="secondary" style={{ fontSize: 12 }}>Upload certificates (image or PDF) for individual heroes. They will see them in the Hero App.</Text></div>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>Upload Certificate</Button>
      </Row>

      <DataTable rowKey="id" dataSource={certs} columns={columns} loading={isLoading}
        size="middle" scroll={{ x: "max-content", y: "calc(100vh - 380px)" }}
        pagination={{ pageSize: 20 }}
      />

      <Drawer
        open={modalOpen}
        title={editing ? "Edit Certificate" : "Upload Certificate"}
        onClose={close}
        size={480}
        destroyOnHidden
        extra={
          <Button
            type="primary"
            loading={createMut.isPending || updateMut.isPending}
            onClick={submit}
          >
            {editing ? "Save" : "Upload"}
          </Button>
        }
      >
        <Form form={form} layout="vertical" className="dashboard-compact-form">
          <Form.Item name="heroId" label="Hero" rules={[{ required: true }]}>
            <Select showSearch optionFilterProp="children"
              placeholder="Search hero by name or phone"
              disabled={!!editing}
            >
              {heroes.map((h) => (
                <Select.Option key={h.id} value={h.id}>
                  {h.name ?? "—"} · {h.phone}
                </Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="title" label="Title" rules={[{ required: true }]}>
            <Input placeholder="e.g. Professional AC Repair Certification" maxLength={200} />
          </Form.Item>
          <Form.Item name="description" label="Description (optional)">
            <TextArea rows={2} maxLength={500} />
          </Form.Item>
          <Row gutter={12}>
            <Form.Item name="issuedDate" label="Issued Date">
              <DatePicker style={{ width: 200 }} />
            </Form.Item>
            <Form.Item name="validUntil" label="Valid Until">
              <DatePicker style={{ width: 200 }} />
            </Form.Item>
          </Row>
          {!editing && (
            <Form.Item label="Certificate File (image or PDF)" required>
              <Upload listType="picture"
                fileList={fileList}
                beforeUpload={() => false}
                onChange={({ fileList: fl }) => setFileList(fl.slice(-1))}
                accept="image/*,application/pdf"
                maxCount={1}
              >
                <Button icon={<UploadOutlined />}>Select File</Button>
              </Upload>
            </Form.Item>
          )}
        </Form>
      </Drawer>
    </div>
  );
}
