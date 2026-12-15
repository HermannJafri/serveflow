import { Shop } from "@/components/demo/desk/content";
import { ShopView } from "@/features/shop/components/shop-view";

export default function ShopPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Shop />;
  return <ShopView />;
}
