"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getDashboardSocket } from "@/services/socket/dashboard-socket";
import { useAuthStore } from "@/stores/auth-store";
import { appAnalyticsService } from "../services/app-analytics-service";
import type { LiveSnapshot } from "../types";
import { usePageVisible } from "./use-page-visible";

const JOIN = "join:analytics-live";
const LEAVE = "leave:analytics-live";
const SNAPSHOT = "analytics:live";
const POLL_MS = 10_000;

export type LiveStatus = "live" | "connecting" | "polling" | "denied";

/**
 * The live view: a snapshot pushed over the socket every few seconds while
 * someone is in the room, with a plain request every 10 s if the socket is
 * down. The room is left when the tab is hidden or the view closes, and
 * nothing is polled while the tab is hidden.
 */
export function useAnalyticsLive(enabled: boolean): { snapshot: LiveSnapshot | null; status: LiveStatus; loading: boolean; error: unknown } {
  const accessToken = useAuthStore((state) => state.accessToken);
  const visible = usePageVisible();
  const [pushed, setPushed] = useState<LiveSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [denied, setDenied] = useState(false);

  const listening = enabled && visible && Boolean(accessToken);

  useEffect(() => {
    if (!listening) return;
    const socket = getDashboardSocket();

    const join = () => {
      setConnected(true);
      socket.emit(JOIN);
    };
    const onDisconnect = () => setConnected(false);
    const onSnapshot = (snapshot: LiveSnapshot) => setPushed(snapshot);
    const onDenied = (payload: { code?: string } | undefined) => {
      if (payload?.code === "ANALYTICS_LIVE_DENIED") setDenied(true);
    };

    socket.on("connect", join);
    socket.on("disconnect", onDisconnect);
    socket.on(SNAPSHOT, onSnapshot);
    socket.on("socket:authorization_error", onDenied);
    if (socket.connected) join();

    return () => {
      socket.emit(LEAVE);
      socket.off("connect", join);
      socket.off("disconnect", onDisconnect);
      socket.off(SNAPSHOT, onSnapshot);
      socket.off("socket:authorization_error", onDenied);
      setConnected(false);
    };
  }, [listening]);

  const socketLive = listening && connected && !denied;
  const poll = useQuery({
    queryKey: ["app-analytics", "live"],
    queryFn: appAnalyticsService.live,
    enabled: listening && !socketLive,
    refetchInterval: listening && !socketLive ? POLL_MS : false,
  });

  const snapshot = socketLive && pushed ? pushed : (poll.data ?? pushed);
  const status: LiveStatus = denied ? "denied" : socketLive ? (pushed ? "live" : "connecting") : "polling";
  return { snapshot, status, loading: !snapshot && (poll.isPending || socketLive), error: poll.error };
}
