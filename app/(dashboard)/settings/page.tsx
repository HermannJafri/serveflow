import { Settings } from "@/components/demo/desk/admin";
import { AppConfigView } from "@/features/settings/components/app-config-view";

export const dynamic = "force-dynamic";

export default function SettingsRoute() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Settings />;
  return (
    <AppConfigView
      categories={[
        "heroContent",
        "customerContent",
        "websiteContent",
        "splash",
        "support",
        "booking",
        "wallet",
        "app",
      ]}
      pageTitle="App Settings"
      pageSubtitle="How heroes are paid, public terms and privacy text, support contact details, and the booking rules the apps run on."
      permissionSectionKey="/settings"
    />
  );
}
