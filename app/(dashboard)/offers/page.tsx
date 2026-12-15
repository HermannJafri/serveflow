import { Offers } from "@/components/demo/desk/offers";
import { CouponsView } from "@/features/settings/components/coupons-view";

export const metadata = { title: "Offers & Promo Codes" };
export const dynamic = "force-dynamic";

export default function OffersPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Offers />;
  return <CouponsView />;
}
