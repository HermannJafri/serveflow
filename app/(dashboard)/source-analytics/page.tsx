import { Reports } from "@/components/demo/desk/reports";
import { SourceAnalyticsView } from "@/features/app-analytics/components/source-analytics-view";

export const dynamic = "force-dynamic";

export default function SourceAnalyticsRoute() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="sources" />;
  return <SourceAnalyticsView />;
}
