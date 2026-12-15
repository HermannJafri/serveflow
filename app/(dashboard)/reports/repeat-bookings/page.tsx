import { Reports } from "@/components/demo/desk/reports";
import { ServicePerformanceReportView } from "@/features/reports/components/service-performance-report-view";

export const metadata = { title: "Service Performance" };

export default function ServicePerformanceReportPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="services" />;
  return <ServicePerformanceReportView />;
}
