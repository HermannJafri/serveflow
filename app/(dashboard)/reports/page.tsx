import { Reports } from "@/components/demo/desk/reports";
import { ReportsLanding } from "@/features/reports/components/reports-landing";

export const metadata = { title: "Reports" };

export default function ReportsPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="overview" />;
  return <ReportsLanding />;
}
