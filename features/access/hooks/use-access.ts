"use client";

import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth-store";
import { getMyAccess } from "../services/access-service";

export const ACCESS_ME_QUERY_KEY = ["access", "me"] as const;

/**
 * Routes whose permission key is not the route itself. Everything else in the
 * sidebar uses its route as its key, exactly as the backend's catalogue does.
 */
const ROUTE_KEYS: Readonly<Record<string, string>> = {
  "/bookings/capacity-planning": "/bookings#capacity",
  "/meta-analytics": "/app-analytics#meta",
  "/source-analytics": "/app-analytics#meta",
};

/**
 * Screens every signed-in person may open whatever their role: each shows the
 * person their own records only, and the API answers for req.user alone, so
 * there is nothing in them to grant or withhold.
 */
const ALWAYS_VIEWABLE: ReadonlySet<string> = new Set(["/my-attendance", "/my-pay"]);

export function permissionKeyForRoute(route: string): string {
  return ROUTE_KEYS[route] ?? route;
}

/**
 * What the signed-in person can open and do, from GET /access/me.
 *
 * The server works it out — role, their own exceptions, super admin — so the
 * dashboard never downloads anyone else's rules or re-implements the logic.
 * The API enforces the same answer; this only decides what to show.
 */
export function useAccess() {
  const authenticated = useAuthStore((state) => Boolean(state.accessToken && state.user));
  const userId = useAuthStore((state) => state.user?.id);
  const query = useQuery({
    queryKey: [...ACCESS_ME_QUERY_KEY, userId],
    queryFn: getMyAccess,
    enabled: authenticated,
    staleTime: 60_000,
  });

  const me = query.data;
  const isSuperAdmin = me?.isSuperAdmin === true;
  const permissions = useMemo(() => new Set(me?.permissions ?? []), [me]);
  const visible = useMemo(() => new Set(me?.visible ?? []), [me]);

  /** An action or a Home block, granted outright. */
  const can = useCallback((key: string) => isSuperAdmin || permissions.has(key), [isSuperAdmin, permissions]);

  /** A screen (by route or key) or a tab that can be opened. */
  const canView = useCallback(
    (key: string) => isSuperAdmin || ALWAYS_VIEWABLE.has(key) || visible.has(permissionKeyForRoute(key)),
    [isSuperAdmin, visible],
  );

  return {
    me,
    isSuperAdmin,
    ready: query.isSuccess,
    loading: query.isLoading,
    failed: query.isError,
    can,
    canView,
    refetch: query.refetch,
  };
}

/**
 * The tabs of a screen, or of a tab, that the person may open.
 *
 * A screen's tabs are `<screen>#<tab>` ("/bookings#assigned"); a tab's own
 * tabs are `<tab>/<sub>` ("/hra/payroll#incentives/OVERTIME"). Pass the
 * screen's or tab's key and the tabs as they are.
 */
export function useAllowedTabs<T extends { key: string }>(parentKey: string | undefined, tabs: T[]): T[] {
  const { canView, ready } = useAccess();
  return useMemo(() => {
    if (!parentKey) return tabs;
    if (!ready) return [];
    const separator = parentKey.includes("#") ? "/" : "#";
    return tabs.filter((tab) => canView(`${parentKey}${separator}${tab.key}`));
  }, [canView, parentKey, ready, tabs]);
}
