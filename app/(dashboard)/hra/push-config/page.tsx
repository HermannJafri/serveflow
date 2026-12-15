import { redirect } from "next/navigation";

/**
 * HR Admin → Push Notifications moved into Admin → Social Posts → Push
 * Notifications, where every notification heroes and customers get is kept.
 * Old links and bookmarks land there.
 */
export default function HraPushConfigPage() {
  redirect("/social");
}
