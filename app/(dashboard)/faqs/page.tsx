import { Content } from "@/components/demo/desk/content";
import { FaqsView } from "@/features/faqs/components/faqs-view";

export default function FaqsPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Content />;
  return <FaqsView />;
}
