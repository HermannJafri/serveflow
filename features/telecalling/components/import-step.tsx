"use client";

import { useState } from "react";
import { App, Button, Segmented, Table, Tag, Typography, Upload } from "antd";
import { DownloadOutlined, FileExcelOutlined, InboxOutlined } from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { previewSheet } from "../services/telecalling-service";
import type { SheetPreview } from "../types";

const { Text } = Typography;

/** A file with the three headings, so nobody has to guess the layout. */
function downloadTemplate() {
  const csv = "Name,Number,City\nDemo Customer,0000000001,Patna\n";
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "telecalling-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Upload, then see every row before anything is saved: how many are ready,
 * and which are skipped and why (no number, not a mobile number, the same
 * number twice). Only the good rows go on to the campaign.
 */
export function ImportStep({ preview, fileName, onPreview }: {
  preview: SheetPreview | null;
  fileName: string | null;
  onPreview: (preview: SheetPreview | null, fileName: string | null) => void;
}) {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState<"all" | "problems">("all");

  const read = async (file: File) => {
    setLoading(true);
    try {
      const result = await previewSheet(file);
      if (result.total === 0) {
        void message.warning("The file has no rows to import");
        onPreview(null, null);
      } else {
        onPreview(result, file.name);
      }
    } catch (err) {
      void message.error(getApiErrorMessage(err, "The file could not be read"));
    } finally {
      setLoading(false);
    }
    return false;
  };

  const problems = preview ? preview.total - preview.valid : 0;
  const rows = (preview?.rows ?? []).filter((r) => show === "all" || r.error);

  return (
    <div className="tc-import">
      {!preview ? (
        <>
          <Upload.Dragger
            accept=".xlsx,.csv"
            showUploadList={false}
            beforeUpload={(file) => { void read(file); return false; }}
            disabled={loading}
          >
            <p className="ant-upload-drag-icon"><InboxOutlined /></p>
            <p className="ant-upload-text">{loading ? "Reading the file…" : "Drop the Excel file here, or click to choose"}</p>
            <p className="ant-upload-hint">
              .xlsx or .csv with three columns — <b>Name</b>, <b>Number</b>, <b>City</b>. Headings can be in any order.
            </p>
          </Upload.Dragger>
          <Button type="link" icon={<DownloadOutlined />} onClick={downloadTemplate} style={{ paddingInline: 0, marginTop: 8 }}>
            Download a sample file
          </Button>
        </>
      ) : (
        <>
          <div className="tc-import-summary">
            <FileExcelOutlined style={{ fontSize: 22, color: "var(--jf-success)" }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis" }}>{fileName}</div>
              <div className="tc-import-pills">
                <Tag color="green" bordered={false}>{preview.valid} ready to call</Tag>
                {problems > 0 && <Tag color="red" bordered={false}>{problems} will be skipped</Tag>}
              </div>
            </div>
            <Button onClick={() => onPreview(null, null)}>Choose another file</Button>
          </div>
          {problems > 0 && (
            <Segmented
              size="small"
              value={show}
              onChange={(v) => setShow(v as "all" | "problems")}
              options={[{ value: "all", label: `All rows (${preview.total})` }, { value: "problems", label: `Skipped (${problems})` }]}
              style={{ marginBottom: 8 }}
            />
          )}
          <Table
            size="small"
            rowKey="row"
            dataSource={rows}
            pagination={{ pageSize: 8, size: "small", showSizeChanger: false }}
            rowClassName={(r) => (r.error ? "tc-row-error" : "")}
            columns={[
              { title: "Row", dataIndex: "row", width: 60 },
              { title: "Name", dataIndex: "name" },
              { title: "Number", dataIndex: "phone", width: 130 },
              { title: "City", dataIndex: "city", render: (v: string | null) => v ?? <Text type="secondary">—</Text> },
              {
                title: "",
                dataIndex: "error",
                width: 210,
                render: (v: string | null) => (v ? <Text type="danger" style={{ fontSize: 12 }}>{v}</Text> : <Tag color="green" bordered={false}>OK</Tag>),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
