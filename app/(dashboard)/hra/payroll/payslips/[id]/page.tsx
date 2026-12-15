"use client";

import { Missing } from "@/components/demo/desk/admin";
import { use, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { App, Button, Empty, Space, Spin } from "antd";
import { DownloadOutlined, PrinterOutlined } from "@ant-design/icons";
import { downloadPayslipPdf, getPayslip } from "@/features/payroll/services/payroll-service";
import { PayslipDocument } from "@/features/payroll/components/payslip-document";

export default function PayslipPage(props: { params: Promise<{ id: string }> }) {
  return process.env.NEXT_PUBLIC_APP_MODE === "demo" ? <Missing payslip /> : <IssuedPayslip {...props} />;
}
function IssuedPayslip({ params }: { params: Promise<{ id: string }> }) {
  const { message } = App.useApp();
  const { id } = use(params);
  const slipId = Number(id);
  const [downloading, setDownloading] = useState(false);
  const { data: slip, isLoading } = useQuery({
    queryKey: ["payslip", slipId],
    queryFn: () => getPayslip(slipId),
  });

  const download = async () => {
    setDownloading(true);
    try {
      await downloadPayslipPdf(slipId);
    } catch {
      void message.error("Could not download payslip");
    } finally {
      setDownloading(false);
    }
  };

  if (isLoading)
    return (
      <div style={{ textAlign: "center", padding: 60 }}>
        <Spin size="large" />
      </div>
    );
  if (!slip) return <Empty />;

  return (
    <div style={{ maxWidth: 800, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }} className="print-hide">
        <Space>
          <Button icon={<PrinterOutlined />} onClick={() => window.print()}>
            Print
          </Button>
          <Button type="primary" icon={<DownloadOutlined />} loading={downloading} onClick={download}>
            Download PDF
          </Button>
        </Space>
      </div>

      <PayslipDocument slip={slip} />

      <style>{`@media print { .print-hide { display: none !important; } }`}</style>
    </div>
  );
}
