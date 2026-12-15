"use client";

import { App, Button, Form, Upload, type UploadFile } from "antd";
import { FileImageOutlined, FilePdfOutlined, PaperClipOutlined } from "@ant-design/icons";

const MAX_BYTES = 10 * 1024 * 1024;

/** Form field `proof`: one optional photo or PDF sent with a leave request. */
export function LeaveProofField() {
  const { message } = App.useApp();
  return (
    <Form.Item
      name="proof"
      label="Attachment"
      extra="Optional: a doctor's note, ticket or invite. Photo or PDF, up to 10 MB."
      valuePropName="fileList"
      getValueFromEvent={(e: { fileList: UploadFile[] }) => e.fileList.slice(-1)}
    >
      <Upload
        accept="image/*,.pdf"
        listType="picture"
        maxCount={1}
        beforeUpload={(file) => {
          if (file.size > MAX_BYTES) {
            void message.error("That file is over 10 MB.");
            return Upload.LIST_IGNORE;
          }
          return false; // kept in the form, sent with the request
        }}
      >
        <Button icon={<PaperClipOutlined />}>Attach file</Button>
      </Upload>
    </Form.Item>
  );
}

/** The file picked in a LeaveProofField, ready to send. */
export function proofFile(list: UploadFile[] | undefined): File | null {
  return (list?.[0]?.originFileObj as File | undefined) ?? null;
}

/** Link to a leave's attachment, or nothing when there is none. */
export function LeaveProofLink({ url }: { url?: string | null }) {
  if (!url) return null;
  const isPdf = url.toLowerCase().endsWith(".pdf");
  return (
    <a href={url} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
      {isPdf ? <FilePdfOutlined /> : <FileImageOutlined />} Attachment
    </a>
  );
}
