import { Tag } from "antd";
import type { Category, Service } from "../types";

// Category-level "days" (once used to badge a category Single Time vs Subscription) was
// retired — the real single-time/package distinction lives entirely at the ServiceVariant
// level (see the Add/Edit Service Option form's Single Service Option / Visit Package toggle),
// and a category legitimately mixes both today. These helpers just show the category name.
export function categoryLabel(category: Category | Service["category"]): string {
  if (!category) return "Service";
  return category.name;
}

export function categoryTag(category: Service["category"]) {
  if (!category) return <Tag>Service</Tag>;
  return <Tag color="blue">{category.name}</Tag>;
}
