"use client";

import { useMemo, useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  type TableProps,
} from "antd";
import { EditOutlined, PlusOutlined } from "@ant-design/icons";
import { ImageUploadField } from "@/components/media/image-upload-field";
import { getApiErrorMessage } from "@/lib/utils/errors";
import type { ServiceVariant, ServiceVariantFormValues } from "../types";
import {
  createVariant,
  listServices,
  listVariants,
  toggleVariant,
  updateVariant,
  uploadCatalogImage,
} from "../services/catalog-service";

const { Text } = Typography;

export function VariantsTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [selectedServiceId, setSelectedServiceId] = useState<number | undefined>();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceVariant | null>(null);
  const [form] = Form.useForm<ServiceVariantFormValues>();

  const { data: services = [], isLoading: loadingServices } = useQuery({
    queryKey: ["services", "variants-tab"],
    queryFn: () => listServices({ limit: 500 }),
  });

  const selectedService = services.find((service) => service.id === selectedServiceId);
  const effectiveSelectedServiceId = selectedService?.id;

  const { data: variants = [], isLoading: loadingVariants } = useQuery({
    queryKey: ["variants", effectiveSelectedServiceId],
    queryFn: () => listVariants(effectiveSelectedServiceId as number),
    enabled: Boolean(effectiveSelectedServiceId),
  });

  const serviceOptions = useMemo(
    () =>
      services.map((service) => ({
        value: service.id,
        label: `${service.name}${service.serviceGroup ? ` · ${service.serviceGroup.name}` : ""}`,
      })),
    [services],
  );

  const invalidateVariants = () => {
    void queryClient.invalidateQueries({ queryKey: ["variants"] });
    void queryClient.invalidateQueries({ queryKey: ["services"] });
  };

  const saveMutation = useMutation({
    mutationFn: (values: ServiceVariantFormValues) =>
      editing ? updateVariant(editing.id, values) : createVariant(values),
    onSuccess: () => {
      void message.success(editing ? "Service option updated" : "Service option created");
      setOpen(false);
      setEditing(null);
      form.resetFields();
      invalidateVariants();
    },
    onError: (error) =>
      void message.error(getApiErrorMessage(error, "Failed to save service option")),
  });

  const toggleMutation = useMutation({
    mutationFn: toggleVariant,
    onSuccess: invalidateVariants,
    onError: () => void message.error("Toggle failed"),
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      serviceId: effectiveSelectedServiceId,
      durationMinutes: selectedService?.duration ?? 60,
      sortOrder: 0,
    });
    setOpen(true);
  };

  const openEdit = (variant: ServiceVariant) => {
    setEditing(variant);
    form.setFieldsValue({
      serviceId: variant.serviceId,
      name: variant.name,
      description: variant.description,
      imageUrl: variant.imageUrl,
      durationMinutes: variant.durationMinutes,
      mrp: variant.mrp ? Number(variant.mrp) : null,
      singlePrice: variant.singlePrice ? Number(variant.singlePrice) : null,
      sortOrder: variant.sortOrder,
      visitsPerMonth: variant.visitsPerMonth,
      validityDays: variant.validityDays,
      totalVisits: variant.totalVisits,
      pricePerVisit: variant.pricePerVisit ? Number(variant.pricePerVisit) : null,
      price1Month: variant.price1Month ? Number(variant.price1Month) : null,
      price3Month: variant.price3Month ? Number(variant.price3Month) : null,
      price6Month: variant.price6Month ? Number(variant.price6Month) : null,
      price12Month: variant.price12Month ? Number(variant.price12Month) : null,
    });
    setOpen(true);
  };

  const columns: TableProps<ServiceVariant>["columns"] = [
    {
      title: "Service Option",
      render: (_, variant) => (
        <Space direction="vertical" size={0}>
          <Space size={6}>
            <Text strong>{variant.name}</Text>
            {variant.imageUrl && <Tag color="purple">Image</Tag>}
          </Space>
          {variant.description && (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {variant.description}
            </Text>
          )}
        </Space>
      ),
    },
    {
      title: "Selling Price",
      dataIndex: "singlePrice",
      width: 110,
      render: (price: string | null) => (price ? <Text strong>₹{price}</Text> : <Text type="secondary">—</Text>),
    },
    {
      title: "MRP",
      dataIndex: "mrp",
      width: 100,
      render: (price: string | null) => (price ? <Text delete>₹{price}</Text> : <Text type="secondary">—</Text>),
    },
    {
      title: "Duration",
      dataIndex: "durationMinutes",
      width: 100,
      render: (minutes: number) => `${minutes} min`,
    },
    { title: "Order", dataIndex: "sortOrder", width: 80 },
    {
      title: "Package",
      width: 130,
      render: (_, variant) =>
        variant.totalVisits ? (
          <Tag color="gold">{`${variant.totalVisits} visits / ${variant.validityDays ?? "?"}d`}</Tag>
        ) : (
          <Text type="secondary">One-time only</Text>
        ),
    },
    {
      title: "Active",
      width: 80,
      render: (_, variant) => (
        <Popconfirm title="Toggle?" onConfirm={() => toggleMutation.mutate(variant.id)}>
          <Switch checked={variant.isActive} size="small" />
        </Popconfirm>
      ),
    },
    {
      title: "",
      width: 70,
      render: (_, variant) => (
        <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(variant)} />
      ),
    },
  ];

  return (
    <>
      <div className="toolbar-row">
        <Space wrap>
          <Select
            showSearch
            placeholder="Select service"
            style={{ minWidth: 320 }}
            loading={loadingServices}
            options={serviceOptions}
            value={effectiveSelectedServiceId}
            onChange={setSelectedServiceId}
            filterOption={(input, option) =>
              String(option?.label ?? "").toLowerCase().includes(input.toLowerCase())
            }
          />
        </Space>
        <Button type="primary" icon={<PlusOutlined />} disabled={!effectiveSelectedServiceId} onClick={openCreate}>
          Add Service Option
        </Button>
      </div>

      {effectiveSelectedServiceId ? (
        <DataTable
          rowKey="id"
          dataSource={variants}
          loading={loadingVariants}
          size="small"
          columns={columns}
          pagination={false}
        />
      ) : (
        <Empty description="Select a service to manage customer app options" />
      )}

      <Drawer
        title={editing ? "Edit Service Option" : "Add Service Option"}
        open={open}
        size={520}
        onClose={() => {
          setOpen(false);
          setEditing(null);
          form.resetFields();
        }}
        extra={
          <Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>
            {editing ? "Save Changes" : "Create Option"}
          </Button>
        }
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={(values) => saveMutation.mutate(values)}>
          <Form.Item name="serviceId" label="Service" rules={[{ required: true, message: "Select a service" }]}>
            <Select
              options={serviceOptions}
              showSearch
              filterOption={(input, option) =>
                String(option?.label ?? "").toLowerCase().includes(input.toLowerCase())
              }
            />
          </Form.Item>
          <Form.Item name="name" label="Option Name" rules={[{ required: true, message: "Name is required" }]}>
            <Input placeholder="e.g. 1 Ton AC, Deep Wash, 5 Seater Sofa" />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} placeholder="Short customer-facing description" />
          </Form.Item>
          <Form.Item name="imageUrl" label="Option Image" extra="Shown wherever this option is presented in the customer app.">
            <ImageUploadField
              helperText="Customer app expects a square 1:1 option image."
              onUpload={(file) => uploadCatalogImage(file, "catalog/variants")}
              recommendedRatio="1:1"
              recommendedSize="1024 x 1024"
              previewWidth={180}
              previewHeight={180}
              emptyLabel="Option image"
            />
          </Form.Item>
          <Space.Compact style={{ width: "100%" }}>
            <Form.Item name="singlePrice" label="Selling Price" style={{ width: "50%", marginRight: 8 }}>
              <InputNumber style={{ width: "100%" }} min={0} step={10} />
            </Form.Item>
            <Form.Item name="mrp" label="MRP" style={{ width: "50%" }}>
              <InputNumber style={{ width: "100%" }} min={0} step={10} />
            </Form.Item>
          </Space.Compact>
          <Space.Compact style={{ width: "100%" }}>
            <Form.Item name="durationMinutes" label="Duration" initialValue={60} style={{ width: "50%", marginRight: 8 }}>
              <InputNumber style={{ width: "100%" }} min={1} />
            </Form.Item>
          </Space.Compact>
          <Form.Item name="sortOrder" label="Sort Order" initialValue={0}>
            <InputNumber style={{ width: "100%" }} min={0} />
          </Form.Item>

          <Text strong style={{ display: "block", marginTop: 8, marginBottom: 4 }}>
            Package Settings
          </Text>
          <Text type="secondary" style={{ fontSize: 12, display: "block", marginBottom: 12 }}>
            Optional. Set Total Visits and Validity Days to let customers buy this option as a
            package — one payment, then book any number of visits (up to Total Visits) within the
            validity window at no extra charge. Leave both blank for a normal one-time option.
          </Text>
          <Space.Compact style={{ width: "100%" }}>
            <Form.Item name="totalVisits" label="Total Visits" style={{ width: "50%", marginRight: 8 }}>
              <InputNumber style={{ width: "100%" }} min={1} placeholder="e.g. 30" />
            </Form.Item>
            <Form.Item name="validityDays" label="Validity (days)" style={{ width: "50%" }}>
              <InputNumber style={{ width: "100%" }} min={1} placeholder="e.g. 90" />
            </Form.Item>
          </Space.Compact>
          <Space.Compact style={{ width: "100%" }}>
            <Form.Item
              name="visitsPerMonth"
              label="Visits per Month"
              initialValue={1}
              style={{ width: "50%", marginRight: 8 }}
              extra="Used to size a package when Total Visits is left blank."
            >
              <InputNumber style={{ width: "100%" }} min={1} />
            </Form.Item>
            <Form.Item name="pricePerVisit" label="Price per Visit" style={{ width: "50%" }}>
              <InputNumber style={{ width: "100%" }} min={0} step={1} placeholder="e.g. 37" />
            </Form.Item>
          </Space.Compact>
          <Text type="secondary" style={{ fontSize: 12, display: "block", margin: "4px 0" }}>
            Tiered pricing (optional) — shown to the customer as term choices at purchase.
          </Text>
          <Space.Compact style={{ width: "100%" }}>
            <Form.Item name="price1Month" label="1 Month" style={{ width: "25%" }}>
              <InputNumber style={{ width: "100%" }} min={0} step={10} />
            </Form.Item>
            <Form.Item name="price3Month" label="3 Month" style={{ width: "25%" }}>
              <InputNumber style={{ width: "100%" }} min={0} step={10} />
            </Form.Item>
            <Form.Item name="price6Month" label="6 Month" style={{ width: "25%" }}>
              <InputNumber style={{ width: "100%" }} min={0} step={10} />
            </Form.Item>
            <Form.Item name="price12Month" label="12 Month" style={{ width: "25%" }}>
              <InputNumber style={{ width: "100%" }} min={0} step={10} />
            </Form.Item>
          </Space.Compact>
        </Form>
      </Drawer>
    </>
  );
}
