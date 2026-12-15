/**
 * CSV for a table, exactly as the table shows it.
 *
 * Written for Excel: a byte-order mark first (without it Excel reads UTF-8 as
 * the local code page and Hindi text turns to noise), CRLF between rows, and a
 * cell that starts like a formula (`=`, `+`, `-`, `@`) is prefixed with an
 * apostrophe so a customer's name cannot run as one when the file is opened.
 *
 * Self-contained on purpose (no imports) so it is tested with `node --test`.
 */

export const CSV_BOM = "﻿";

export type CsvValue = string | number | boolean | null | undefined;

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => CsvValue;
}

const FORMULA_START = /^(?:[\t\r\n]|\s*[=+\-@])/;

/** One cell, quoted when it has to be. */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "string" ? value : String(value);
  // A negative number is a number, not a formula; only text is defended.
  if (typeof value === "string" && FORMULA_START.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv<T>(columns: CsvColumn<T>[], rows: T[], options: { bom?: boolean } = {}): string {
  const header = columns.map((column) => csvCell(column.header)).join(",");
  const lines = rows.map((row) => columns.map((column) => csvCell(column.value(row))).join(","));
  const body = [header, ...lines].join("\r\n") + "\r\n";
  return (options.bom === false ? "" : CSV_BOM) + body;
}

/** Hands the file to the browser. Does nothing outside one. */
export function downloadCsv(filename: string, csv: string): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoked later: some browsers cancel a download whose URL goes at once.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
