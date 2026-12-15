"use client";

import { useRef, useState } from "react";
import { App, Button, Image, Space, Typography } from "antd";
import { FilePdfOutlined, UploadOutlined } from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { formatFileSize, shrinkImage } from "@/lib/utils/shrink-image";

const { Text, Link } = Typography;

function isImageUrl(url: string) {
  return /\.(png|jpe?g|gif|webp|bmp)(\?|$)/i.test(url);
}

const TYPE_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

/**
 * Some phone file pickers hand over a PDF or photo with no type at all, and the
 * server goes by the type; fill it in from the name. Null if it is neither.
 */
function withKnownType(file: File): File | null {
  if (file.type.startsWith("image/") || file.type === "application/pdf") return file;
  if (file.type && file.type !== "application/octet-stream") return null;
  const type = TYPE_BY_EXTENSION[file.name.split(".").pop()?.toLowerCase() ?? ""];
  return type ? new File([file], file.name, { type, lastModified: file.lastModified }) : null;
}

interface DocumentUploadFieldProps {
  helperText?: string;
  onUpload: (file: File) => Promise<string>;
  value?: string | null;
  onChange?: (value: string | null) => void;
  previewWidth?: number;
  previewHeight?: number;
  emptyLabel?: string;
}

export function DocumentUploadField({
  helperText,
  onUpload,
  value,
  onChange,
  previewWidth = 160,
  previewHeight = 100,
  emptyLabel = "No file uploaded",
}: DocumentUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);
  const [sizeNote, setSizeNote] = useState<string | null>(null);

  const pickFile = () => inputRef.current?.click();

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const typed = withKnownType(file);
    if (!typed) {
      void message.error("Only a photo (JPG, PNG) or a PDF can be uploaded");
      event.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const prepared = await shrinkImage(typed);
      const fileUrl = await onUpload(prepared);
      onChange?.(fileUrl);
      setSizeNote(
        prepared === typed
          ? formatFileSize(file.size)
          : `${formatFileSize(file.size)} → ${formatFileSize(prepared.size)}`,
      );
      void message.success("File uploaded");
    } catch (error) {
      void message.error(getApiErrorMessage(error, "Upload failed"), 8);
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  return (
    <Space direction="vertical" size={10} style={{ width: "100%" }}>
      {value ? (
        isImageUrl(value) ? (
          <Image
            src={value}
            alt="Uploaded document"
            width={previewWidth}
            height={previewHeight}
            style={{ objectFit: "cover", borderRadius: 8 }}
          />
        ) : (
          <div
            style={{
              width: previewWidth,
              minHeight: previewHeight,
              borderRadius: 8,
              background: "var(--jf-surface-muted)",
              border: "1px solid var(--jf-border)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              gap: 6,
            }}
          >
            <FilePdfOutlined style={{ fontSize: 28, color: "var(--jf-danger)" }} />
            <Link href={value} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
              View PDF
            </Link>
          </div>
        )
      ) : (
        <div
          style={{
            width: previewWidth,
            minHeight: previewHeight,
            borderRadius: 8,
            background: "var(--jf-surface-muted)",
            border: "1px dashed var(--jf-border)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: 10,
            color: "var(--jf-text-secondary)",
            fontSize: 12,
            textAlign: "center",
          }}
        >
          <Text style={{ color: "var(--jf-text-secondary)", fontSize: 12 }}>{emptyLabel}</Text>
        </div>
      )}
      <Space wrap size={8}>
        <Button icon={<UploadOutlined />} loading={uploading} onClick={pickFile} size="small">
          {value ? "Replace" : "Upload"}
        </Button>
        {value && (
          <Button
            size="small"
            type="text"
            onClick={() => {
              setSizeNote(null);
              onChange?.(null);
            }}
          >
            Remove
          </Button>
        )}
        <Text type="secondary" style={{ fontSize: 12 }}>{sizeNote ?? "Photo or PDF"}</Text>
      </Space>
      {helperText && <Text type="secondary" style={{ fontSize: 12 }}>{helperText}</Text>}
      {/* ".pdf" as well as the type: some phone pickers only offer files that match an extension. */}
      <input ref={inputRef} type="file" accept="image/*,.pdf,application/pdf" hidden onChange={handleFile} />
    </Space>
  );
}
