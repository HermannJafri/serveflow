import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { authorize } from "./session";
import { invalid } from "./errors";
import { commitDesk } from "./packages";
import { conflict, money, region, unavailable, unsupported } from "./shared";
export type Movement = {
  id: number;
  productId: number;
  hubId: number;
  by: number;
  createdAt: string;
  delta: number;
  note: string;
  reason: "RESTOCK" | "CORRECTION";
};
export function shopSeed(day: string, hubs: { id: number }[]) {
  const products = ["Microfibre kit", "Safety gloves", "Floor squeegee", "Vacuum cleaner", "Step ladder"].map(
    (name, i) => ({
      id: i + 1,
      name,
      pricePaise: [350, 125, 450, 8500, 2499][i] * 100,
      categoryId: i < 2 ? 1 : 2,
    }),
  );
  const movements: Movement[] = products.flatMap((p) =>
    hubs.map((h, i) => ({
      id: (p.id - 1) * hubs.length + i + 1,
      productId: p.id,
      hubId: h.id,
      by: 1,
      createdAt: day + "T08:00:00+05:30",
      delta: p.id + i + 1,
      note: "Opening count",
      reason: "CORRECTION" as const,
    })),
  );
  return { products, movements };
}
export function shop(r: LocalRequest, a: AccessMe) {
  authorize(a, "/shop");
  const { path, params, db, method, body } = r;
  const categories = ["Supplies", "Equipment"].map((name, i) => ({
    name,
    id: i + 1,
    isActive: true,
    sortOrder: i,
    iconUrl: null,
  }));
  const scope = region(db, a, params);
  const hubs = db.hubs.filter((h) => scope({ hubId: h.id }));
  const quantity = (pid: number, hid: number) =>
    db.movements.filter((m) => m.productId === pid && m.hubId === hid).reduce((s, m) => s + m.delta, 0);
  if (method === "GET") {
    if (path === "/shop/categories") return categories;
    const rows = db.products
      .filter((p) => !params.has("productId") || p.id === Number(params.get("productId")))
      .map((p) => {
        const counts = hubs.map((h) => {
          const city = db.cities.find((c) => c.id === h.cityId)!;
          const state = db.states.find((s) => s.id === city.stateId)!;
          return {
            hubId: h.id,
            hubName: h.name,
            cityId: city.id,
            cityName: city.name,
            stateId: state.id,
            stateName: state.name,
            quantity: quantity(p.id, h.id),
            issued: 0,
            unavailable: 0,
            updatedAt:
              db.movements.findLast((m) => m.productId === p.id && m.hubId === h.id)?.createdAt ?? null,
          };
        });
        return {
          productId: p.id,
          name: p.name,
          price: money(p.pricePaise),
          productType: p.categoryId === 1 ? "SALARY_DEDUCTION" : "RETURNABLE_ASSET",
          categoryName: categories[p.categoryId - 1].name,
          sizes: null,
          isActive: true,
          total: counts.reduce((s, h) => s + h.quantity, 0),
          totalIssued: 0,
          hubs: counts,
        };
      });
    if (path === "/shop/stock") return rows;
    if (path === "/shop/products")
      return rows.map((v) => {
        const category = categories.find((c) => c.name === v.categoryName)!;
        return {
          ...v,
          id: v.productId,
          stock: v.total,
          shopCategoryId: category.id,
          shopCategory: category,
          serviceCategoryId: null,
          serviceCategory: null,
          description: null,
          imageUrl: null,
          mrp: null,
          sortOrder: v.productId,
          createdAt: db.anchor,
        };
      });
  }
  const match = path.match(/^\/shop\/products\/(\d+)\/stock$/);
  if (!match) return unsupported();
  const p = db.products.find((p) => p.id === Number(match[1])) ?? unavailable();
  if (method === "GET") {
    const totals = new Map<number, number>();
    return db.movements
      .filter((m) => m.productId === p.id && hubs.some((h) => h.id === m.hubId))
      .map((m) => {
        const balanceAfter = (totals.get(m.hubId) ?? 0) + m.delta;
        totals.set(m.hubId, balanceAfter);
        return {
          ...m,
          hub: hubs.find((h) => h.id === m.hubId),
          balanceAfter,
          orderId: null,
          createdBy: { id: m.by, name: db.employees.find((u) => u.id === m.by)!.name },
        };
      })
      .reverse();
  }
  if (method !== "POST") return unsupported();
  const hub = hubs.find((h) => h.id === body.hubId) ?? unavailable(),
    current = quantity(p.id, hub.id);
  if (body.previous !== undefined && current !== body.previous)
    conflict("Stock has changed. Reopen the count.");
  if (
    typeof body.quantity !== "number" ||
    !Number.isSafeInteger(body.quantity) ||
    body.quantity < 0 ||
    body.quantity > 1000000 ||
    !["adjust", "set"].includes(String(body.mode ?? "adjust"))
  )
    invalid("quantity", "Enter a valid count.");
  const delta = body.mode === "set" ? body.quantity - current : body.quantity;
  if (!delta) conflict("Count unchanged.");
  db.movements.push({
    id: db.movements.length + 1,
    productId: p.id,
    hubId: hub.id,
    by: a.userId,
    createdAt: new Date().toISOString(),
    delta,
    reason: body.mode === "set" ? "CORRECTION" : "RESTOCK",
    note: String(body.note ?? ""),
  });
  commitDesk(r, p.id);
  return { quantity: current + delta };
}
