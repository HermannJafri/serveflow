"use client";

import { localLink } from "@/lib/app-mode";
import { App } from "antd";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { clearBookingClipboard } from "@/features/bookings/utils/booking-clipboard";
import { resetDataset, exportSnapshot } from "@/services/demo/db";
import { broadcast, channelName, events } from "@/services/demo/events";
import { useAuthStore } from "@/stores/auth-store";

function clearSession() {
  useAuthStore.getState().logout();
  try { clearBookingClipboard(); } catch { /* Storage may be restricted. */ }
}

export function DemoSessionSync() {
  const qc = useQueryClient();
  const router = useRouter();
  const token = useAuthStore(state => state.accessToken);
  useEffect(() => {
    const refresh = () => { void qc.invalidateQueries(); };
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(channelName) : null;
    if (channel) channel.onmessage = event => {
      if (event.data === "reset") {
        clearSession();
        qc.clear();
        router.replace("/login");
      } else if (event.data === "revision") refresh();
    };
    const topics = ["booking:updated","customer:updated","hero:updated","workforce:updated","finance:updated"];
    for (const topic of topics) events.on(topic, refresh);
    const stopOutbound = (e: MouseEvent) => {
      const anchor = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!anchor) return;
      if (localLink(anchor.getAttribute("href")!)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    document.addEventListener("click", stopOutbound, true);
    document.addEventListener("auxclick", stopOutbound, true);
    return () => {
      channel?.close();
      for (const topic of topics) events.off(topic,refresh);
      document.removeEventListener("click", stopOutbound, true);
      document.removeEventListener("auxclick", stopOutbound, true);
    };
  }, [qc, router, token]);
  return null;
}

export function useDemoControls() {
  const { modal, message } = App.useApp();
  const qc = useQueryClient();
  const router = useRouter();
  const reset = () => modal.confirm({
    title: "Reset demo data?",
    content: "Replace local changes with fresh fictional records and sign out all demo tabs in this browser. Your theme will stay the same.",
    okText: "Reset demo data",
    okButtonProps: { danger: true },
    async onOk() {
      try {
        await qc.cancelQueries();
        await resetDataset();
        broadcast("reset");
        clearSession();
        qc.clear();
        router.replace("/login");
        void message.success("Demo data reset");
      } catch (error) {
        void message.error(error instanceof Error ? error.message : "Reset failed");
      }
    },
  });
  const download = async () => {
    try {
      const blob = new Blob([await exportSnapshot()], { type: "application/json" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "serveflow-demo-snapshot.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      void message.error("Cannot read the local snapshot.");
    }
  };
  return { reset, download };
}
