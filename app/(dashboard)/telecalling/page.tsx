import { Calling } from "@/components/demo/desk/calling";
import { TelecallingView } from "@/features/telecalling/components/telecalling-view";

export const dynamic = "force-dynamic";

export default function TelecallingRoute() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Calling />;
  return <TelecallingView />;
}
