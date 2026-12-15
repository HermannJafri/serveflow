"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Breadcrumb,
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import {
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  FolderOpenOutlined,
  FolderOutlined,
  HomeOutlined,
  PlusOutlined,
  SubnodeOutlined,
  TagOutlined,
} from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { toSlug } from "@/lib/utils/slug";
import type { Service, ServiceGroup, ServiceGroupFormValues } from "../types";
import {
  bulkDeleteGroups,
  createGroup,
  deleteGroup,
  deleteService,
  listGroups,
  listServices,
  toggleGroup,
  uploadCatalogImage,
  updateGroup,
} from "../services/catalog-service";
import { ImageUploadField } from "@/components/media/image-upload-field";

const { Text } = Typography;

// ── Row types ──────────────────────────────────────────────────────────────────

type GroupRow = ServiceGroup & { _rowType: "group" };
type ServiceRow = Service & { _rowType: "service" };
type TableRow = GroupRow | ServiceRow;

const rowKey = (row: TableRow) => `${row._rowType}-${row.id}`;

const LEVEL_COLOR = ["#7c3aed", "#a855f7", "#389e0d"] as const;
const LEVEL_LABEL = ["Group", "Subgroup", "Sub-subgroup"] as const;
const LEVEL_TAG_COLOR = ["purple", "magenta", "cyan"] as const;

function levelColor(depth: number) {
  return LEVEL_COLOR[Math.min(depth, LEVEL_COLOR.length - 1)] ?? "#7c3aed";
}
function levelLabel(depth: number) {
  return LEVEL_LABEL[Math.min(depth, LEVEL_LABEL.length - 1)] ?? "Group";
}
function levelTagColor(depth: number) {
  return LEVEL_TAG_COLOR[Math.min(depth, LEVEL_TAG_COLOR.length - 1)] ?? "blue";
}

interface Crumb {
  id: number | null;
  name: string;
}

export function GroupsTab() {
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();

  const [crumbs, setCrumbs] = useState<Crumb[]>([{ id: null, name: "All Groups" }]);
  const currentParentId = crumbs[crumbs.length - 1]?.id ?? null;
  const depth = crumbs.length - 1;

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceGroup | null>(null);
  const [form] = Form.useForm<ServiceGroupFormValues & { parentId?: number | null }>();
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  const { data: groups = [], isLoading: loadingGroups } = useQuery({
    queryKey: ["groups", currentParentId],
    queryFn: () => listGroups(currentParentId),
  });

  const { data: leafServices = [], isLoading: loadingServices } = useQuery({
    queryKey: ["services-in-group", currentParentId],
    queryFn: () =>
      currentParentId !== null
        ? listServices({ serviceGroupId: currentParentId, limit: 500 })
        : Promise.resolve([]),
    enabled: currentParentId !== null,
  });

  const { data: allGroups = [] } = useQuery({
    queryKey: ["groups", "all"],
    queryFn: () => listGroups(),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["groups"] });
    void queryClient.invalidateQueries({ queryKey: ["services-in-group"] });
    void queryClient.invalidateQueries({ queryKey: ["services"] });
  };

  // ── Mutations ────────────────────────────────────────────────────────────────

  const saveMutation = useMutation({
    mutationFn: (values: ServiceGroupFormValues & { parentId?: number | null }) => {
      const { parentId, ...rest } = values;
      return editing
        ? updateGroup(editing.id, { ...rest, parentId: parentId ?? null })
        : createGroup({ ...rest, parentId: parentId ?? null });
    },
    onSuccess: () => {
      void message.success(editing ? "Group updated" : "Group created");
      setOpen(false);
      setEditing(null);
      form.resetFields();
      invalidate();
    },
    onError: (error) =>
      void message.error(getApiErrorMessage(error, "Failed to save group")),
  });

  const toggleMutation = useMutation({
    mutationFn: toggleGroup,
    onSuccess: invalidate,
    onError: () => void message.error("Toggle failed"),
  });

  const deleteServiceMutation = useMutation({
    mutationFn: (id: number) => deleteService(id),
    onSuccess: () => {
      void message.success("Service deleted");
      invalidate();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Delete failed")),
  });

  // ── Delete with cascade confirmation ─────────────────────────────────────────

  const confirmCascadeDelete = (
    targets: { groups: GroupRow[]; services: ServiceRow[] },
    onConfirm: () => void,
  ) => {
    const nonEmpty = targets.groups.filter(
      (g) => g._count.children > 0 || g._count.services > 0,
    );

    if (nonEmpty.length === 0) {
      onConfirm();
      return;
    }

    const lines = nonEmpty.map(
      (g) => `• "${g.name}" has ${g._count.children} subgroup(s) and ${g._count.services} service(s)`,
    );

    modal.confirm({
      title: "Some selected items contain data",
      icon: <ExclamationCircleOutlined style={{ color: "var(--jf-warning)" }} />,
      content: (
        <div>
          <p>The following groups are not empty and will have all their contents deleted:</p>
          <ul style={{ paddingLeft: 16, margin: "8px 0" }}>
            {lines.map((l, i) => (
              <li key={i} style={{ marginBottom: 4, color: "var(--jf-danger)" }}>
                {l}
              </li>
            ))}
          </ul>
          <p>Are you sure you want to delete everything?</p>
        </div>
      ),
      okText: "Yes, delete all",
      okButtonProps: { danger: true },
      cancelText: "Cancel",
      centered: true,
      onOk: onConfirm,
    });
  };

  const deleteSingleGroup = (grp: GroupRow) => {
    confirmCascadeDelete({ groups: [grp], services: [] }, () => {
      const force = grp._count.children > 0 || grp._count.services > 0;
      deleteGroup(grp.id, force)
        .then(() => {
          void message.success("Group deleted");
          invalidate();
          setSelectedKeys((k) => k.filter((key) => key !== rowKey(grp)));
        })
        .catch((err: unknown) => void message.error(getApiErrorMessage(err, "Delete failed")));
    });
  };

  const bulkDelete = () => {
    const selectedRows = tableRows.filter((r) => selectedKeys.includes(rowKey(r)));
    const groupRows = selectedRows.filter((r): r is GroupRow => r._rowType === "group");
    const serviceRows = selectedRows.filter((r): r is ServiceRow => r._rowType === "service");

    confirmCascadeDelete({ groups: groupRows, services: serviceRows }, async () => {
      try {
        // Delete services
        await Promise.all(serviceRows.map((s) => deleteService(s.id)));
        // Cascade delete groups
        if (groupRows.length > 0) {
          await bulkDeleteGroups(groupRows.map((g) => g.id));
        }
        void message.success(`Deleted ${selectedRows.length} item(s)`);
        setSelectedKeys([]);
        invalidate();
      } catch (err) {
        void message.error(getApiErrorMessage(err, "Bulk delete failed"));
      }
    });
  };

  // ── Navigation ───────────────────────────────────────────────────────────────

  const drillDown = (group: ServiceGroup) => {
    setSelectedKeys([]);
    setCrumbs((prev) => [...prev, { id: group.id, name: group.name }]);
  };

  const navigateTo = (index: number) => {
    setSelectedKeys([]);
    setCrumbs((prev) => prev.slice(0, index + 1));
  };

  // ── Form helpers ─────────────────────────────────────────────────────────────

  const openCreate = (presetParentId?: number | null) => {
    setEditing(null);
    form.resetFields();
    form.setFieldValue(
      "parentId",
      presetParentId !== undefined ? presetParentId : currentParentId,
    );
    setOpen(true);
  };

  const openEdit = (group: ServiceGroup) => {
    setEditing(group);
    form.setFieldsValue({
      name: group.name,
      slug: group.slug,
      iconUrl: group.iconUrl,
      bannerImageUrl: group.bannerImageUrl,
      webBannerImageUrl: group.webBannerImageUrl,
      description: group.description,
      sortOrder: group.sortOrder,
      parentId: group.parentId ?? null,
    });
    setOpen(true);
  };

  const parentOptions = allGroups
    .filter((g) => !editing || g.id !== editing.id)
    .map((g) => ({
      value: g.id,
      label: g.parentId ? `  ↳ ${g.name}` : g.name,
    }));

  // ── Table data ───────────────────────────────────────────────────────────────

  const tableRows: TableRow[] = [
    ...groups.map((g) => ({ ...g, _rowType: "group" as const })),
    ...leafServices.map((s) => ({ ...s, _rowType: "service" as const })),
  ];

  const columns: TableProps<TableRow>["columns"] = [
    {
      title: "Name",
      width: 240,
      render: (_, row) => {
        if (row._rowType === "service") {
          const svc = row as ServiceRow;
          return (
            <Space>
              <TagOutlined style={{ color: "var(--jf-success)" }} />
              <div>
                <Text style={{ color: "var(--jf-success)", fontStyle: "italic" }}>{svc.name}</Text>
                <div>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    /{svc.slug}
                  </Text>
                </div>
              </div>
            </Space>
          );
        }
        const grp = row as GroupRow;
        const color = levelColor(depth);
        return (
          <Space>
            {grp._count.children > 0 ? (
              <FolderOpenOutlined style={{ color }} />
            ) : (
              <FolderOutlined style={{ color }} />
            )}
            <div>
              <Text strong style={{ color }}>
                {grp.name}
              </Text>
              <div>
                <Text type="secondary" style={{ fontSize: 11 }}>
                  /{grp.slug}
                </Text>
              </div>
            </div>
          </Space>
        );
      },
    },
    {
      title: "Type",
      width: 110,
      render: (_, row) => {
        if (row._rowType === "service") return <Tag color="green">Service</Tag>;
        return <Tag color={levelTagColor(depth)}>{levelLabel(depth)}</Tag>;
      },
    },
    {
      title: "Description",
      render: (_, row) => {
        const desc =
          row._rowType === "service"
            ? (row as ServiceRow).description
            : (row as GroupRow).description;
        return desc ? (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {desc}
          </Text>
        ) : (
          <Text type="secondary">—</Text>
        );
      },
    },
    {
      title: "Subgroups",
      width: 95,
      align: "center" as const,
      render: (_, row) => {
        if (row._rowType === "service") return <Text type="secondary">—</Text>;
        const count = (row as GroupRow)._count.children;
        return count > 0 ? <Tag color="purple">{count}</Tag> : <Text type="secondary">—</Text>;
      },
    },
    {
      title: "Services / Price",
      width: 110,
      align: "center" as const,
      render: (_, row) => {
        if (row._rowType === "service") {
          const svc = row as ServiceRow;
          return svc.price ? (
            <Text strong style={{ color: "var(--jf-success)" }}>
              ₹{svc.price}
            </Text>
          ) : (
            <Text type="secondary">—</Text>
          );
        }
        const count = (row as GroupRow)._count.services;
        return count > 0 ? <Tag color="green">{count}</Tag> : <Text type="secondary">—</Text>;
      },
    },
    {
      title: "Active",
      width: 75,
      render: (_, row) => {
        if (row._rowType === "service") {
          const svc = row as ServiceRow;
          return (
            <Tag color={svc.isActive ? "success" : "default"}>
              {svc.isActive ? "Active" : "Off"}
            </Tag>
          );
        }
        const grp = row as GroupRow;
        return (
          <Popconfirm title="Toggle?" onConfirm={() => toggleMutation.mutate(grp.id)}>
            <Switch checked={grp.isActive} size="small" />
          </Popconfirm>
        );
      },
    },
    {
      title: "",
      width: 150,
      render: (_, row) => {
        if (row._rowType === "service") {
          const svc = row as ServiceRow;
          return (
            <Space size={4}>
              <Tooltip title="Edit in Services tab">
                <Text type="secondary" style={{ fontSize: 11 }}>Edit in Services tab</Text>
              </Tooltip>
              <Popconfirm
                title={`Delete "${svc.name}"?`}
                description="This cannot be undone."
                okText="Delete"
                okButtonProps={{ danger: true }}
                onConfirm={() => deleteServiceMutation.mutate(svc.id)}
              >
                <Button type="text" size="small" danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </Space>
          );
        }
        const grp = row as GroupRow;
        return (
          <Space size={0}>
            <Tooltip title="Add subgroup">
              <Button
                type="text"
                size="small"
                icon={<SubnodeOutlined />}
                onClick={() => openCreate(grp.id)}
              />
            </Tooltip>
            <Tooltip title="Drill in">
              <Button
                type="text"
                size="small"
                icon={<FolderOpenOutlined />}
                onClick={() => drillDown(grp)}
              />
            </Tooltip>
            <Button
              type="text"
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEdit(grp)}
            />
            <Button
              type="text"
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={() => deleteSingleGroup(grp)}
            />
          </Space>
        );
      },
    },
  ];

  const hasSelection = selectedKeys.length > 0;

  return (
    <>
      <div className="toolbar-row">
        <Breadcrumb
          items={crumbs.map((crumb, index) => ({
            title:
              index === crumbs.length - 1 ? (
                <Space>
                  {index === 0 ? <HomeOutlined /> : <FolderOpenOutlined />}
                  <Text strong>{crumb.name}</Text>
                </Space>
              ) : (
                <a onClick={() => navigateTo(index)}>
                  {index === 0 ? <HomeOutlined /> : crumb.name}
                </a>
              ),
          }))}
        />
        <Space>
          {hasSelection && (
            <Button
              danger
              icon={<DeleteOutlined />}
              onClick={bulkDelete}
            >
              Delete Selected ({selectedKeys.length})
            </Button>
          )}
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
            Add Group
          </Button>
        </Space>
      </div>

      <DataTable
        rowKey={rowKey}
        dataSource={tableRows}
        loading={loadingGroups || loadingServices}
        size="small"
        columns={columns}
        rowSelection={{
          selectedRowKeys: selectedKeys,
          onChange: (keys) => setSelectedKeys(keys as string[]),
          getCheckboxProps: () => ({}),
        }}
        onRow={(row) => ({
          onDoubleClick: () => row._rowType === "group" && drillDown(row as GroupRow),
          style: row._rowType === "group" ? { cursor: "pointer" } : {},
        })}
        locale={{
          emptyText:
            currentParentId !== null
              ? "Empty — add subgroups here, or assign services to this group from the Services tab"
              : "No groups yet — click Add Group to create your first one",
        }}
        pagination={false}
      />

      <Drawer
        title={editing ? "Edit Group" : "Add Group"}
        open={open}
        size={480}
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
            name="parentId"
            label="Parent Group"
            extra="None = top-level. Select a group to nest under it."
          >
            <Select
              options={parentOptions}
              placeholder="— None (top-level) —"
              allowClear
              showSearch
              filterOption={(input, option) =>
                String(option?.label ?? "").toLowerCase().includes(input.toLowerCase())
              }
            />
          </Form.Item>

          <Form.Item
            name="name"
            label="Group Name"
            rules={[{ required: true, message: "Name is required" }]}
          >
            <Input
              placeholder="e.g. Large Appliances"
              onChange={(e) => {
                if (!editing) form.setFieldValue("slug", toSlug(e.target.value));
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
            <Input placeholder="e.g. large-appliances" />
          </Form.Item>

          <Form.Item name="description" label="Description (optional)">
            <Input.TextArea rows={2} placeholder="Brief description" />
          </Form.Item>

          <Form.Item
            name="iconUrl"
            label="Icon"
            extra="Shown in the customer app Our Services grid."
          >
            <ImageUploadField
              helperText="Customer app expects a square 1:1 icon. Transparent PNG/SVG works best."
              onUpload={(file) => uploadCatalogImage(file, "catalog/groups/icons")}
              recommendedRatio="1:1"
              recommendedSize="1024 x 1024"
              previewWidth={180}
              previewHeight={180}
              emptyLabel="Service group icon"
            />
          </Form.Item>

          <Form.Item
            name="bannerImageUrl"
            label="Banner Image"
            extra="Shown at the top of the customer app service-group screen."
          >
            <ImageUploadField
              helperText="Customer app expects a 5:3 landscape banner. Put important text away from the top controls."
              onUpload={(file) => uploadCatalogImage(file, "catalog/groups")}
              recommendedRatio="5:3"
              recommendedSize="1500 x 900"
              previewWidth={220}
              previewHeight={132}
              emptyLabel="Service group banner"
            />
          </Form.Item>

          <Form.Item
            name="webBannerImageUrl"
            label="Banner Image (website)"
            extra="Shown at the top of this group's page on the customer website in a laptop-wide browser. Leave it empty and the website crops the banner above."
          >
            <ImageUploadField
              helperText="A page draws this 1200 wide and 360 tall, so a 5:3 banner loses two thirds of its height. Upload 2400 x 720 and keep the subject centred; the left and right edges are trimmed on narrower windows."
              onUpload={(file) => uploadCatalogImage(file, "catalog/groups/web")}
              recommendedRatio="10:3"
              recommendedSize="2400 x 720"
              previewWidth={300}
              previewHeight={90}
              emptyLabel="No website banner"
            />
          </Form.Item>

          <Form.Item name="sortOrder" label="Sort Order" initialValue={0}>
            <InputNumber style={{ width: "100%" }} min={0} />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
