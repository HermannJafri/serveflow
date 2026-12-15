import { MyPay } from "@/components/demo/desk/admin";
import { MyPayView } from "@/features/payroll-hub/components/my-pay-view";

export default function MyPayPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <MyPay />;
  return <MyPayView />;
}
