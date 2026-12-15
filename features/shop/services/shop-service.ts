import apiClient from "@/services/api/client";

export interface ShopCategory {
  id: number;
  name: string;
  iconUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  _count?: { products: number };
}

export interface ShopProduct {
  id: number;
  shopCategoryId: number;
  /** Sold to the hero, or lent to them. Decides whether their pay is touched. */
  productType: "SALARY_DEDUCTION" | "RETURNABLE_ASSET";
  serviceCategoryId: number | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: string;
  mrp: string | null;
  sizes: string | null;
  /** Across every hub. What one hub holds is in the Stock tab. */
  stock: number;
  /** When the stock last moved. Null: nothing recorded yet. */
  stockUpdatedAt?: string | null;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  shopCategory: { id: number; name: string };
  serviceCategory: { id: number; name: string } | null;
}

export interface CreateProductPayload {
  shopCategoryId: number;
  productType?: "SALARY_DEDUCTION" | "RETURNABLE_ASSET";
  serviceCategoryId?: number | null;
  name: string;
  description?: string;
  price: number;
  mrp?: number;
  sizes?: string;
  sortOrder?: number;
  isActive?: boolean;
  image?: File;
}

function productFormData(p: CreateProductPayload) {
  const fd = new FormData();
  fd.append("shopCategoryId", String(p.shopCategoryId));
  if (p.productType) fd.append("productType", p.productType);
  if (p.serviceCategoryId != null) fd.append("serviceCategoryId", String(p.serviceCategoryId));
  else if (p.serviceCategoryId === null) fd.append("serviceCategoryId", "null");
  fd.append("name", p.name);
  if (p.description) fd.append("description", p.description);
  fd.append("price", String(p.price));
  if (p.mrp != null) fd.append("mrp", String(p.mrp));
  if (p.sizes) fd.append("sizes", p.sizes);
  if (p.sortOrder != null) fd.append("sortOrder", String(p.sortOrder));
  if (p.isActive != null) fd.append("isActive", String(p.isActive));
  if (p.image) fd.append("image", p.image);
  return fd;
}

export type ShopOrderStatus = "PLACED" | "CONFIRMED" | "DISPATCHED" | "DELIVERED" | "CANCELLED";
export type ShopPaymentMethod = "SALARY_DEDUCTION" | "CASH";

export interface ShopOrderItem {
  id: number;
  name: string;
  size: string | null;
  unitPrice: string | number;
  quantity: number;
  totalAmount: string | number;
}

export interface ShopOrder {
  id: number;
  orderNo: string;
  status: ShopOrderStatus;
  paymentMethod: ShopPaymentMethod;
  itemsTotal: string | number;
  heroNote: string | null;
  adminNote: string | null;
  placedAt: string;
  deliveredAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  items: ShopOrderItem[];
  hero?: { id: number; name: string | null; phone: string; hub: { name: string } | null };
}

export const shopService = {
  // Categories
  listCategories: () =>
    apiClient.get<{ data: ShopCategory[] }>("/shop/categories").then((r) => r.data.data),
  createCategory: (name: string, sortOrder = 0) =>
    apiClient.post<{ data: ShopCategory }>("/shop/categories", { name, sortOrder }).then((r) => r.data.data),
  updateCategory: (id: number, payload: Partial<{ name: string; sortOrder: number; isActive: boolean }>) =>
    apiClient.patch<{ data: ShopCategory }>(`/shop/categories/${id}`, payload).then((r) => r.data.data),
  deleteCategory: (id: number) => apiClient.delete(`/shop/categories/${id}`),

  // Products
  listProducts: () =>
    apiClient.get<{ data: ShopProduct[] }>("/shop/products").then((r) => r.data.data),
  createProduct: (payload: CreateProductPayload) =>
    apiClient.post<{ data: ShopProduct }>("/shop/products", productFormData(payload), {
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data.data),
  updateProduct: (id: number, payload: Partial<CreateProductPayload>) =>
    apiClient.patch<{ data: ShopProduct }>(`/shop/products/${id}`, productFormData(payload as CreateProductPayload), {
      headers: { "Content-Type": "multipart/form-data" },
    }).then((r) => r.data.data),
  deleteProduct: (id: number) => apiClient.delete(`/shop/products/${id}`),

  listOrders: (params: { status?: ShopOrderStatus; heroId?: number } = {}) =>
    apiClient.get<{ data: ShopOrder[] }>("/shop/orders", { params }).then((r) => r.data.data),

  /**
   * Moves an order along.
   *
   * DELIVERED is the step that charges the hero: unless the order is marked
   * CASH, it posts a one-off deduction onto their payslip. The server refuses
   * to post it twice.
   */
  updateOrderStatus: (
    id: number,
    payload: { status: ShopOrderStatus; paymentMethod?: ShopPaymentMethod; adminNote?: string; reason?: string },
  ) => apiClient.patch<{ data: ShopOrder }>(`/shop/orders/${id}/status`, payload).then((r) => r.data.data),
};

/** What one hub holds of one product. */
export interface HubStockRow {
  hubId: number;
  hubName: string;
  cityId: number;
  cityName: string;
  stateId: number;
  stateName: string;
  quantity: number;
  /** Out with heroes. Always 0 for something sold rather than lent. */
  issued: number;
  /** Broken, being repaired, or lost — owned but not issuable. */
  unavailable: number;
  updatedAt: string | null;
}

/** One product's stock across the hubs asked for. */
export interface ProductStockRow {
  productId: number;
  name: string;
  sizes: string | null;
  isActive: boolean;
  productType: "SALARY_DEDUCTION" | "RETURNABLE_ASSET";
  categoryName: string;
  /** Summed over the hubs in `hubs`, so a city filter totals that city. */
  total: number;
  /** Out with heroes, over the same hubs. */
  totalIssued: number;
  hubs: HubStockRow[];
}

/** One line of a product's stock history. */
export interface StockMovement {
  id: number;
  hub?: { id: number; name: string } | null;
  delta: number;
  balanceAfter: number;
  reason: "PURCHASE" | "ORDER_CANCELLED" | "RESTOCK" | "CORRECTION";
  note: string | null;
  orderId: number | null;
  createdAt: string;
  createdBy?: { id: number; name: string } | null;
}

/**
 * Changes one hub's count of one product.
 *
 * mode "adjust" adds what arrived; mode "set" states what was counted on the
 * shelf. Either way the difference is what lands in the ledger.
 */
export function adjustStock(
  productId: number,
  input: { hubId: number; quantity: number; mode?: "adjust" | "set"; note?: string },
) {
  return apiClient
    .post<{ data: { quantity: number } }>(`/shop/products/${productId}/stock`, input)
    .then((r) => r.data.data);
}

export function getStockHistory(productId: number, hubId?: number) {
  return apiClient
    .get<{ data: StockMovement[] }>(`/shop/products/${productId}/stock`, {
      params: hubId ? { hubId } : {},
    })
    .then((r) => r.data.data);
}

/**
 * Stock across the network, narrowed to a state, a city or one hub.
 *
 * Hubs holding none of something are still returned, at zero — the screen is
 * most often opened to find out who needs a delivery.
 */
export function listStockByLocation(
  filter: { stateId?: number; cityId?: number; hubId?: number; productId?: number } = {},
) {
  return apiClient
    .get<{ data: ProductStockRow[] }>("/shop/stock", { params: filter })
    .then((r) => r.data.data);
}

// ── Assets: the things the company lends out and expects back ────────────────

export type ShopProductType = "SALARY_DEDUCTION" | "RETURNABLE_ASSET";

export type ShopAssetStatus =
  | "AVAILABLE"
  | "ISSUED"
  | "UNDER_MAINTENANCE"
  | "DAMAGED"
  | "LOST"
  | "RETIRED";

export type ShopAssetCondition = "GOOD" | "DAMAGED" | "LOST";

export type ShopAssetEventType =
  | "ADDED"
  | "ISSUED"
  | "RETURNED"
  | "MARKED_DAMAGED"
  | "MARKED_LOST"
  | "REPAIRED"
  | "RETIRED"
  | "TRANSFERRED";

export interface ShopAsset {
  id: number;
  assetCode: string;
  serialNumber: string | null;
  status: ShopAssetStatus;
  condition: ShopAssetCondition;
  issuedAt: string | null;
  purchaseValue: string | null;
  notes: string | null;
  createdAt: string;
  product: { id: number; name: string; imageUrl: string | null };
  hub: { id: number; name: string; city: { id: number; name: string; stateId: number } };
  /** Who holds it. Null unless the status is ISSUED. */
  hero: { id: number; name: string | null; phone: string } | null;
}

/** One thing that happened to one asset. */
export interface ShopAssetEvent {
  id: number;
  type: ShopAssetEventType;
  condition: ShopAssetCondition | null;
  statusAfter: ShopAssetStatus;
  deductionAmount: string | null;
  payrollComponentId: number | null;
  orderId: number | null;
  remarks: string | null;
  createdAt: string;
  hero: { id: number; name: string | null; phone: string } | null;
  createdBy: { id: number; name: string } | null;
}

export const assetService = {
  list: (
    filter: {
      status?: ShopAssetStatus;
      productId?: number;
      hubId?: number;
      cityId?: number;
      stateId?: number;
      heroId?: number;
      search?: string;
    } = {},
  ) => apiClient.get<{ data: ShopAsset[] }>("/shop/assets", { params: filter }).then((r) => r.data.data),

  /** Puts new units on a hub's shelf — a delivery of five drills, say. */
  add: (payload: {
    productId: number;
    hubId: number;
    count: number;
    assetCodes?: (string | null)[];
    serialNumbers?: (string | null)[];
    purchaseValue?: number | null;
    notes?: string;
  }) => apiClient.post<{ data: { id: number; assetCode: string }[] }>("/shop/assets", payload).then((r) => r.data.data),

  /** The office handing a tool straight to a hero, with no order behind it. */
  issue: (assetId: number, payload: { heroId: number; remarks?: string }) =>
    apiClient.post(`/shop/assets/${assetId}/issue`, payload).then((r) => r.data),

  /**
   * Taking a tool back.
   *
   * The deduction is whatever is typed here and nothing else — an asset's
   * value never turns into a charge on its own.
   */
  returnAsset: (
    assetId: number,
    payload: {
      condition: ShopAssetCondition;
      repairable?: boolean;
      deductionAmount?: number | null;
      remarks?: string;
    },
  ) => apiClient.post(`/shop/assets/${assetId}/return`, payload).then((r) => r.data),

  repair: (assetId: number, remarks?: string) =>
    apiClient.post(`/shop/assets/${assetId}/repair`, { remarks }).then((r) => r.data),
  retire: (assetId: number, remarks?: string) =>
    apiClient.post(`/shop/assets/${assetId}/retire`, { remarks }).then((r) => r.data),
  transfer: (assetId: number, hubId: number, remarks?: string) =>
    apiClient.post(`/shop/assets/${assetId}/transfer`, { hubId, remarks }).then((r) => r.data),

  history: (assetId: number) =>
    apiClient.get<{ data: ShopAssetEvent[] }>(`/shop/assets/${assetId}/history`).then((r) => r.data.data),

  /**
   * Every hand-back across every asset, newest first.
   *
   * The per-asset history answers "where has this been". This answers the
   * other question: what came back, in what state, and what was charged.
   */
  returns: (filter: { hubId?: number; cityId?: number; stateId?: number; productId?: number } = {}) =>
    apiClient
      .get<{ data: AssetReturnEvent[] }>("/shop/assets/returns", { params: filter })
      .then((r) => r.data.data),
};

/** A return, with enough of its asset attached to read on its own. */
export interface AssetReturnEvent extends ShopAssetEvent {
  asset: {
    id: number;
    assetCode: string;
    serialNumber: string | null;
    product: { id: number; name: string };
    hub: { id: number; name: string; city: { id: number; name: string } };
  };
}
