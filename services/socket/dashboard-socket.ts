import { useAuthStore } from "@/stores/auth-store";
import { events } from "@/services/demo/events";

export function getDashboardSocket() {
  if (!useAuthStore.getState().isAuthenticated()) {
    throw new Error("Choose a demo profile before subscribing.");
  }
  return events.connect();
}

export function disconnectDashboardSocket() {
  events.disconnect();
}
