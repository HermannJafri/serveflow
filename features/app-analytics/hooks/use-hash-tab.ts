"use client";

import { useCallback, useEffect, useState } from "react";

function readHash(): string {
  return typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, "");
}

/**
 * The open tab, kept in the URL hash ("/app-analytics#funnel"). Only a tab in
 * `allowed` is ever active: a hash for one the person may not see (or that does
 * not exist) opens the first tab they can.
 */
export function useHashTab(allowed: readonly string[]): [string, (key: string) => void] {
  const [hash, setHash] = useState("");

  useEffect(() => {
    const sync = () => setHash(readHash());
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  const active = allowed.includes(hash) ? hash : (allowed[0] ?? "");

  const select = useCallback((key: string) => {
    // replaceState: switching tabs should not fill the back button.
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${key}`);
    setHash(key);
  }, []);

  return [active, select];
}
