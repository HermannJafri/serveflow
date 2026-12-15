"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import {
  Button,
  Card,
  Col,
  Drawer,
  Form,
  Image,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  Upload,
  message,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  PlayCircleOutlined,
  VideoCameraOutlined,
  PictureOutlined,
  BookOutlined,
} from "@ant-design/icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listActiveCategories } from "@/features/catalog/services/catalog-service";
import type { UploadFile } from "antd";
import dayjs from "dayjs";
import {
  trainingService,
  type TrainingVideo,
  type CreateTrainingPayload,
} from "../services/training-service";

const { Title, Text } = Typography;
const { TextArea } = Input;

export function TrainingTab() {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TrainingVideo | null>(null);
  const [videoList, setVideoList] = useState<UploadFile[]>([]);
  const [thumbList, setThumbList] = useState<UploadFile[]>([]);
  const [form] = Form.useForm();

  const { data: videos = [], isLoading } = useQuery({
    queryKey: ["training-videos"],
    queryFn: () => trainingService.list(),
  });

  const { data: categories = [] } = useQuery({
    queryKey: ["catalog-categories", "active"],
    queryFn: () => listActiveCategories(),
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateTrainingPayload) => trainingService.create(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["training-videos"] });
      message.success("Training video uploaded!");
      closeModal();
    },
    onError: () => message.error("Failed to upload training video"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<CreateTrainingPayload> }) =>
      trainingService.update(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["training-videos"] });
      message.success("Training video updated");
      closeModal();
    },
    onError: () => message.error("Failed to update training video"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => trainingService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["training-videos"] });
      message.success("Training video deleted");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isPublished, categoryId, title }: { id: number; isPublished: boolean; categoryId: number; title: string }) =>
      trainingService.togglePublish(id, isPublished, categoryId, title),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["training-videos"] }),
  });

  function openCreate() {
    setEditing(null);
    setVideoList([]);
    setThumbList([]);
    form.resetFields();
    form.setFieldsValue({ isPublished: true, sortOrder: 0 });
    setModalOpen(true);
  }

  function openEdit(v: TrainingVideo) {
    setEditing(v);
    setVideoList([]);
    setThumbList([]);
    form.setFieldsValue({
      categoryId: v.categoryId,
      title: v.title,
      description: v.description,
      durationSeconds: v.durationSeconds,
      sortOrder: v.sortOrder,
      isPublished: v.isPublished,
    });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
    setVideoList([]);
    setThumbList([]);
    form.resetFields();
  }

  async function handleSubmit() {
    const values = await form.validateFields();
    const video = videoList[0]?.originFileObj;
    const thumbnail = thumbList[0]?.originFileObj;

    if (!editing && !video) {
      message.error("Please upload a video file");
      return;
    }

    const payload: CreateTrainingPayload = { ...values, video, thumbnail };

    if (editing) {
      updateMutation.mutate({ id: editing.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  }

  function formatDuration(seconds: number | null) {
    if (!seconds) return "—";
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  }

  // Group stats by category
  const byCat: Record<string, number> = {};
  for (const v of videos) {
    const catName = v.category?.name ?? "Unknown";
    byCat[catName] = (byCat[catName] ?? 0) + 1;
  }

  const columns = [
    {
      title: "Category",
      dataIndex: "category",
      width: 160,
      render: (cat: { name: string }) => (
        <Tag color="purple" style={{ fontWeight: 600 }}>{cat?.name ?? "—"}</Tag>
      ),
    },
    {
      title: "Thumbnail",
      width: 70,
      render: (_: unknown, row: TrainingVideo) =>
        row.thumbnailUrl ? (
          <Image alt="Training thumbnail" src={row.thumbnailUrl} width={48} height={48} style={{ objectFit: "cover", borderRadius: 6 }} />
        ) : (
          <div style={{
            width: 48, height: 48, background: "#1a1a2e", borderRadius: 6,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <PlayCircleOutlined style={{ color: "#fff", fontSize: 22 }} />
          </div>
        ),
    },
    {
      title: "Title",
      dataIndex: "title",
      render: (title: string, row: TrainingVideo) => (
        <Space direction="vertical" size={2}>
          <Text strong>{title}</Text>
          {row.description && (
            <Text type="secondary" style={{ fontSize: 12 }} ellipsis={{ tooltip: row.description }}>
              {row.description}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: "Duration",
      dataIndex: "durationSeconds",
      width: 90,
      render: (s: number | null) => (
        <Text type="secondary">{formatDuration(s)}</Text>
      ),
    },
    {
      title: "Sort",
      dataIndex: "sortOrder",
      width: 60,
      render: (n: number) => <Text type="secondary">{n}</Text>,
    },
    {
      title: "Published",
      dataIndex: "isPublished",
      width: 100,
      render: (val: boolean, row: TrainingVideo) => (
        <Switch
          checked={val}
          size="small"
          onChange={(checked) =>
            toggleMutation.mutate({ id: row.id, isPublished: checked, categoryId: row.categoryId, title: row.title })
          }
        />
      ),
    },
    {
      title: "Date",
      dataIndex: "createdAt",
      width: 110,
      render: (d: string) => dayjs(d).format("DD MMM YYYY"),
    },
    {
      title: "",
      width: 80,
      render: (_: unknown, row: TrainingVideo) => (
        <Space>
          <Button icon={<EditOutlined />} size="small" onClick={() => openEdit(row)} />
          <Button
            icon={<DeleteOutlined />}
            size="small"
            danger
            onClick={() =>
              Modal.confirm({
                title: "Delete this training video?",
                content: "Heroes will no longer see it in their training modules.",
                okText: "Delete",
                okType: "danger",
                onOk: () => deleteMutation.mutate(row.id),
              })
            }
          />
        </Space>
      ),
    },
  ];

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 20 }}>
        <Col>
          <Title level={4} style={{ margin: 0 }}>Training Videos</Title>
          <Text type="secondary">Upload training videos by service category — heroes see only videos for their skills</Text>
        </Col>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Upload Video
          </Button>
        </Col>
      </Row>

      {/* Category stats */}
      {Object.keys(byCat).length > 0 && (
        <Row gutter={12} style={{ marginBottom: 20 }}>
          {Object.entries(byCat).map(([name, count]) => (
            <Col key={name}>
              <Card size="small" style={{ borderLeft: "4px solid var(--jf-primary)", minWidth: 130 }}>
                <Space>
                  <BookOutlined style={{ fontSize: 20, color: "var(--jf-primary-text)" }} />
                  <div>
                    <div style={{ fontSize: 20, fontWeight: 700 }}>{count}</div>
                    <div style={{ fontSize: 11, color: "var(--jf-text-secondary)" }}>{name}</div>
                  </div>
                </Space>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <DataTable
        columns={columns}
        dataSource={videos}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 20 }}
        size="middle"
      />

      {/* Create / Edit modal */}
      <Drawer
        open={modalOpen}
        title={editing ? "Edit Training Video" : "Upload Training Video"}
        onClose={closeModal}
        size={480}
        destroyOnHidden
        extra={
          <Button
            type="primary"
            loading={createMutation.isPending || updateMutation.isPending}
            onClick={handleSubmit}
          >
            {editing ? "Save Changes" : "Upload"}
          </Button>
        }
      >
        <Form form={form} layout="vertical" className="dashboard-compact-form">
          <Form.Item
            name="categoryId"
            label="Service Category"
            rules={[{ required: true, message: "Select a category" }]}
          >
            <Select placeholder="e.g. AC Services">
              {categories.map((c) => (
                <Select.Option key={c.id} value={c.id}>{c.name}</Select.Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item
            name="title"
            label="Title"
            rules={[{ required: true, message: "Title is required" }]}
          >
            <Input placeholder="e.g. AC Gas Refilling — Step by Step" maxLength={200} />
          </Form.Item>

          <Form.Item name="description" label="Description (optional)">
            <TextArea rows={2} placeholder="Brief description of what this video covers..." maxLength={500} showCount />
          </Form.Item>

          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="durationSeconds" label="Duration (seconds, optional)">
                <InputNumber min={0} placeholder="e.g. 600" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="sortOrder" label="Sort Order">
                <InputNumber min={0} placeholder="0" style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item label={editing ? "Replace Video (optional)" : "Video File *"}>
            <Upload
              listType="text"
              fileList={videoList}
              beforeUpload={() => false}
              onChange={({ fileList: fl }) => setVideoList(fl.slice(-1))}
              accept="video/mp4,video/mov,video/avi,video/webm"
            >
              {videoList.length === 0 && (
                <Button icon={<VideoCameraOutlined />}>
                  {editing ? "Upload New Video" : "Upload Video (MP4, MOV)"}
                </Button>
              )}
            </Upload>
            {editing && videoList.length === 0 && editing.videoUrl && (
              <div style={{ marginTop: 6 }}>
                <video
                  src={editing.videoUrl}
                  controls
                  style={{ maxWidth: "100%", maxHeight: 140, borderRadius: 6, marginTop: 4 }}
                />
              </div>
            )}
          </Form.Item>

          <Form.Item label="Thumbnail Image (optional)">
            <Upload
              listType="picture-card"
              fileList={thumbList}
              beforeUpload={() => false}
              onChange={({ fileList: fl }) => setThumbList(fl.slice(-1))}
              accept="image/*"
            >
              {thumbList.length === 0 && (
                <div>
                  <PictureOutlined />
                  <div style={{ marginTop: 8 }}>Upload Thumbnail</div>
                </div>
              )}
            </Upload>
            {editing && thumbList.length === 0 && editing.thumbnailUrl && (
              <div style={{ marginTop: 4 }}>
                <Text type="secondary" style={{ fontSize: 12 }}>Current thumbnail:</Text>
                <br />
                <Image alt="Training thumbnail" src={editing.thumbnailUrl} width={80} height={80} style={{ objectFit: "cover", borderRadius: 6, marginTop: 4 }} />
              </div>
            )}
          </Form.Item>

          <Form.Item name="isPublished" label="Published" valuePropName="checked">
            <Switch checkedChildren="Visible to heroes" unCheckedChildren="Hidden" />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
}
