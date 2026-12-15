"use client";

import { Button } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import { downloadCsv, toCsv, type CsvColumn } from "@/lib/utils/csv";

interface Props<T> {
  filename: string;
  columns: CsvColumn<T>[];
  /** The rows the table is showing, in the order it shows them. */
  rows: T[];
  disabled?: boolean;
}

/** Exports exactly what the table beside it shows. */
export function ExportCsvButton<T>({ filename, columns, rows, disabled }: Props<T>) {
  return (
    <Button
      icon={<DownloadOutlined />}
      disabled={disabled || rows.length === 0}
      onClick={() => downloadCsv(filename, toCsv(columns, rows))}
    >
      Export CSV
    </Button>
  );
}
