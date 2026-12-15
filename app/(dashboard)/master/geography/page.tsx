import { Geography } from "@/components/demo/desk/admin";
import { Suspense } from "react";
import { GeographyView } from "@/features/master/components/geography-view";

export default function GeographyPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Geography />;
  return (
    <Suspense>
      <GeographyView />
    </Suspense>
  );
}
