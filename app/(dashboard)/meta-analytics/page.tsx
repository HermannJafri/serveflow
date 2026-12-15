import { Reports } from "@/components/demo/desk/reports";
import { MetaAnalyticsView } from "@/features/app-analytics/components/meta-analytics-view";

export const dynamic = "force-dynamic";

export default function MetaAnalyticsRoute() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="meta" />;
  return <MetaAnalyticsView />;
}
