import { Reports } from "@/components/demo/desk/reports";
import { ProfitLossView } from "@/features/reports/components/profit-loss-view";

export const metadata = { title: "Profit & Loss" };

export default function ProfitLossPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="margin" />;
  return <ProfitLossView />;
}
