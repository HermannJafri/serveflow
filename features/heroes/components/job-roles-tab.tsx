"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import type { JobRole } from "../types";
import {
  createJobRole,
  deleteJobRole,
  listJobRoles,
  updateJobRole,
} from "../services/job-roles-service";

const { Text } = Typography;

interface FormValues {
  name: string;
  sortOrder?: number;
}

export function JobRolesTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<JobRole | null>(null);
  const [form] = Form.useForm<FormValues>();

  const { data: roles = [], isLoading } = useQuery({
    queryKey: ["job-roles"],
    queryFn: listJobRoles,
  });

  const createMutation = useMutation({
    mutationFn: createJobRole,
    onSuccess: () => {
      void message.success("Job role created");
      void queryClient.invalidateQueries({ queryKey: ["job-roles"] });
      closeModal();
    },
    onError: () => void message.error("Failed to create job role"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof updateJobRole>[1] }) =>
      updateJobRole(id, payload),
    onSuccess: () => {
      void message.success("Job role updated");
      void queryClient.invalidateQueries({ queryKey: ["job-roles"] });
      closeModal();
    },
    onError: () => void message.error("Failed to update job role"),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteJobRole,
    onSuccess: () => {
      void message.success("Job role deactivated");
      void queryClient.invalidateQueries({ queryKey: ["job-roles"] });
    },
    onError: () => void message.error("Failed to deactivate job role"),
  });

  function openCreate() {
    setEditing(null);
    form.resetFields();
    setModalOpen(true);
  }

  function openEdit(role: JobRole) {
    setEditing(role);
    form.setFieldsValue({ name: role.name, sortOrder: role.sortOrder });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
    form.resetFields();
  }

  function handleSubmit(values: FormValues) {
    if (editing) {
      updateMutation.mutate({ id: editing.id, payload: values });
    } else {
      createMutation.mutate(values);
    }
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  const columns: TableProps<JobRole>["columns"] = [
    {
      title: "Job Role",
      dataIndex: "name",
      render: (name: string) => <Text strong>{name}</Text>,
    },
    {
      title: "Sort Order",
      dataIndex: "sortOrder",
      width: 120,
      render: (order: number) => <Text type="secondary">{order}</Text>,
    },
    {
      title: "Status",
      dataIndex: "isActive",
      width: 100,
      render: (isActive: boolean, role) => (
        <Switch
          checked={isActive}
          size="small"
          loading={updateMutation.isPending}
          onChange={(checked) =>
            updateMutation.mutate({ id: role.id, payload: { isActive: checked } })
          }
        />
      ),
    },
    {
      title: "Created",
      dataIndex: "createdAt",
      width: 140,
      render: (val: string) => dayjs(val).format("DD MMM YYYY"),
    },
    {
      title: "Actions",
      width: 120,
      render: (_, role) => (
        <Space>
          <Tooltip title="Edit">
            <Button
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEdit(role)}
            />
          </Tooltip>
          <Popconfirm
            title="Deactivate this job role?"
            description="It will no longer appear in the hero app."
            onConfirm={() => deleteMutation.mutate(role.id)}
            okText="Deactivate"
            okButtonProps={{ danger: true }}
          >
            <Tooltip title="Deactivate">
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
                loading={deleteMutation.isPending}
              />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <Text type="secondary">
            Job roles shown here appear as options when heroes register in the app.
          </Text>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          Add Job Role
        </Button>
      </div>

      <DataTable
        rowKey="id"
        dataSource={roles}
        columns={columns}
        loading={isLoading}
        pagination={false}
        rowClassName={(role) => (!role.isActive ? "ant-table-row-disabled" : "")}
      />

      <Modal
        title={editing ? "Edit Job Role" : "Add Job Role"}
        open={modalOpen}
        onCancel={closeModal}
        onOk={() => form.submit()}
        okText={editing ? "Save" : "Create"}
        confirmLoading={isSaving}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={handleSubmit} style={{ marginTop: 16 }}>
          <Form.Item
            name="name"
            label="Role Name"
            rules={[{ required: true, message: "Enter a role name" }]}
          >
            <Input placeholder="e.g. AC Technician" maxLength={100} />
          </Form.Item>
          <Form.Item name="sortOrder" label="Sort Order" initialValue={0}>
            <InputNumber min={0} style={{ width: "100%" }} placeholder="0" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
