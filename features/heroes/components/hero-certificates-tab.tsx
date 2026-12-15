"use client";

import { useState } from "react";
import {
  App, Button, DatePicker, Empty, Form, Input, Modal, Popconfirm, Space, Table, Tag, Typography, Upload,
} from "antd";
import {
  DeleteOutlined, EyeOutlined, FileImageOutlined, FilePdfOutlined, PlusOutlined, UploadOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UploadFile } from "antd";
import dayjs from "dayjs";
import {
  certificatesService, type HeroCertificate,
} from "@/features/social/services/certificates-service";

const { Text } = Typography;
const { TextArea } = Input;

/**
 * One hero's certificates, on that hero's own screen.
 *
 * The same records are listed all together under Social Posts, which is where
 * somebody goes to see every certificate at once. This is the other question —
 * what has this hero got — and it is asked while looking at the hero, so it is
 * answered here, beside their skills and documents.
 *
 * No hero picker: the hero is the screen you are on. The shared list keeps its
 * picker, because there the hero is the thing being chosen.
 */
export function HeroCertificatesTab({ heroId }: { heroId: number }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [form] = Form.useForm();

  const { data: certificates = [], isLoading } = useQuery({
    queryKey: ["certificates", heroId],
    queryFn: () => certificatesService.list(heroId),
  });

  function close() {
    setOpen(false);
    setFileList([]);
    form.resetFields();
  }

  const createMutation = useMutation({
    mutationFn: (values: Record<string, unknown>) => {
      const file = fileList[0]?.originFileObj;
      if (!file) throw new Error("NO_FILE");
      return certificatesService.create({
        heroId,
        title: values["title"] as string,
        description: (values["description"] as string) || undefined,
        issuedDate: values["issuedDate"]
          ? dayjs(values["issuedDate"] as string).format("YYYY-MM-DD")
          : undefined,
        validUntil: values["validUntil"]
          ? dayjs(values["validUntil"] as string).format("YYYY-MM-DD")
          : undefined,
        file,
      });
    },
    onSuccess: () => {
      void message.success("Certificate uploaded");
      void queryClient.invalidateQueries({ queryKey: ["certificates"] });
      close();
    },
    onError: (error: unknown) => {
      void message.error(
        error instanceof Error && error.message === "NO_FILE"
          ? "Choose the certificate file first."
          : "Could not upload that certificate",
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => certificatesService.remove(id),
    onSuccess: () => {
      void message.success("Certificate removed");
      void queryClient.invalidateQueries({ queryKey: ["certificates"] });
    },
    onError: () => void message.error("Could not remove that certificate"),
  });

  return (
    <>
      <Space style={{ width: "100%", justifyContent: "space-between", marginBottom: 12 }}>
        <Text type="secondary">
          The hero sees these in the Hero App.
        </Text>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
          Add Certificate
        </Button>
      </Space>

      <Table<HeroCertificate>
        rowKey="id"
        size="small"
        loading={isLoading}
        dataSource={certificates}
        pagination={false}
        locale={{
          emptyText: <Empty description="No certificates for this hero yet" />,
        }}
        columns={[
          {
            title: "Certificate",
            key: "title",
            render: (_, row) => (
              <Space>
                {row.fileType === "PDF" ? <FilePdfOutlined /> : <FileImageOutlined />}
                <div>
                  <div>{row.title}</div>
                  {row.description ? (
                    <Text type="secondary" style={{ fontSize: 12 }}>{row.description}</Text>
                  ) : null}
                </div>
              </Space>
            ),
          },
          {
            title: "Issued",
            key: "issued",
            width: 130,
            render: (_, row) =>
              row.issuedDate ? dayjs(row.issuedDate).format("DD MMM YYYY") : <Text type="secondary">—</Text>,
          },
          {
            title: "Valid until",
            key: "validUntil",
            width: 150,
            render: (_, row) => {
              if (!row.validUntil) return <Text type="secondary">—</Text>;
              // An expired certificate still belongs on the record; saying so
              // is more use than hiding it.
              const expired = dayjs(row.validUntil).isBefore(dayjs(), "day");
              return (
                <Space size={6}>
                  {dayjs(row.validUntil).format("DD MMM YYYY")}
                  {expired ? <Tag color="red">Expired</Tag> : null}
                </Space>
              );
            },
          },
          {
            title: "",
            key: "actions",
            width: 90,
            render: (_, row) => (
              <Space size={4}>
                <Button
                  type="text"
                  icon={<EyeOutlined />}
                  href={row.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                />
                <Popconfirm
                  title="Remove this certificate?"
                  okText="Remove"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => deleteMutation.mutate(row.id)}
                >
                  <Button type="text" danger icon={<DeleteOutlined />} />
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title="Add certificate"
        open={open}
        onCancel={close}
        okText="Upload"
        okButtonProps={{ loading: createMutation.isPending }}
        onOk={() => form.submit()}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={(values) => createMutation.mutate(values)}>
          <Form.Item name="title" label="Title" rules={[{ required: true, message: "Give it a name" }]}>
            <Input placeholder="e.g. Professional AC Repair Certification" />
          </Form.Item>
          <Form.Item name="description" label="Description (optional)">
            <TextArea rows={2} />
          </Form.Item>
          <Space size={12} style={{ display: "flex" }}>
            <Form.Item name="issuedDate" label="Issued">
              <DatePicker style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item name="validUntil" label="Valid until">
              <DatePicker style={{ width: "100%" }} />
            </Form.Item>
          </Space>
          <Form.Item label="Certificate file (image or PDF)" required>
            <Upload
              beforeUpload={() => false}
              maxCount={1}
              fileList={fileList}
              onChange={({ fileList: next }) => setFileList(next)}
              accept="image/*,application/pdf"
            >
              <Button icon={<UploadOutlined />}>Select file</Button>
            </Upload>
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
