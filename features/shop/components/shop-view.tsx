"use client";

import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import {
  App, Button, Card, Col, Drawer, Form, Image, Input, InputNumber, Modal, Row,
  Result, Select, Space, Switch, Tabs, Tag, Typography, Upload,
} from "antd";
import {
  DeleteOutlined, EditOutlined, PlusOutlined, ShopOutlined,
} from "@ant-design/icons";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { UploadFile } from "antd";
import dayjs from "dayjs";
import { listActiveCategories } from "@/features/catalog/services/catalog-service";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { OrdersTab } from "./orders-tab";
import { StockDrawer } from "./stock-drawer";
import { StockTab } from "./stock-tab";
import { AssetsTab } from "./assets-tab";
import { shopService, type ShopCategory, type ShopProduct, type CreateProductPayload } from "../services/shop-service";

const { Text } = Typography;
const { TextArea } = Input;

export function ShopView() {
  const tabItems = [
    { key: "orders", label: "Orders", children: <OrdersTab /> },
    { key: "products", label: "Products", children: <ProductsTab /> },
    { key: "stock", label: "Stock", children: <StockTab /> },
    { key: "assets", label: "Assets", children: <AssetsTab /> },
    { key: "categories", label: "Categories", children: <CategoriesTab /> },
  ];
  const allowedTabs = useAllowedTabs("/shop", tabItems);

  return (
    <div style={{ padding: "0 4px" }}>
      {allowedTabs.length > 0
        ? <Tabs defaultActiveKey={allowedTabs[0]?.key} items={allowedTabs} />
        : <Result status="403" title="No shop tabs allowed" />}
    </div>
  );
}

// ── Products tab ──────────────────────────────────────────────────────────────

function ProductsTab() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ShopProduct | null>(null);
  const [imgList, setImgList] = useState<UploadFile[]>([]);
  const [stockProductId, setStockProductId] = useState<number | null>(null);
  const [form] = Form.useForm();

  const { data: products = [], isLoading } = useQuery({
    queryKey: ["shop-products"],
    queryFn: () => shopService.listProducts(),
  });
  const { data: shopCats = [] } = useQuery({
    queryKey: ["shop-categories"],
    queryFn: () => shopService.listCategories(),
  });
  const { data: serviceCats = [] } = useQuery({
    queryKey: ["catalog-categories", "active"],
    queryFn: () => listActiveCategories(),
  });

  const createMut = useMutation({
    mutationFn: (p: CreateProductPayload) => shopService.createProduct(p),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["shop-products"] }); message.success("Product created"); close(); },
    onError: () => message.error("Failed to create product"),
  });
  const updateMut = useMutation({
    mutationFn: ({ id, p }: { id: number; p: Partial<CreateProductPayload> }) => shopService.updateProduct(id, p),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["shop-products"] }); message.success("Product updated"); close(); },
    onError: () => message.error("Failed to update product"),
  });
  const delMut = useMutation({
    mutationFn: (id: number) => shopService.deleteProduct(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["shop-products"] }); message.success("Product deleted"); },
  });

  function openCreate() {
    setEditing(null); setImgList([]); form.resetFields();
    form.setFieldsValue({
      isActive: true, sortOrder: 0, serviceCategoryId: null,
      productType: "SALARY_DEDUCTION",
    });
    setModalOpen(true);
  }
  function openEdit(p: ShopProduct) {
    setEditing(p); setImgList([]);
    form.setFieldsValue({
      shopCategoryId: p.shopCategoryId,
      serviceCategoryId: p.serviceCategoryId,
      name: p.name, description: p.description,
      price: Number(p.price), mrp: p.mrp ? Number(p.mrp) : undefined,
      sizes: p.sizes, sortOrder: p.sortOrder, isActive: p.isActive,
      productType: p.productType,
    });
    setModalOpen(true);
  }
  function close() {
    setModalOpen(false); setEditing(null); setImgList([]); form.resetFields();
  }

  async function submit() {
    const v = await form.validateFields();
    const image = imgList[0]?.originFileObj;
    const payload: CreateProductPayload = { ...v, image };
    if (editing) updateMut.mutate({ id: editing.id, p: payload });
    else createMut.mutate(payload);
  }

  const columns = [
    { title: "Image", width: 70, render: (_: unknown, r: ShopProduct) =>
      r.imageUrl
        ? <Image alt="Product preview" src={r.imageUrl} width={48} height={48} style={{ objectFit: "cover", borderRadius: 6 }} />
        : <div style={{ width: 48, height: 48, background: "var(--jf-surface-muted)", borderRadius: 6,
            display: "flex", alignItems: "center", justifyContent: "center" }}>
            <ShopOutlined style={{ color: "var(--jf-text-muted)", fontSize: 18 }} />
          </div>
    },
    { title: "Name", dataIndex: "name", render: (n: string, r: ShopProduct) =>
      <Space direction="vertical" size={2}>
        <Space size={6}>
          <Text strong>{n}</Text>
          {/* Worth saying on the row, not just in the edit form: whether a
              hero's pay is touched at all turns on this one word. */}
          {r.productType === "RETURNABLE_ASSET"
            ? <Tag color="geekblue" style={{ marginInlineEnd: 0 }}>Lent</Tag>
            : null}
        </Space>
        {r.description && <Text type="secondary" style={{ fontSize: 12 }} ellipsis={{ tooltip: r.description }}>{r.description}</Text>}
      </Space>
    },
    { title: "Shop Cat.", dataIndex: ["shopCategory", "name"], width: 130,
      render: (n: string) => <Tag color="purple">{n}</Tag>,
    },
    { title: "Visibility", width: 160,
      render: (_: unknown, r: ShopProduct) => r.serviceCategory
        ? <Tag color="purple">{r.serviceCategory.name} only</Tag>
        : <Tag color="green">General — all heroes</Tag>,
    },
    { title: "Price", width: 100, align: "right" as const,
      render: (_: unknown, r: ShopProduct) =>
        <div>
          <div style={{ fontWeight: 600 }}>₹{Number(r.price).toFixed(0)}</div>
          {r.mrp && <div style={{ fontSize: 11, color: "var(--jf-text-muted)", textDecoration: "line-through" }}>₹{Number(r.mrp).toFixed(0)}</div>}
        </div>,
    },
    {
      title: "Stock (all hubs)",
      dataIndex: "stock",
      width: 160,
      align: "right" as const,
      // A total across every hub, not what any one hub holds — a hero is
      // served from their own hub's shelf. Opens the per-hub breakdown and the
      // history: what moved, where, when and by how much.
      render: (stock: number, row: ShopProduct) => (
        <a onClick={(e) => { e.stopPropagation(); setStockProductId(row.id); }} style={{ display: "inline-block", textAlign: "right" }}>
          <div>
            <Text strong>{stock}</Text>{" "}
            {stock === 0 ? (
              <Tag color="red" style={{ marginInlineEnd: 0 }}>Out</Tag>
            ) : stock <= 5 ? (
              <Tag color="orange" style={{ marginInlineEnd: 0 }}>Low</Tag>
            ) : null}
          </div>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {row.stockUpdatedAt ? dayjs(row.stockUpdatedAt).format("DD MMM") : "no history"}
          </Text>
        </a>
      ),
    },
    { title: "Active", dataIndex: "isActive", width: 80,
      render: (v: boolean, r: ShopProduct) =>
        <Switch checked={v} size="small"
          onChange={(checked) => updateMut.mutate({ id: r.id, p: { ...r, price: Number(r.price), mrp: r.mrp ? Number(r.mrp) : undefined, isActive: checked } as never })}
        />,
    },
    { title: "", width: 80,
      render: (_: unknown, r: ShopProduct) =>
        <Space>
          <Button icon={<EditOutlined />} size="small" onClick={() => openEdit(r)} />
          <Button icon={<DeleteOutlined />} size="small" danger
            onClick={() => Modal.confirm({
              title: "Delete this product?", okText: "Delete", okType: "danger",
              onOk: () => delMut.mutate(r.id),
            })} />
        </Space>,
    },
  ];

  return (
    <>
      <Row justify="end" style={{ marginBottom: 12 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>New Product</Button>
      </Row>
      <DataTable rowKey="id" dataSource={products} columns={columns} loading={isLoading}
        size="middle" scroll={{ x: "max-content", y: "calc(100vh - 360px)" }}
        pagination={{ pageSize: 20 }}
      />

      <StockDrawer
        productId={stockProductId}
        onClose={() => setStockProductId(null)}
      />

      <Drawer
        open={modalOpen}
        title={editing ? "Edit Product" : "New Product"}
        onClose={close}
        size={480}
        destroyOnHidden
        extra={
          <Button
            type="primary"
            loading={createMut.isPending || updateMut.isPending}
            onClick={submit}
          >
            {editing ? "Save Changes" : "Create"}
          </Button>
        }
      >
        <Form form={form} layout="vertical" className="dashboard-compact-form">
          <Form.Item name="name" label="Product Name" rules={[{ required: true }]}>
            <Input placeholder="e.g. Heavy Duty Tool Kit" maxLength={200} />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="shopCategoryId" label="Shop Category" rules={[{ required: true }]}>
                <Select placeholder="Select category">
                  {shopCats.map((c) => <Select.Option key={c.id} value={c.id}>{c.name}</Select.Option>)}
                </Select>
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="serviceCategoryId" label="Visible To"
                tooltip="Leave as 'All Heroes' for general items (shirts, gloves). Pick a service category to limit visibility to those specialists.">
                <Select allowClear placeholder="All Heroes (General)">
                  <Select.Option value={null}>🌐 All Heroes (General)</Select.Option>
                  {serviceCats.map((c) => <Select.Option key={c.id} value={c.id}>{c.name} only</Select.Option>)}
                </Select>
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="Description">
            <TextArea rows={2} maxLength={500} showCount />
          </Form.Item>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="price" label="Price (₹)" rules={[{ required: true }]}>
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="mrp" label="MRP (optional)">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="productType"
                label="Type"
                initialValue="SALARY_DEDUCTION"
                extra="Lent things are tracked one by one on the Assets tab."
              >
                <Select
                  options={[
                    { value: "SALARY_DEDUCTION", label: "Sold — deducted from pay" },
                    { value: "RETURNABLE_ASSET", label: "Lent — must come back" },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={16}>
              <Form.Item name="sizes" label="Sizes (comma separated, optional)">
                <Input placeholder="S,M,L,XL or 38,40,42" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="sortOrder" label="Sort">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="Product Image">
            <Upload listType="picture-card" fileList={imgList}
              beforeUpload={() => false}
              onChange={({ fileList: fl }) => setImgList(fl.slice(-1))}
              accept="image/*"
            >
              {imgList.length === 0 && <div>Upload</div>}
            </Upload>
            {editing?.imageUrl && imgList.length === 0 && (
              <Image alt="Product preview" src={editing.imageUrl} width={80} style={{ borderRadius: 6, marginTop: 4 }} />
            )}
          </Form.Item>
          <Form.Item name="isActive" label="Active" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}

// ── Categories tab ────────────────────────────────────────────────────────────

function CategoriesTab() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [name, setName] = useState("");

  const { data: cats = [], isLoading } = useQuery({
    queryKey: ["shop-categories"],
    queryFn: () => shopService.listCategories(),
  });

  const createMut = useMutation({
    mutationFn: (n: string) => shopService.createCategory(n),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["shop-categories"] }); message.success("Category added"); setName(""); },
    onError: () => message.error("Failed to add category"),
  });
  const toggleMut = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) =>
      shopService.updateCategory(id, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["shop-categories"] }),
  });
  const delMut = useMutation({
    mutationFn: (id: number) => shopService.deleteCategory(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["shop-categories"] }); message.success("Deleted"); },
    onError: () => message.error("Cannot delete — category may have products"),
  });

  return (
    <Card size="small" style={{ maxWidth: 720 }}>
      <Space.Compact style={{ width: "100%", marginBottom: 16 }}>
        <Input placeholder="New category name e.g. 'Apparel', 'Tools', 'Safety Gear'"
          value={name} onChange={(e) => setName(e.target.value)}
          onPressEnter={() => name.trim() && createMut.mutate(name.trim())}
        />
        <Button type="primary" icon={<PlusOutlined />}
          onClick={() => name.trim() && createMut.mutate(name.trim())}
          loading={createMut.isPending}
        >Add</Button>
      </Space.Compact>
      <DataTable size="small" rowKey="id" dataSource={cats} loading={isLoading} pagination={false}
        columns={[
          { title: "Name", dataIndex: "name", render: (n: string) => <Text strong>{n}</Text> },
          { title: "Products", dataIndex: ["_count", "products"], width: 100 },
          { title: "Active", dataIndex: "isActive", width: 100,
            render: (v: boolean, r: ShopCategory) =>
              <Switch checked={v} size="small"
                onChange={(c) => toggleMut.mutate({ id: r.id, isActive: c })}
              />,
          },
          { title: "", width: 60,
            render: (_: unknown, r: ShopCategory) =>
              <Button icon={<DeleteOutlined />} size="small" danger
                onClick={() => Modal.confirm({ title: `Delete "${r.name}"?`, okType: "danger", onOk: () => delMut.mutate(r.id) })} />,
          },
        ]}
      />
    </Card>
  );
}
