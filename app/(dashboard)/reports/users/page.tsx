import { Reports } from "@/components/demo/desk/reports";
import { UsersReportView } from "@/features/reports/components/users-report-view";

export const metadata = { title: "Users Report" };

export default function UsersReportPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="users" />;
  return <UsersReportView />;
}
