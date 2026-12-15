import { Missing } from "@/components/demo/desk/admin";
import { LegacyContentView } from "@/features/legacy-content/components/legacy-content-view";

export default function LegacyContentPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Missing />;
  return <LegacyContentView />;
}
