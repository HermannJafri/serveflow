import { Content } from "@/components/demo/desk/content";
import { SocialView } from "@/features/social/components/social-view";

export default function SocialPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Content social />;
  return <SocialView />;
}
