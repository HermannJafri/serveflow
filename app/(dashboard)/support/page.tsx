import { Support } from "@/components/demo/desk/content";
import { SupportView } from "@/features/support/components/support-view";

export default function SupportPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Support />;
  return <SupportView />;
}
