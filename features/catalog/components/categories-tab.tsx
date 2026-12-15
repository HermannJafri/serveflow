import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Alert,
  Descriptions,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import { DeleteOutlined, EditOutlined, MergeCellsOutlined, PlusOutlined } from "@ant-design/icons";
import { ImageUploadField } from "@/components/media/image-upload-field";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { toSlug } from "@/lib/utils/slug";
import type { Category, CategoryFormValues } from "../types";
import {
  createCategory,
  deleteCategory,
  mergeCategory,
  listCategories,
  toggleCategory,
  uploadCatalogImage,
  updateCategory,
} from "../services/catalog-service";

const { Text } = Typography;

export function CategoriesTab() {
  const { message, notification } = App.useApp();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form] = Form.useForm<CategoryFormValues>();

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });

  const invalidateCategories = () => {
    void queryClient.invalidateQueries({ queryKey: ["categories"] });
  };

  /**
   * A merge moves services between categories, so the services list is stale
   * the moment it finishes — and it sits on the next tab of the same screen,
   * still holding the old filing.
   *
   * That is how the Categories tab came to say a category held twenty-one
   * services while filtering the Services tab by it found sixteen: two views
   * of the same data, one refreshed and one not.
   */
  const invalidateAfterMerge = () => {
    void queryClient.invalidateQueries({ queryKey: ["categories"] });
    void queryClient.invalidateQueries({ queryKey: ["services"] });
    // The hub tab lists the same services and shows what they are filed under.
    void queryClient.invalidateQueries({ queryKey: ["hub-availability"] });
  };

  const saveMutation = useMutation({
    mutationFn: (values: CategoryFormValues) =>
      editing ? updateCategory(editing.id, values) : createCategory(values),
    onSuccess: () => {
      void message.success(editing ? "Category updated" : "Category created");
      setOpen(false);
      setEditing(null);
      form.resetFields();
      invalidateCategories();
    },
    onError: (error) => {
      void message.error(getApiErrorMessage(error, "Failed to save category"));
    },
  });

  const toggleMutation = useMutation({
    mutationFn: toggleCategory,
    onSuccess: invalidateCategories,
    onError: () => {
      void message.error("Toggle failed");
    },
  });

  // Folding one category into another, because the catalogue grew three ways
  // of saying the same thing and every report that groups by category then
  // splits one business into several lines.
  const [mergeFrom, setMergeFrom] = useState<Category | null>(null);
  const [mergeInto, setMergeInto] = useState<number | undefined>();

  const { data: mergePreview, isFetching: previewing } = useQuery({
    queryKey: ["category-merge-preview", mergeFrom?.id, mergeInto],
    queryFn: () => mergeCategory(mergeFrom!.id, mergeInto!, true),
    enabled: Boolean(mergeFrom && mergeInto),
  });

  const mergeMutation = useMutation({
    mutationFn: () => mergeCategory(mergeFrom!.id, mergeInto!, false),
    onSuccess: (result) => {
      void message.success(`${result.source.name} merged into ${result.target.name}`, 6);
      if (result.renamedSlugs.length > 0) {
        notification.info({
          message: "Some slugs were changed",
          description: result.renamedSlugs
            .map((r) => `${r.name}: ${r.from} → ${r.to}`)
            .join(", "),
          placement: "topRight",
          duration: 12,
        });
      }
      setMergeFrom(null);
      setMergeInto(undefined);
      invalidateAfterMerge();
    },
    onError: (error) => {
      void message.error(getApiErrorMessage(error, "Could not merge"), 8);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCategory,
    onSuccess: () => {
      void message.success("Category deleted");
      invalidateCategories();
    },
    onError: (error) => {
      notification.error({
        message: "Cannot delete category",
        description: getApiErrorMessage(error, "Something went wrong."),
        placement: "topRight",
      });
    },
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    form.setFieldsValue({
      name: category.name,
      slug: category.slug,
      description: category.description,
      iconUrl: category.iconUrl,
      bannerImageUrl: category.bannerImageUrl,
      webBannerImageUrl: category.webBannerImageUrl,
      sortOrder: category.sortOrder,
    });
    setOpen(true);
  };

  const columns: TableProps<Category>["columns"] = [
    {
      title: "Category Name",
      dataIndex: "name",
      render: (name: string) => <Text strong>{name}</Text>,
    },
    { title: "Services", dataIndex: ["_count", "services"], width: 90, align: "center" },
    { title: "Order", dataIndex: "sortOrder", width: 70, align: "center" },
    {
      title: "Active",
      dataIndex: "isActive",
      width: 80,
      render: (isActive: boolean, category) => (
        <Popconfirm
          title="Toggle this category?"
          onConfirm={() => toggleMutation.mutate(category.id)}
        >
          <Switch checked={isActive} size="small" />
        </Popconfirm>
      ),
    },
    {
      title: "",
      width: 130,
      render: (_, category) => (
        <Space size={0}>
          <Button type="text" icon={<EditOutlined />} onClick={() => openEdit(category)} />
          <Tooltip title="Merge into another category">
            <Button
              type="text"
              icon={<MergeCellsOutlined />}
              onClick={() => { setMergeFrom(category); setMergeInto(undefined); }}
            />
          </Tooltip>
          {category._count.services > 0 ? (
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              onClick={() =>
                notification.error({
                  message: "Cannot delete category",
                  description: `${category._count.services} service(s) are using this category. Remove them first.`,
                  placement: "topRight",
                })
              }
            />
          ) : (
            <Popconfirm
              title="Delete this category?"
              description="This action cannot be undone."
              okText="Delete"
              okButtonProps={{ danger: true }}
              onConfirm={() => deleteMutation.mutate(category.id)}
            >
              <Button type="text" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  return (
    <>
      <div className="toolbar-row">
        <Text type="secondary">
          Top-level groupings services are filed under (e.g. Car Wash, AC Services).
        </Text>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          Add Category
        </Button>
      </div>

      <DataTable
        rowKey="id"
        dataSource={categories}
        loading={isLoading}
        size="small"
        pagination={false}
        columns={columns}
      />

      <Drawer
        title={editing ? "Edit Category" : "Add Category"}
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
            name="name"
            label="Category Name"
            rules={[{ required: true, message: "Name is required" }]}
            extra="e.g. Car Wash, AC Services, Home Cleaning"
          >
            <Input
              placeholder="e.g. Car Wash"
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
            <Input placeholder="e.g. single-time" />
          </Form.Item>
          <Form.Item name="description" label="Description (optional)">
            <Input.TextArea rows={3} placeholder="Brief description shown to customer" />
          </Form.Item>
          <Form.Item
            name="iconUrl"
            label="Icon"
            extra="Shown anywhere the customer app uses a compact category icon."
          >
            <ImageUploadField
              helperText="Customer app expects a square 1:1 icon. Transparent PNG/SVG works best."
              onUpload={(file) => uploadCatalogImage(file, "catalog/categories/icons")}
              recommendedRatio="1:1"
              recommendedSize="1024 x 1024"
              previewWidth={180}
              previewHeight={180}
              emptyLabel="Category icon"
            />
          </Form.Item>
          <Form.Item
            name="bannerImageUrl"
            label="Banner Image"
            extra="Shown at the top of the customer app service listing screen."
          >
            <ImageUploadField
              helperText="Customer app expects a 5:3 landscape banner. Put important text away from the top controls."
              onUpload={(file) => uploadCatalogImage(file, "catalog/categories")}
              recommendedRatio="5:3"
              recommendedSize="1500 x 900"
              previewWidth={220}
              previewHeight={132}
              emptyLabel="Category banner"
            />
          </Form.Item>
          <Form.Item
            name="webBannerImageUrl"
            label="Banner Image (website)"
            extra="Shown at the top of this category's page on the customer website in a laptop-wide browser. Leave it empty and the website crops the banner above."
          >
            <ImageUploadField
              helperText="A page draws this 1200 wide and 360 tall, so a 5:3 banner loses two thirds of its height. Upload 2400 x 720 and keep the subject centred; the left and right edges are trimmed on narrower windows."
              onUpload={(file) =>
                uploadCatalogImage(file, "catalog/categories/web")
              }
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

      <Modal
        title={mergeFrom ? `Merge "${mergeFrom.name}" into…` : "Merge category"}
        open={Boolean(mergeFrom)}
        onCancel={() => { setMergeFrom(null); setMergeInto(undefined); }}
        onOk={() => mergeMutation.mutate()}
        okText="Merge"
        okButtonProps={{ disabled: !mergeInto, danger: true }}
        confirmLoading={mergeMutation.isPending}
        destroyOnHidden
      >
        <Select
          showSearch
          optionFilterProp="label"
          placeholder="Which category should it become?"
          style={{ width: "100%" }}
          value={mergeInto}
          onChange={setMergeInto}
          options={categories
            .filter((category) => category.id !== mergeFrom?.id)
            .map((category) => ({
              value: category.id,
              label: `${category.name} (${category._count.services})`,
            }))}
        />

        {mergeInto ? (
          <Descriptions size="small" column={1} style={{ marginTop: 16 }} bordered>
            <Descriptions.Item label="Services moving">
              {previewing ? "…" : mergePreview?.services ?? 0}
            </Descriptions.Item>
            <Descriptions.Item label="Bookings re-filed">
              {previewing ? "…" : mergePreview?.bookings ?? 0}
            </Descriptions.Item>
            <Descriptions.Item label="Training videos">
              {previewing ? "…" : mergePreview?.trainingVideos ?? 0}
            </Descriptions.Item>
            <Descriptions.Item label="Shop products">
              {previewing ? "…" : mergePreview?.shopProducts ?? 0}
            </Descriptions.Item>
          </Descriptions>
        ) : null}

        {/* Counted by a dry run on the server rather than guessed here, so the
            numbers shown are the ones that will actually move. */}
        {mergeInto && (mergePreview?.renamedSlugs.length ?? 0) > 0 ? (
          <Alert
            style={{ marginTop: 12 }}
            type="warning"
            showIcon
            message="Some slugs will change"
            description={
              <>
                {mergePreview!.renamedSlugs.map((r) => (
                  <div key={r.serviceId} style={{ fontSize: 12 }}>
                    {r.name}: <Text code>{r.from}</Text> → <Text code>{r.to}</Text>
                  </div>
                ))}
                <div style={{ fontSize: 12, marginTop: 4 }}>
                  The names stay as they are. A slug is only unique inside its category, so an
                  incoming one that is already taken gets a number.
                </div>
              </>
            }
          />
        ) : null}

        <Alert
          style={{ marginTop: 12 }}
          type="info"
          showIcon
          message={mergeFrom ? `"${mergeFrom.name}" will be deleted` : ""}
          description="Everything filed under it moves first — services, past bookings, training videos and shop products. Nothing is lost, but this cannot be undone from here."
        />
      </Modal>
    </>
  );
}
