"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { filtersFromParams, filtersToSearch, type AnalyticsFilterState } from "../lib/filters";

/**
 * The shared filters (and the customer open in Journey), kept in the URL's
 * query string so a link to a view can be sent to someone else. The tab lives
 * in the hash, so changing the filters keeps the tab.
 */
export function useAnalyticsUrl() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const queryString = searchParams.toString();

  // Rebuilt only when the query string changes, so "today" is not re-read on every render.
  const filters = useMemo(() => filtersFromParams(new URLSearchParams(queryString)), [queryString]);
  const customerId = useMemo(() => {
    const raw = new URLSearchParams(queryString).get("customer");
    const id = raw ? Number(raw) : NaN;
    return Number.isInteger(id) && id > 0 ? id : null;
  }, [queryString]);

  const write = useCallback(
    (next: AnalyticsFilterState, customer: number | null) => {
      const search = filtersToSearch(next, { customer: customer ? String(customer) : null });
      const hash = typeof window === "undefined" ? "" : window.location.hash;
      router.replace(`${pathname}?${search}${hash}`, { scroll: false });
    },
    [pathname, router],
  );

  const setFilters = useCallback(
    (patch: Partial<AnalyticsFilterState>) => write({ ...filters, ...patch }, customerId),
    [filters, customerId, write],
  );
  const setCustomerId = useCallback((id: number | null) => write(filters, id), [filters, write]);

  return { filters, setFilters, customerId, setCustomerId };
}
