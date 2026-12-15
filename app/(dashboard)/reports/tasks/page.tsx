import { Reports } from "@/components/demo/desk/reports";
import { TasksReportView } from "@/features/reports/components/tasks-report-view";

export const metadata = { title: "Tasks Report" };

export default function TasksReportPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="tasks" />;
  return <TasksReportView />;
}
