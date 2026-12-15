"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, Empty, Modal, Space, Spin } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import { downloadPayslipPdf, getPayslip } from "../services/payroll-service";
import { PayslipDocument } from "./payslip-document";

export function PayslipViewModal({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { message } = App.useApp();
  const [downloading, setDownloading] = useState(false);
  const { data: slip, isLoading } = useQuery({
    queryKey: ["payslip", id],
    queryFn: () => getPayslip(id as number),
    enabled: id != null,
  });

  const download = async () => {
    if (id == null) return;
    setDownloading(true);
    try {
      await downloadPayslipPdf(id);
    } catch {
      void message.error("Could not download payslip");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Modal
      open={id != null}
      onCancel={onClose}
      width={720}
      destroyOnHidden
      title="Payslip"
      footer={
        <Space>
          <Button onClick={onClose}>Close</Button>
          <Button type="primary" icon={<DownloadOutlined />} loading={downloading} onClick={download}>
            Download PDF
          </Button>
        </Space>
      }
    >
      {isLoading || !slip ? (
        <div style={{ textAlign: "center", padding: 60 }}>
          {isLoading ? <Spin size="large" /> : <Empty />}
        </div>
      ) : (
        <PayslipDocument slip={slip} />
      )}
    </Modal>
  );
}
