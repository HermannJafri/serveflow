"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, Card, Empty, Form, Grid, Input, List, Modal, Popconfirm, Select, Skeleton, Tag, Typography, type TableProps, type UploadFile } from "antd";
import { DownloadOutlined, FileImageOutlined, FilePdfOutlined, PlusOutlined } from "@ant-design/icons";
import { listMyCertificates } from "@/features/employees/services/employee-certificates-service";
import { CertificateDates } from "@/features/employees/components/employee-certificates-modal";
import dayjs, { type Dayjs } from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { applyMyLeave, cancelMyLeave, downloadMyPayslip, getMyAttendance, getMyLeaveBalances, getMyTimeOff, listMyLeaves, listMyPayslips, type Leave, type MyPayslip } from "../services/hra-service";
import { TimeOffCard } from "./time-off-card";
import { MyLateInformsCard } from "./my-late-informs";
import { EmployeeHeader, MonthCalendar, MonthKpis, MonthSwitcher } from "./attendance-month";
import { useLeaveApplyGate } from "./use-leave-eligibility";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { LeaveDatesFields, leaveDatesPayload, leaveLengthLabel, type LeaveDatesValues } from "./leave-dates-fields";
import { LeaveProofField, LeaveProofLink, proofFile } from "./leave-proof";

const { Title, Text } = Typography;

export const LEAVE_TYPE_LABEL: Record<Leave["type"], string> = {
  CASUAL: "Casual",
  SICK: "Sick",
  PAID: "Paid",
  UNPAID: "Unpaid",
  COMP_OFF: "Comp off",
};

const LEAVE_STATUS_COLOR: Record<Leave["status"], string> = {
  PENDING: "gold",
  APPROVED: "green",
  REJECTED: "red",
  CANCELLED: "default",
};

type LeaveFormValues = LeaveDatesValues & { type: Leave["type"]; reason: string; proof?: UploadFile[] };

/**
 * Overview → My Attendance: the signed-in employee's own month, balances and
 * leave requests. Open to everyone; the API answers for the caller only, so
 * nobody sees anybody else's record here. Everyone's records stay behind the
 * Staff Attendance tab in access control.
 */
export function MyAttendanceView() {
  const { message } = App.useApp();
  const screens = Grid.useBreakpoint();
  const queryClient = useQueryClient();
  const [month, setMonth] = useState<Dayjs>(() => dayjs().startOf("month"));
  const [applyOpen, setApplyOpen] = useState(false);
  const [form] = Form.useForm<LeaveFormValues>();

  const attendance = useQuery({
    queryKey: ["my-attendance", month.format("YYYY-MM")],
    queryFn: () => getMyAttendance(month.format("YYYY-MM")),
  });
  const leaves = useQuery({ queryKey: ["my-leaves"], queryFn: listMyLeaves });
  // This financial year's, which is the server's default.
  const balances = useQuery({ queryKey: ["my-leave-balances"], queryFn: () => getMyLeaveBalances() });
  const timeOff = useQuery({ queryKey: ["my-time-off"], queryFn: getMyTimeOff });
  const payslips = useQuery({ queryKey: ["my-payslips"], queryFn: listMyPayslips });
  const certificates = useQuery({ queryKey: ["my-certificates"], queryFn: listMyCertificates });
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["my-leaves"] });
    void queryClient.invalidateQueries({ queryKey: ["my-leave-balances"] });
    void queryClient.invalidateQueries({ queryKey: ["my-time-off"] });
    void queryClient.invalidateQueries({ queryKey: ["my-attendance"] });
  };

  const apply = useMutation({
    mutationFn: applyMyLeave,
    onSuccess: () => {
      void message.success("Leave request sent for approval");
      setApplyOpen(false);
      form.resetFields();
      refresh();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not submit the leave request")),
  });
  const leaveGate = useLeaveApplyGate();

  const cancel = useMutation({
    mutationFn: cancelMyLeave,
    onSuccess: () => {
      void message.success("Leave cancelled");
      refresh();
    },
    onError: () => void message.error("This leave can no longer be cancelled"),
  });

  const submit = (values: LeaveFormValues) =>
    apply.mutate({
      type: values.type,
      ...leaveDatesPayload(values),
      reason: values.reason.trim(),
      proof: proofFile(values.proof),
    });

  const leaveColumns: TableProps<Leave>["columns"] = [
    {
      title: "Type",
      dataIndex: "type",
      render: (t: Leave["type"]) => <Tag color="blue">{LEAVE_TYPE_LABEL[t] ?? t}</Tag>,
      width: 110,
    },
    {
      title: "Dates",
      render: (_, l) => (
        <div>
          <Text strong>
            {dayjs(l.fromDate).format("DD MMM")}
            {l.toDate !== l.fromDate ? ` – ${dayjs(l.toDate).format("DD MMM YYYY")}` : ` ${dayjs(l.fromDate).format("YYYY")}`}
          </Text>
          <div>
            {l.isHalfDay ? <Tag color="purple" style={{ marginRight: 6 }}>Half day</Tag> : null}
            <Text type="secondary" style={{ fontSize: 12 }}>{leaveLengthLabel(l)}</Text>
          </div>
        </div>
      ),
    },
    {
      title: "Reason",
      responsive: ["md" as const],
      ellipsis: true,
      render: (_, l) => (
        <div>
          <div style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{l.reason}</div>
          <LeaveProofLink url={l.proofUrl} />
        </div>
      ),
    },
    {
      title: "Status",
      render: (_, l) => (
        <div>
          <Tag color={LEAVE_STATUS_COLOR[l.status]}>{l.status.charAt(0) + l.status.slice(1).toLowerCase()}</Tag>
          {l.reviewedBy ? <div><Text type="secondary" style={{ fontSize: 11 }}>by {l.reviewedBy.name}</Text></div> : null}
          {l.reviewNote ? <div><Text type="secondary" style={{ fontSize: 11 }}>“{l.reviewNote}”</Text></div> : null}
        </div>
      ),
      width: 150,
    },
    {
      title: "",
      width: 90,
      render: (_, l) => {
        // Pending, or approved and not yet started: the same rule the API keeps.
        const cancellable = l.status === "PENDING" || (l.status === "APPROVED" && dayjs(l.fromDate).isAfter(dayjs(), "day"));
        return cancellable ? (
          <Popconfirm title="Cancel this leave?" okText="Cancel leave" cancelText="Keep" onConfirm={() => cancel.mutate(l.id)}>
            <Button size="small" danger type="link" loading={cancel.isPending && cancel.variables === l.id}>Cancel</Button>
          </Popconfirm>
        ) : null;
      },
    },
  ];

  const pending = (leaves.data ?? []).filter((l) => l.status === "PENDING").length;

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div>
          <Title level={3} style={{ margin: 0 }}>My Attendance</Title>
          <Text type="secondary">Your check-ins, leave, certificates and salary slips</Text>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <MonthSwitcher value={month} onChange={setMonth} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => leaveGate.guard(() => setApplyOpen(true))}>Apply leave</Button>
        </div>
      </div>

      {attendance.isError ? (
        <Alert type="error" showIcon message="Could not load your attendance" style={{ marginBottom: 16 }} />
      ) : attendance.isLoading || !attendance.data ? (
        <Card style={{ marginBottom: 16 }}><Skeleton active avatar paragraph={{ rows: 6 }} /></Card>
      ) : (
        <>
          <EmployeeHeader data={attendance.data} />
          <MonthKpis data={attendance.data} />
          <MonthCalendar key={attendance.data.month} data={attendance.data} />
        </>
      )}

      <MyLateInformsCard month={attendance.data} />

      <div style={{ display: "grid", gridTemplateColumns: screens.lg ? "minmax(280px, 1fr) minmax(0, 2fr)" : "minmax(0, 1fr)", gap: 16, marginTop: 16 }}>
        <TimeOffCard loading={timeOff.isLoading} error={timeOff.isError} data={timeOff.data} />

        <Card
          size="small"
          title={<span>My leave requests {pending > 0 ? <Tag color="gold" style={{ marginLeft: 6 }}>{pending} pending</Tag> : null}</span>}
          style={{ minWidth: 0 }}
        >
          <DataTable<Leave>
            rowKey="id"
            loading={leaves.isLoading}
            dataSource={leaves.data ?? []}
            columns={leaveColumns}
            size="small"
            pagination={{ pageSize: 8, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: "max-content" }}
            locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No leave requests yet" /> }}
          />
        </Card>
      </div>

      <Card size="small" title="My certificates" style={{ marginTop: 16 }}>
        <List
          loading={certificates.isLoading}
          dataSource={certificates.data ?? []}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No certificates given to you yet" /> }}
          renderItem={(certificate) => (
            <List.Item
              actions={[
                <a key="open" href={certificate.fileUrl} target="_blank" rel="noreferrer">
                  <DownloadOutlined /> View / download
                </a>,
              ]}
            >
              <List.Item.Meta
                avatar={certificate.fileType === "PDF" ? <FilePdfOutlined style={{ fontSize: 22 }} /> : <FileImageOutlined style={{ fontSize: 22 }} />}
                title={certificate.title}
                description={<CertificateDates certificate={certificate} />}
              />
            </List.Item>
          )}
        />
      </Card>

      <Card size="small" title="My salary slips" style={{ marginTop: 16 }}>
        <DataTable<MyPayslip>
          rowKey="id"
          loading={payslips.isLoading}
          dataSource={payslips.data ?? []}
          size="small"
          pagination={{ pageSize: 6, showSizeChanger: false, hideOnSinglePage: true }}
          scroll={{ x: "max-content" }}
          locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No salary slip has been made for you yet" /> }}
          columns={[
            {
              title: "Month",
              key: "month",
              render: (_, slip) => <Text strong>{dayjs(new Date(slip.year, slip.month - 1, 1)).format("MMMM YYYY")}</Text>,
            },
            { title: "Days present", key: "days", render: (_, slip) => `${slip.presentDays} of ${slip.workingDays}` },
            { title: "Basic", key: "basic", align: "right", render: (_, slip) => rupees(slip.basicSalary) },
            { title: "Allowances", key: "allow", align: "right", render: (_, slip) => rupees(slip.allowancesTotal) },
            { title: "Deductions", key: "deduct", align: "right", render: (_, slip) => rupees(slip.deductionsTotal) },
            { title: "Net pay", key: "net", align: "right", render: (_, slip) => <Text strong>{rupees(slip.netSalary)}</Text> },
            {
              title: "",
              key: "download",
              align: "right",
              render: (_, slip) => (
                <Button
                  size="small"
                  icon={<DownloadOutlined />}
                  loading={downloadingId === slip.id}
                  onClick={async () => {
                    setDownloadingId(slip.id);
                    try {
                      await downloadMyPayslip(slip);
                    } catch (error) {
                      void message.error(getApiErrorMessage(error, "Could not download the salary slip"));
                    } finally {
                      setDownloadingId(null);
                    }
                  }}
                >
                  Download
                </Button>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title="Apply for leave"
        open={applyOpen}
        onCancel={() => setApplyOpen(false)}
        onOk={() => form.submit()}
        okText="Submit request"
        confirmLoading={apply.isPending}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" onFinish={submit} initialValues={{ type: leaveGate.unpaidOnly ? "UNPAID" : "CASUAL", duration: "FULL" }}>
          {leaveGate.unpaidOnly && (
            <Alert type="info" showIcon style={{ marginBottom: 16 }} message={leaveGate.eligibility?.message ?? "Until six months with the company, only unpaid leave can be applied for."} />
          )}
          <Form.Item name="type" label="Leave type" rules={[{ required: true }]}>
            <Select
              options={(Object.keys(LEAVE_TYPE_LABEL) as Leave["type"][]).filter((t) => !leaveGate.unpaidOnly || t === "UNPAID").map((t) => {
                const b = balances.data?.find((x) => x.type === t);
                const left = b ? Math.max(0, b.allotted - b.used) : null;
                return { value: t, label: left != null && b && b.allotted > 0 ? `${LEAVE_TYPE_LABEL[t]} · ${left} left` : LEAVE_TYPE_LABEL[t] };
              })}
            />
          </Form.Item>
          <LeaveDatesFields />
          <Form.Item name="reason" label="Reason" rules={[{ required: true, whitespace: true, min: 5, message: "Write a short reason (5+ characters)" }]}>
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="e.g. Family function, doctor appointment…" />
          </Form.Item>
          <LeaveProofField />
        </Form>
      </Modal>
    </div>
  );
}

function rupees(value: string | number): string {
  return `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}
