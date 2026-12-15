import { Sales } from "@/components/demo/desk/sales";
import { TelesalesView } from "@/features/telesales/components/telesales-view";

export const dynamic = "force-dynamic";

export default function TelesalesRoute() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Sales />;
  return <TelesalesView />;
}
