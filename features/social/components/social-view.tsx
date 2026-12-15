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
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Tabs,
  Tag,
  Typography,
  Upload,
  Result,
  message,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  TrophyOutlined,
  StarOutlined,
  PlayCircleOutlined,
  PictureOutlined,
  VideoCameraOutlined,
  VideoCameraAddOutlined,
} from "@ant-design/icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { UploadFile } from "antd";
import dayjs from "dayjs";
import { socialService, type SocialPost, type CreatePostPayload, type SocialMediaType } from "../services/social-service";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { TrainingTab } from "./training-tab";
import { CertificatesTab } from "./certificates-tab";
import { PushNotificationsTab } from "./push-notifications-tab";
import { NotificationOutlined as PushIcon, SafetyCertificateOutlined } from "@ant-design/icons";

const { Text } = Typography;
const { TextArea } = Input;

export function SocialView() {
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SocialPost | null>(null);
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [mediaType, setMediaType] = useState<SocialMediaType>("IMAGE");
  const [form] = Form.useForm();

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ["social-posts"],
    queryFn: () => socialService.list(),
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreatePostPayload) => socialService.create(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["social-posts"] });
      message.success("Post published!");
      closeModal();
    },
    onError: () => message.error("Failed to create post"),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<CreatePostPayload> }) =>
      socialService.update(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["social-posts"] });
      message.success("Post updated");
      closeModal();
    },
    onError: () => message.error("Failed to update post"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => socialService.remove(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["social-posts"] });
      message.success("Post deleted");
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isPublished }: { id: number; isPublished: boolean }) =>
      socialService.togglePublish(id, isPublished),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["social-posts"] }),
  });

  function openCreate() {
    setEditing(null);
    setFileList([]);
    setMediaType("IMAGE");
    form.resetFields();
    form.setFieldsValue({ category: "HIGHLIGHT", isPublished: true });
    setModalOpen(true);
  }

  function openEdit(post: SocialPost) {
    setEditing(post);
    setFileList([]);
    setMediaType(post.mediaType ?? "IMAGE");
    form.setFieldsValue({
      category: post.category,
      title: post.title,
      body: post.body,
      heroName: post.heroName,
      isPublished: post.isPublished,
    });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
    setFileList([]);
    setMediaType("IMAGE");
    form.resetFields();
  }

  async function handleSubmit() {
    const values = await form.validateFields();
    const image = fileList[0]?.originFileObj;
    const payload: CreatePostPayload = { ...values, image };
    if (editing) {
      updateMutation.mutate({ id: editing.id, payload });
    } else {
      createMutation.mutate(payload);
    }
  }

  const columns = [
    {
      title: "Category",
      dataIndex: "category",
      width: 130,
      render: (cat: string) =>
        cat === "HIGHLIGHT" ? (
          <Tag icon={<TrophyOutlined />} color="gold">Highlight</Tag>
        ) : (
          <Tag icon={<StarOutlined />} color="green">Celebration</Tag>
        ),
    },
    {
      title: "Media",
      width: 70,
      render: (_: unknown, row: SocialPost) => {
        if (row.mediaType === "VIDEO" && row.videoUrl) {
          return (
            <div
              style={{
                width: 48, height: 48, background: "#1a1a2e", borderRadius: 6,
                display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              <PlayCircleOutlined style={{ color: "#fff", fontSize: 22 }} />
            </div>
          );
        }
        if (row.imageUrl) {
          return <Image alt="Post preview" src={row.imageUrl} width={48} height={48} style={{ objectFit: "cover", borderRadius: 6 }} />;
        }
        return <div style={{ width: 48, height: 48, background: "var(--jf-surface-muted)", borderRadius: 6 }} />;
      },
    },
    {
      title: "Title",
      dataIndex: "title",
      render: (title: string, row: SocialPost) => (
        <Space direction="vertical" size={2}>
          <Text strong>{title}</Text>
          {row.heroName && <Text type="secondary" style={{ fontSize: 12 }}>👤 {row.heroName}</Text>}
          {row.body && <Text type="secondary" style={{ fontSize: 12 }} ellipsis={{ tooltip: row.body }}>{row.body}</Text>}
        </Space>
      ),
    },
    {
      title: "Published",
      dataIndex: "isPublished",
      width: 100,
      render: (val: boolean, row: SocialPost) => (
        <Switch
          checked={val}
          size="small"
          onChange={(checked) => toggleMutation.mutate({ id: row.id, isPublished: checked })}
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
      render: (_: unknown, row: SocialPost) => (
        <Space>
          <Button icon={<EditOutlined />} size="small" onClick={() => openEdit(row)} />
          <Button
            icon={<DeleteOutlined />}
            size="small"
            danger
            onClick={() =>
              Modal.confirm({
                title: "Delete this post?",
                content: "Heroes will no longer see it.",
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

  const highlights = posts.filter((p) => p.category === "HIGHLIGHT");
  const celebrations = posts.filter((p) => p.category === "CELEBRATION");

  const socialPostsTab = (
    <>
      <Row justify="end" align="middle" style={{ marginBottom: 20 }}>
        <Col>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            New Post
          </Button>
        </Col>
      </Row>

      <Row gutter={16} style={{ marginBottom: 20 }}>
        <Col span={12}>
          <Card size="small" style={{ borderLeft: "4px solid var(--jf-warning)" }}>
            <Space>
              <TrophyOutlined style={{ fontSize: 24, color: "var(--jf-warning)" }} />
              <div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{highlights.length}</div>
                <div style={{ fontSize: 12, color: "var(--jf-text-secondary)" }}>Highlights</div>
              </div>
            </Space>
          </Card>
        </Col>
        <Col span={12}>
          <Card size="small" style={{ borderLeft: "4px solid var(--jf-success)" }}>
            <Space>
              <StarOutlined style={{ fontSize: 24, color: "var(--jf-success)" }} />
              <div>
                <div style={{ fontSize: 22, fontWeight: 700 }}>{celebrations.length}</div>
                <div style={{ fontSize: 12, color: "var(--jf-text-secondary)" }}>Celebrations</div>
              </div>
            </Space>
          </Card>
        </Col>
      </Row>

      <DataTable
        columns={columns}
        dataSource={posts}
        rowKey="id"
        loading={isLoading}
        pagination={{ pageSize: 20 }}
        size="middle"
      />
    </>
  );
  const tabItems = [
    {
      key: "posts",
      label: (
        <Space>
          <TrophyOutlined />
          Social Posts
        </Space>
      ),
      children: socialPostsTab,
    },
    {
      key: "training",
      label: (
        <Space>
          <VideoCameraAddOutlined />
          Training Videos
        </Space>
      ),
      children: <TrainingTab />,
    },
    {
      key: "certificates",
      label: (
        <Space>
          <SafetyCertificateOutlined />
          Hero Certificates
        </Space>
      ),
      children: <CertificatesTab />,
    },
    {
      key: "push",
      label: (
        <Space>
          <PushIcon />
          Push Notifications
        </Space>
      ),
      children: <PushNotificationsTab />,
    },
  ];
  const allowedTabs = useAllowedTabs("/social", tabItems);

  return (
    <div style={{ padding: "0 4px" }}>
      {allowedTabs.length > 0
        ? <Tabs defaultActiveKey={allowedTabs[0]?.key} size="large" items={allowedTabs} />
        : <Result status="403" title="No social tabs allowed" />}

      <Drawer
        open={modalOpen}
        title={editing ? "Edit Post" : "New Social Post"}
        onClose={closeModal}
        size={480}
        destroyOnHidden
        extra={
          <Button
            type="primary"
            loading={createMutation.isPending || updateMutation.isPending}
            onClick={handleSubmit}
          >
            {editing ? "Save Changes" : "Publish Post"}
          </Button>
        }
      >
        <Form form={form} layout="vertical" className="dashboard-compact-form">
          <Form.Item name="category" label="Category" rules={[{ required: true }]}>
            <Select>
              <Select.Option value="HIGHLIGHT">🏆 Highlight — Best hero, top performer</Select.Option>
              <Select.Option value="CELEBRATION">🎉 Celebration — Milestone, achievement</Select.Option>
            </Select>
          </Form.Item>

          <Form.Item name="title" label="Title" rules={[{ required: true, message: "Title is required" }]}>
            <Input placeholder="e.g. Best Hero of the Month — May 2025" maxLength={150} />
          </Form.Item>

          <Form.Item name="heroName" label="Hero Name (optional)">
            <Input placeholder="e.g. Ramesh Kumar" />
          </Form.Item>

          <Form.Item name="body" label="Message (optional)">
            <TextArea rows={3} placeholder="Write a short message to celebrate or motivate..." maxLength={500} showCount />
          </Form.Item>

          <Form.Item label="Media Type">
            <Space>
              <Button
                type={mediaType === "IMAGE" ? "primary" : "default"}
                icon={<PictureOutlined />}
                onClick={() => { setMediaType("IMAGE"); setFileList([]); }}
              >
                Image
              </Button>
              <Button
                type={mediaType === "VIDEO" ? "primary" : "default"}
                icon={<VideoCameraOutlined />}
                onClick={() => { setMediaType("VIDEO"); setFileList([]); }}
              >
                Video
              </Button>
            </Space>
          </Form.Item>

          <Form.Item label={mediaType === "VIDEO" ? "Video (optional)" : "Image (optional)"}>
            <Upload
              listType={mediaType === "IMAGE" ? "picture-card" : "text"}
              fileList={fileList}
              beforeUpload={() => false}
              onChange={({ fileList: fl }) => setFileList(fl.slice(-1))}
              accept={mediaType === "IMAGE" ? "image/*" : "video/mp4,video/mov,video/avi,video/webm"}
            >
              {fileList.length === 0 && (
                <div>
                  {mediaType === "IMAGE" ? <PictureOutlined /> : <VideoCameraOutlined />}
                  <div style={{ marginTop: 8 }}>
                    {mediaType === "IMAGE" ? "Upload Image" : "Upload Video (MP4, MOV)"}
                  </div>
                </div>
              )}
            </Upload>
            {/* Current media preview when editing */}
            {editing && fileList.length === 0 && (
              <>
                {editing.mediaType === "IMAGE" && editing.imageUrl && (
                  <div style={{ marginTop: 8 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>Current image:</Text>
                    <br />
                    <Image alt="Post preview" src={editing.imageUrl} width={80} height={80} style={{ objectFit: "cover", borderRadius: 6, marginTop: 4 }} />
                  </div>
                )}
                {editing.mediaType === "VIDEO" && editing.videoUrl && (
                  <div style={{ marginTop: 8 }}>
                    <Text type="secondary" style={{ fontSize: 12 }}>Current video:</Text>
                    <br />
                    <video
                      src={editing.videoUrl}
                      controls
                      style={{ marginTop: 4, maxWidth: "100%", maxHeight: 160, borderRadius: 6 }}
                    />
                  </div>
                )}
              </>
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
