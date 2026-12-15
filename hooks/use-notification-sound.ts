"use client";

import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import apiClient from "@/services/api/client";
import { getDashboardSocket } from "@/services/socket/dashboard-socket";
import { useAuthStore } from "@/stores/auth-store";

interface SoundSettings {
  newBookingSound?: string;
  newBookingSoundEnabled?: boolean;
  newMessageSound?: string;
  newMessageSoundEnabled?: boolean;
}

/**
 * The support sound arrives under `booking`, not `support`.
 *
 * /settings/public groups rows by their `category` column but names them from
 * their key, and the two support sounds are keyed `support.newMessageSound`
 * while sitting in category `booking` — deliberately, so they show up beside
 * the booking sound in the settings screen. The grouping drops the `support.`
 * half, so the server answers `booking.newMessageSound` and there is no
 * `support` group at all.
 *
 * Read from both, because the server is free to be corrected later and a
 * doorbell that goes quiet on a settings refactor is the bug this is fixing.
 */
interface PublicSettings {
  booking?: SoundSettings;
  support?: SoundSettings;
}

/**
 * The dashboard's public settings, fetched once for every sound that needs them.
 *
 * One query key, so a page with both the booking doorbell and the support one
 * asks the server once rather than twice.
 *
 * Short cache on purpose: the usual way these change is somebody uploading a
 * sound in another tab of this same dashboard and then expecting the next
 * event to ring. Five minutes of cache made that "it didn't work".
 */
function usePublicSettings() {
  const accessToken = useAuthStore((state) => state.accessToken);
  return useQuery({
    queryKey: ["settings", "public", "sounds"],
    // The envelope is { success, message, data } like every other endpoint —
    // reading r.data alone hands back the envelope, and every setting reads
    // undefined without a single error to show for it.
    queryFn: () =>
      apiClient.get<{ data: PublicSettings }>("/settings/public").then((r) => r.data.data),
    enabled: Boolean(accessToken),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

/**
 * Rings an uploaded sound when a socket event arrives.
 *
 * Lives in the shell rather than on the page it belongs to, because an event
 * landing on a screen nobody is watching is the whole problem it solves — the
 * operator is usually somewhere else in the dashboard when it comes in.
 *
 * Browsers refuse to play audio until the person has interacted with the page,
 * and a refusal is silent. So the first click or key press primes the element
 * (played muted and immediately paused), which is what buys the right to play
 * it later without a gesture. Without that, the very first event after a page
 * load would ring for nobody.
 */
function useSocketSound(url: string, enabled: boolean, events: string[]) {
  const accessToken = useAuthStore((state) => state.accessToken);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const primedRef = useRef(false);

  // One element per sound, kept across renders so a burst of events does not
  // build a pile of them.
  useEffect(() => {
    if (!enabled) {
      audioRef.current = null;
      primedRef.current = false;
      return;
    }
    const audio = new Audio(url);
    audio.preload = "auto";
    audioRef.current = audio;
    primedRef.current = false;
  }, [enabled, url]);

  useEffect(() => {
    if (!enabled) return;
    const prime = () => {
      const audio = audioRef.current;
      if (!audio || primedRef.current) return;
      primedRef.current = true;
      const wasMuted = audio.muted;
      audio.muted = true;
      void audio
        .play()
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = wasMuted;
        })
        .catch(() => {
          // Still not allowed — the next gesture gets another go.
          audio.muted = wasMuted;
          primedRef.current = false;
        });
    };
    window.addEventListener("pointerdown", prime);
    window.addEventListener("keydown", prime);
    return () => {
      window.removeEventListener("pointerdown", prime);
      window.removeEventListener("keydown", prime);
    };
  }, [enabled]);

  const eventKey = events.join(",");
  useEffect(() => {
    if (!accessToken || !enabled) return;
    const socket = getDashboardSocket();
    const names = eventKey.split(",").filter(Boolean);
    const ring = () => {
      const audio = audioRef.current;
      if (!audio) return;
      // Start it over, so two events seconds apart are two rings rather than
      // the second being swallowed by the first still playing.
      audio.currentTime = 0;
      // A browser that still refuses is not an error worth surfacing: the
      // event has already arrived on screen, the sound was the extra.
      void audio.play().catch(() => undefined);
    };
    names.forEach((name) => socket.on(name, ring));
    return () => {
      names.forEach((name) => socket.off(name, ring));
    };
  }, [accessToken, enabled, eventKey]);
}

/** The doorbell for a new booking — Settings → Booking → New booking sound. */
export function useNewBookingSound() {
  const { data } = usePublicSettings();
  const url = data?.booking?.newBookingSound?.trim() || "";
  useSocketSound(url, data?.booking?.newBookingSoundEnabled !== false && url !== "", [
    "booking:new",
  ]);
}

/** The same, for a customer or hero writing in — Settings → Booking → Support chat sound. */
export function useSupportChatSound() {
  const { data } = usePublicSettings();
  const sound = data?.support?.newMessageSound ?? data?.booking?.newMessageSound;
  const on =
    data?.support?.newMessageSoundEnabled ?? data?.booking?.newMessageSoundEnabled;
  const url = sound?.trim() || "";
  useSocketSound(url, on !== false && url !== "", ["support:message:new"]);
}
