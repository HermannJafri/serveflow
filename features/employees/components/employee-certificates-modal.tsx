"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, DatePicker, Empty, Form, Input, List, Modal, Popconfirm, Space, Tag, Typography, Upload, type UploadFile } from "antd";
import { DeleteOutlined, FileImageOutlined, FilePdfOutlined, UploadOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { useAccess } from "@/features/access/hooks/use-access";
import {
  deleteEmployeeCertificate,
  listEmployeeCertificates,
  uploadEmployeeCertificate,
  type EmployeeCertificate,
} from "../services/employee-certificates-service";

const { Text } = Typography;

interface Props {
  employee: { id: number; name: string | null } | null;
  onClose: () => void;
}

interface UploadValues {
  title: string;
  description?: string;
  issuedDate?: Dayjs;
  validUntil?: Dayjs;
}

/**
 * HR's view of one employee's certificates: the ones given so far, and a form
 * to add another. The employee sees the same list on My Attendance. Adding and
 * removing need employees.edit, as the server checks; anyone else who can open
 * Employees only reads.
 */
export function EmployeeCertificatesModal({ employee, onClose }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can("employees.edit");
  const [form] = Form.useForm<UploadValues>();
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const queryKey = ["employee-certificates", employee?.id];

  const certificates = useQuery({
    queryKey,
    queryFn: () => listEmployeeCertificates(employee!.id),
    enabled: !!employee,
  });

  const upload = useMutation({
    mutationFn: (values: UploadValues) =>
      uploadEmployeeCertificate(employee!.id, {
        file: fileList[0]!.originFileObj as File,
        title: values.title.trim(),
        description: values.description?.trim() || undefined,
        issuedDate: values.issuedDate?.format("YYYY-MM-DD"),
        validUntil: values.validUntil?.format("YYYY-MM-DD"),
      }),
    onSuccess: () => {
      void message.success("Certificate uploaded");
      form.resetFields();
      setFileList([]);
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not upload the certificate")),
  });

  const remove = useMutation({
    mutationFn: (certificate: EmployeeCertificate) => deleteEmployeeCertificate(employee!.id, certificate.id),
    onSuccess: () => {
      void message.success("Certificate deleted");
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not delete the certificate")),
  });

  return (
    <Modal
      title={`Certificates · ${employee?.name ?? "Employee"}`}
      open={!!employee}
      onCancel={onClose}
      footer={null}
      width={640}
      destroyOnHidden
    >
      <List
        loading={certificates.isLoading}
        dataSource={certificates.data ?? []}
        locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No certificates given yet" /> }}
        renderItem={(certificate) => (
          <List.Item
            actions={[
              <a key="view" href={certificate.fileUrl} target="_blank" rel="noreferrer">View</a>,
              canEdit ? (
                <Popconfirm
                  key="delete"
                  title="Delete this certificate?"
                  description="The employee will no longer see it."
                  onConfirm={() => remove.mutate(certificate)}
                >
                  <Button type="text" danger size="small" icon={<DeleteOutlined />} loading={remove.isPending && remove.variables?.id === certificate.id} />
                </Popconfirm>
              ) : null,
            ]}
          >
            <List.Item.Meta
              avatar={certificate.fileType === "PDF" ? <FilePdfOutlined style={{ fontSize: 22 }} /> : <FileImageOutlined style={{ fontSize: 22 }} />}
              title={certificate.title}
              description={<CertificateDates certificate={certificate} />}
            />
          </List.Item>
        )}
      />

      {canEdit ? (
        <Form form={form} layout="vertical" onFinish={(values) => upload.mutate(values)} style={{ marginTop: 16 }}>
          <Text strong style={{ display: "block", marginBottom: 8 }}>Add a certificate</Text>
          <Form.Item name="title" label="Title" rules={[{ required: true, whitespace: true, message: "Give it a title" }]}>
            <Input maxLength={200} placeholder="e.g. Customer service training" />
          </Form.Item>
          <Form.Item name="description" label="Note (optional)">
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
          <Space size={12} wrap>
            <Form.Item name="issuedDate" label="Issued on">
              <DatePicker format="DD MMM YYYY" />
            </Form.Item>
            <Form.Item
              name="validUntil"
              label="Valid until (optional)"
              dependencies={["issuedDate"]}
              rules={[
                ({ getFieldValue }) => ({
                  validator: (_, value?: Dayjs) => {
                    const issued = getFieldValue("issuedDate") as Dayjs | undefined;
                    return value && issued && value.isBefore(issued, "day")
                      ? Promise.reject(new Error("Must be after the issue date"))
                      : Promise.resolve();
                  },
                }),
              ]}
            >
              <DatePicker format="DD MMM YYYY" />
            </Form.Item>
          </Space>
          <Form.Item
            label="File (PDF or photo, up to 20 MB)"
            required
            validateStatus={upload.isError && fileList.length === 0 ? "error" : undefined}
          >
            <Upload
              accept=".pdf,image/*"
              maxCount={1}
              fileList={fileList}
              beforeUpload={(file) => {
                setFileList([{ uid: file.uid, name: file.name, status: "done", originFileObj: file }]);
                return false;
              }}
              onRemove={() => setFileList([])}
            >
              <Button icon={<UploadOutlined />}>Choose file</Button>
            </Upload>
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={upload.isPending} disabled={fileList.length === 0}>
            Upload certificate
          </Button>
        </Form>
      ) : null}
    </Modal>
  );
}

/** Issued and expiry dates, and whether it has run out. */
export function CertificateDates({ certificate }: { certificate: EmployeeCertificate }) {
  const expired = certificate.validUntil ? dayjs(certificate.validUntil).isBefore(dayjs(), "day") : false;
  return (
    <Space size={8} wrap>
      {certificate.issuedDate ? <Text type="secondary">Issued {dayjs(certificate.issuedDate).format("D MMM YYYY")}</Text> : null}
      {certificate.validUntil ? (
        <Text type="secondary">Valid until {dayjs(certificate.validUntil).format("D MMM YYYY")}</Text>
      ) : null}
      {expired ? <Tag color="red">Expired</Tag> : null}
      {certificate.description ? <Text type="secondary">{certificate.description}</Text> : null}
    </Space>
  );
}
