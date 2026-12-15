import { Permissions } from "@/components/demo/desk/admin";
import { AccessControlView } from "@/features/access/components/access-control-view";

export const dynamic = "force-dynamic";

export default function AccessControlRoute() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Permissions />;
  return <AccessControlView />;
}
