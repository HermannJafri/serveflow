"use client";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { read } from "./api";
import { css, ErrorText, Grid, Search, size } from "../operations/common";
export function useDesk<T>(url: string, params?: object, enabled = true) {
  return useQuery({ queryKey: ["desk", url, params], queryFn: () => read<T>(url, params), enabled });
}
export function Records<T extends { id: number }>({
  rows,
  cols,
  tools,
  hint,
  match,
  children,
}: {
  rows: T[];
  cols: [string, (v: T) => ReactNode][];
  tools?: ReactNode;
  hint: string;
  match: (r: T) => string;
  children?: ReactNode;
}) {
  const [query, set] = useState(""),
    [page, move] = useState(1);
  const list = rows.filter((v) => match(v).toLowerCase().includes(query.trim().toLowerCase()));
  const n = Math.max(1, Math.min(page, Math.ceil(list.length / size)));
  return (
    <div className={css.box}>
      <div className={css.tools}>
        <Search
          value={query}
          placeholder={hint}
          onChange={(v) => {
            move(1);
            set(v);
          }}
        />
        {tools}
      </div>
      {children}
      <Grid
        rows={list.slice((n - 1) * size, n * size)}
        cols={cols}
        loading={false}
        error={null}
        retry={() => {}}
        page={n}
        change={move}
        total={list.length}
      />
    </div>
  );
}
export function Pending({ query }: { query: { error: unknown; refetch: () => unknown } }) {
  return query.error ? (
    <ErrorText error={query.error} retry={() => query.refetch()} />
  ) : (
    <p className={css.muted}>Loading records…</p>
  );
}
export function Field({
  label,
  name,
  value,
  type = "text",
  optional = false,
}: {
  label: string;
  name: string;
  value?: number | string;
  type?: string;
  optional?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        type={type}
        defaultValue={value}
        name={name}
        required={!optional}
        min={type === "number" ? "0" : undefined}
        step={type === "number" ? "0.01" : undefined}
      />
    </label>
  );
}
