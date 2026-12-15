"use client";

import { useState, type ReactNode } from "react";
import { App, Drawer, Spin } from "antd";
import { SearchOutlined, PlusOutlined, LeftOutlined, RightOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listActiveHubs } from "@/features/master/services/master-service";
import { listServices } from "@/features/catalog/services/catalog-service";
import { getApiErrorMessage } from "@/lib/utils/errors";
import css from "./operations.module.css";

export { css };
export const rupees = (v: number | string) =>
  Number(v).toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2,
    maximumFractionDigits: 2,
  });
export const dayLabel = (v?: string | null) =>
  v
    ? new Date(v).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      })
    : "Unscheduled";
export const size = 15;

export function useHubs() {
  return useQuery({ queryKey: ["home", "filters", "hubs"], queryFn: () => listActiveHubs() });
}

export function useCatalog() {
  return useQuery({
    queryKey: ["catalog", "services", "demo"],
    queryFn: () => listServices({ active: "true" }),
  });
}

export function useSave<T>(onSave: (result: T) => void) {
  const qc = useQueryClient();
  const { message } = App.useApp();
  return useMutation({
    mutationFn: (action: () => Promise<T>) => action(),
    onSuccess: async (result) => {
      await qc.invalidateQueries({
        predicate: (q) =>
          [
            "desk",
            "catalog",
            "support-unread",
            "settings",
            "bookings",
            "customers",
            "heroes",
            "home",
            "workforce",
            "finance",
            "hra-attendance-today",
          ].includes(String(q.queryKey[0])),
      });
      onSave(result);
      void message.success({ key: "demo-saved", content: "Saved in this browser", duration: 1.4 });
    },
  });
}

export function ErrorText({ error, retry }: { error: unknown; retry?: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className={css.error}>
      {getApiErrorMessage(error, error instanceof Error ? error.message : "Unable to load local data.")}
      {retry && (
        <button type="button" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Heading({
  title,
  sub,
  add,
  onAdd,
}: {
  title: string;
  sub: string;
  add?: string;
  onAdd?: () => void;
}) {
  return (
    <header className={css.heading}>
      <div>
        <h2>{title}</h2>
        <p>{sub}</p>
      </div>
      {onAdd && (
        <button className={css.primary} onClick={onAdd}>
          <PlusOutlined aria-hidden="true" /> {add}
        </button>
      )}
    </header>
  );
}

export function Search({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className={css.search}>
      <SearchOutlined />
      <input
        type="search"
        aria-label="Search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function Panel({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  return (
    <Drawer
      open
      onClose={close}
      title={title}
      size="min(100vw, 568px)"
      styles={{ section: { background: "var(--jf-surface)" }, wrapper: { width: "min(100vw, 568px)" } }}
      rootClassName={css.drawer}
    >
      <div className={css.space}>{children}</div>
    </Drawer>
  );
}

export function Metrics({ values }: { values: [string, ReactNode][] }) {
  return (
    <dl className={css.metrics}>
      {values.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Grid<T extends { id: number }>({
  rows,
  cols,
  loading,
  error,
  retry,
  page,
  total,
  change,
}: {
  rows: T[];
  cols: [string, (row: T) => ReactNode, "numeric"?][];
  loading: boolean;
  error: unknown;
  retry: () => void;
  page: number;
  total: number;
  change: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (error) return <ErrorText error={error} retry={retry} />;
  if (loading)
    return (
      <div className={css.empty}>
        <Spin /> Loading records…
      </div>
    );
  return (
    <>
      {!rows.length ? (
        <p className={css.empty}>No matching records. Try changing the filters.</p>
      ) : (
        <div className={css.scroller}>
          <table className={css.table}>
            <thead>
              <tr>
                {cols.map(([heading, , align]) => (
                  <th data-align={align} scope="col" key={heading}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  {cols.map(([heading, render, align]) => (
                    <td data-align={align} data-title={heading} key={heading}>
                      {render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <footer className={css.pagination}>
        <span aria-live="polite">
          {total ? (page - 1) * size + 1 : 0}–{Math.min(page * size, total)} of {total}
        </span>
        <button disabled={page <= 1} aria-label="Previous page" onClick={() => change(page - 1)}>
          <LeftOutlined />
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button disabled={page >= pages} aria-label="Next page" onClick={() => change(page + 1)}>
          <RightOutlined />
        </button>
      </footer>
    </>
  );
}

export function useFilters(initial: Record<string, string> = {}) {
  const [filters, set] = useState(initial);
  const [page, change] = useState(1);
  function update(key: string, value: string) {
    change(1);
    set((prev) => {
      const next = { ...prev };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
  }
  function bind(key: string) {
    return {
      value: filters[key] ?? "",
      onChange: (e: { target: { value: string } }) => update(key, e.target.value),
    };
  }
  return {
    filters,
    page,
    change,
    update,
    bind,
    reset: () => {
      set({});
      change(1);
    },
  };
}
