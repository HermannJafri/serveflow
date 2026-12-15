"use client";

import { useRef, useState } from "react";
import { App, Button, Image, Space, Typography } from "antd";
import { UploadOutlined } from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";

const { Text } = Typography;

interface ImageUploadFieldProps {
  helperText?: string;
  onUpload: (file: File) => Promise<string>;
  value?: string | null;
  onChange?: (value: string | null) => void;
  compact?: boolean;
  recommendedRatio?: string;
  recommendedSize?: string;
  previewWidth?: number;
  previewHeight?: number;
  emptyLabel?: string;
  /**
   * Also take an MP4 or WebM, for a place that plays one (the website's home
   * header loops it muted). onUpload then has to send it somewhere that
   * accepts video — the image endpoint refuses anything but a picture.
   */
  allowVideo?: boolean;
  /** What the picker offers, when the default (every image, plus video if allowed) is too wide. */
  accept?: string;
  /** How the preview fits its box; "contain" shows the whole picture. */
  fit?: "cover" | "contain";
  /** Leave the preview out, for a screen that shows the picture its own way. */
  hidePreview?: boolean;
}

/** What the apps treat as a video: they decide by the file's extension too. */
export function isVideoUrl(url?: string | null): boolean {
  const path = (url ?? "").split(/[?#]/)[0]!.toLowerCase();
  return [".mp4", ".m4v", ".webm", ".mov"].some((ext) => path.endsWith(ext));
}

export function ImageUploadField({
  helperText,
  onUpload,
  value,
  onChange,
  compact = false,
  recommendedRatio,
  recommendedSize,
  previewWidth = 180,
  previewHeight = 108,
  emptyLabel = "Image preview",
  allowVideo = false,
  accept,
  fit = "cover",
  hidePreview = false,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);

  const pickFile = () => inputRef.current?.click();

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const imageUrl = await onUpload(file);
      onChange?.(imageUrl);
      void message.success(allowVideo ? "Uploaded" : "Image uploaded");
    } catch (error) {
      void message.error(getApiErrorMessage(error, allowVideo ? "Upload failed" : "Image upload failed"));
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  return (
    <Space direction="vertical" size={10} style={{ width: "100%" }}>
      {hidePreview ? null : value && isVideoUrl(value) ? (
        <video
          src={value}
          width={previewWidth}
          height={previewHeight}
          muted
          loop
          autoPlay
          playsInline
          style={{ objectFit: fit, borderRadius: 8, display: "block", background: "#000" }}
        />
      ) : value ? (
        <Image
          src={value}
          alt="Uploaded preview"
          width={previewWidth}
          height={previewHeight}
          style={{ objectFit: fit, borderRadius: 8 }}
        />
      ) : (
        <div
          style={{
            width: previewWidth,
            minHeight: previewHeight,
            borderRadius: 8,
            background: "var(--jf-surface-muted)",
            border: "1px dashed var(--jf-border)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            gap: 4,
            padding: 10,
            color: "var(--jf-text-secondary)",
            fontSize: 12,
            textAlign: "center",
          }}
        >
          <Text style={{ color: "var(--jf-text-secondary)", fontSize: 12 }}>{emptyLabel}</Text>
          {(recommendedRatio || recommendedSize) && (
            <Space direction="vertical" size={0}>
              {recommendedRatio && (
                <Text style={{ color: "var(--jf-text)", fontSize: 12, fontWeight: 600 }}>
                  Ratio {recommendedRatio}
                </Text>
              )}
              {recommendedSize && (
                <Text style={{ color: "var(--jf-text-secondary)", fontSize: 11 }}>{recommendedSize}</Text>
              )}
            </Space>
          )}
        </div>
      )}
      <Space wrap size={compact ? 6 : 8}>
        <Button
          icon={<UploadOutlined />}
          loading={uploading}
          onClick={pickFile}
          size={compact ? "small" : "middle"}
        >
          {value ? "Replace" : compact ? "Upload" : allowVideo ? "Upload image or video" : "Upload Image"}
        </Button>
        {value && (
          <Button size={compact ? "small" : "middle"} type={compact ? "text" : "default"} onClick={() => onChange?.(null)}>
            Remove
          </Button>
        )}
      </Space>
      {helperText && <Text type="secondary">{helperText}</Text>}
      <input
        ref={inputRef}
        type="file"
        accept={accept ?? (allowVideo ? "image/*,video/mp4,video/webm" : "image/*")}
        hidden
        onChange={handleFile}
      />
    </Space>
  );
}
