"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getDashboardSocket } from "@/services/socket/dashboard-socket";
import { useAuthStore } from "@/stores/auth-store";

const EVENTS = {
  HERO_NEW_APPLICATION: "hero:new_application",
  HERO_STATUS_CHANGED: "hero:status_changed",
} as const;

export function useDashboardSocket() {
  const queryClient = useQueryClient();
  // Someone signed out (a fresh browser opening "/") is sent to /login by the
  // shell. Opening the socket without a session throws, which would crash the
  // page before that redirect runs. A refreshed token gets a new socket, so
  // the listeners follow it.
  const accessToken = useAuthStore((state) => state.accessToken);

  useEffect(() => {
    if (!accessToken) return;
    const socket = getDashboardSocket();

    const handleNewApplication = () => {
      void queryClient.invalidateQueries({ queryKey: ["heroes"] });
    };

    const handleStatusChanged = () => {
      void queryClient.invalidateQueries({ queryKey: ["heroes"] });
    };

    socket.on(EVENTS.HERO_NEW_APPLICATION, handleNewApplication);
    socket.on(EVENTS.HERO_STATUS_CHANGED, handleStatusChanged);

    return () => {
      socket.off(EVENTS.HERO_NEW_APPLICATION, handleNewApplication);
      socket.off(EVENTS.HERO_STATUS_CHANGED, handleStatusChanged);
    };
  }, [queryClient, accessToken]);
}
