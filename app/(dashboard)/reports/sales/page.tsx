import { Reports } from "@/components/demo/desk/reports";
import { SalesReportView } from "@/features/reports/components/sales-report-view";

export const metadata = { title: "Sales Report" };

export default function SalesReportPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="sales" />;
  return <SalesReportView />;
}
