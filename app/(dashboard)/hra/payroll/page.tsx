import { Suspense } from "react";
import { PayrollHubView } from "@/components/demo/workforce/payroll";

export const dynamic = "force-dynamic";

export default function PayrollPage() {
  return (
    <Suspense>
      <PayrollHubView />
    </Suspense>
  );
}
