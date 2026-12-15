import { Reports } from "@/components/demo/desk/reports";
import { CustomersReportView } from "@/features/reports/components/customers-report-view";

export const metadata = { title: "Customers Report" };

export default function CustomersReportPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="customers" />;
  return <CustomersReportView />;
}
