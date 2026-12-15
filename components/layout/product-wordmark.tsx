import { PRODUCT_INITIALS, PRODUCT_NAME } from "@/constants/product";

export function ProductWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="product-wordmark" aria-label={compact ? PRODUCT_NAME : undefined}>
      {compact ? PRODUCT_INITIALS : PRODUCT_NAME}
    </span>
  );
}
