"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Drawer,
  Empty,
  Image,
  Popconfirm,
  Space,
  Tag,
  Typography,
  type TableProps,
} from "antd";
import { CheckCircleOutlined, CloseCircleOutlined, EyeOutlined, FilePdfOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { ReasonModal } from "@/features/heroes/components/reason-modal";
import { DISCOVERY_SOURCE_LABELS, EARNINGS_LABELS, LANGUAGE_LABELS } from "@/features/heroes/constants";
import {
  getEmployeeVerification,
  listVerificationQueue,
  rejectEmployee,
  verifyEmployee,
} from "../services/verification-service";
import type {
  EmployeeVerificationDocument,
  EmployeeVerificationQueueRow,
  EmployeeVerificationStatus,
} from "../verification-types";
import { VerificationSteps } from "./verification-steps";

const { Text, Paragraph } = Typography;

/**
 * The reviewer's side of employee verification.
 *
 * It shows the same missing list the employee is shown, so what an admin tells
 * someone to fix is exactly what that person is being asked for. Verify is
 * refused server-side while anything is outstanding; the button is disabled
 * here for the same reason, with the list in plain sight.
 */

const STATUS_TAG: Record<EmployeeVerificationStatus, { color: string; label: string }> = {
  INCOMPLETE: { color: "default", label: "Not sent" },
  PENDING_APPROVAL: { color: "processing", label: "Waiting for review" },
  VERIFIED: { color: "success", label: "Verified" },
  REJECTED: { color: "error", label: "Sent back" },
};

const DOC_LABEL: Record<string, string> = {
  AADHAR: "Aadhaar card",
  PAN: "PAN card",
  BANK_PASSBOOK: "Bank passbook",
  SELFIE: "Best photo",
  OTHER: "Other",
  EXPERIENCE_LETTER: "Experience letter (optional)",
  OFFER_LETTER: "Offer letter (optional)",
  APPOINTMENT_LETTER: "Appointment letter (optional)",
};

export function DocumentPreview({ document }: { document: EmployeeVerificationDocument }) {
  const sides = [
    { label: "Front", url: document.frontUrl },
    { label: "Back", url: document.backUrl },
  ].filter((side) => side.url);

  return (
    <Card size="small" title={DOC_LABEL[document.type] ?? document.type} style={{ height: "100%" }}>
      {document.number && (
        <Paragraph style={{ marginBottom: 8 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>Number: </Text>
          <Text copyable>{document.number}</Text>
        </Paragraph>
      )}
      {sides.length === 0 ? (
        <Text type="secondary" style={{ fontSize: 12 }}>Nothing uploaded</Text>
      ) : (
        <Space wrap>
          {sides.map((side) => (
            <div key={side.label}>
              <Text type="secondary" style={{ fontSize: 11 }}>{side.label}</Text>
              <div>
                {/\.pdf(\?|$)/i.test(side.url!) ? (
                  <a href={side.url!} target="_blank" rel="noreferrer">
                    <FilePdfOutlined /> View PDF
                  </a>
                ) : (
                  <Image src={side.url!} alt={`${document.type} ${side.label}`} width={140} height={92} style={{ objectFit: "cover", borderRadius: 6 }} />
                )}
              </div>
            </div>
          ))}
        </Space>
      )}
    </Card>
  );
}

export function EmployeeVerificationTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [openId, setOpenId] = useState<number | null>(null);
  const [rejectTarget, setRejectTarget] = useState<number | null>(null);

  const { data: queue, isLoading } = useQuery({
    queryKey: ["employees", "verification", "queue"],
    queryFn: listVerificationQueue,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["employees", "verification", openId],
    queryFn: () => getEmployeeVerification(openId!),
    enabled: openId !== null,
  });

  // The prefix covers both this queue and the Employees list, whose key is
  // ["employees", page, ...filters].
  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["employees"] });

  const verifyMutation = useMutation({
    mutationFn: verifyEmployee,
    onSuccess: () => {
      void message.success("Employee verified — the dashboard is now open for them");
      setOpenId(null);
      invalidate();
    },
    // Refused while the profile misses something; the server lists it.
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not verify this employee"), 8),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => rejectEmployee(id, reason),
    onSuccess: () => {
      void message.success("Sent back to the employee");
      setRejectTarget(null);
      setOpenId(null);
      invalidate();
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not send this back"), 8),
  });

  const rows = queue ?? [];

  const columns: TableProps<EmployeeVerificationQueueRow>["columns"] = [
    {
      title: "Employee",
      render: (_, row) => (
        <div>
          <Text strong>{row.name}</Text>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>{row.phone ?? row.email ?? "-"}</Text>
          </div>
        </div>
      ),
    },
    { title: "Role", dataIndex: "role", render: (role: string) => <Tag>{role}</Tag> },
    { title: "City", render: (_, row) => row.city?.name ?? "-" },
    {
      title: "Hubs",
      render: (_, row) =>
        row.hubScopes?.length ? row.hubScopes.map((scope) => scope.hub.name).join(", ") : row.hub?.name ?? "-",
    },
    {
      title: "Status",
      dataIndex: "verificationStatus",
      render: (status: EmployeeVerificationStatus) => {
        const tag = STATUS_TAG[status];
        return <Tag color={tag.color}>{tag.label}</Tag>;
      },
    },
    {
      title: "Sent",
      dataIndex: "submittedForVerificationAt",
      render: (at: string | null) =>
        at ? dayjs(at).format("DD MMM YYYY, h:mm A") : <Text type="secondary">Not sent yet</Text>,
    },
    {
      title: "Actions",
      render: (_, row) => (
        <Button size="small" icon={<EyeOutlined />} onClick={() => setOpenId(row.id)}>
          Review
        </Button>
      ),
    },
  ];

  return (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="Nobody can use the dashboard until you verify them"
        description="An employee can sign in and fill in their details, and nothing else. Check that the documents match the numbers before verifying."
      />

      {rows.length === 0 && !isLoading ? (
        <Empty description="Nobody is waiting to be verified" style={{ marginTop: 60 }} />
      ) : (
        <DataTable rowKey="id" dataSource={rows} columns={columns} loading={isLoading} pagination={false} />
      )}

      <Drawer
        open={openId !== null}
        onClose={() => setOpenId(null)}
        width={760}
        title={detail ? `Verify ${detail.employee.name}` : "Verification"}
        loading={detailLoading}
        extra={
          detail && (
            <Space>
              <Button
                danger
                icon={<CloseCircleOutlined />}
                onClick={() => setRejectTarget(detail.employee.id)}
              >
                Send back
              </Button>
              <Popconfirm
                title="Verify this employee?"
                description="They will be able to use the dashboard straight away."
                okText="Verify"
                okButtonProps={{ type: "primary" }}
                onConfirm={() => verifyMutation.mutate(detail.employee.id)}
                disabled={!detail.complete}
              >
                <Button
                  type="primary"
                  icon={<CheckCircleOutlined />}
                  loading={verifyMutation.isPending}
                  disabled={!detail.complete}
                >
                  Verify
                </Button>
              </Popconfirm>
            </Space>
          )
        }
      >
        {detail && (
          <Space direction="vertical" size={16} style={{ width: "100%" }}>
            <Card size="small">
              <VerificationSteps status={detail.employee.verificationStatus} missing={detail.missing} />
            </Card>

            {detail.missing.length > 0 ? (
              <Alert
                type="warning"
                showIcon
                message={`Cannot verify yet — ${detail.missing.length} thing(s) missing`}
                description={
                  <Space direction="vertical" size={2}>
                    {detail.missing.map((item) => (
                      <Text key={item.key}>• {item.label}</Text>
                    ))}
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      This is the same list the employee sees on their own screen.
                    </Text>
                  </Space>
                }
              />
            ) : (
              <Alert type="success" showIcon message="Everything has been filled in" />
            )}

            {detail.employee.verificationRejectionReason && (
              <Alert
                type="error"
                showIcon
                message="Last sent back for"
                description={detail.employee.verificationRejectionReason}
              />
            )}

            <Descriptions bordered size="small" column={2} title="Details">
              <Descriptions.Item label="Full name">{detail.employee.name || "-"}</Descriptions.Item>
              <Descriptions.Item label="Role">{detail.employee.role}</Descriptions.Item>
              <Descriptions.Item label="Mobile">{detail.employee.phone ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Email">{detail.employee.email ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Date of birth">
                {detail.employee.dateOfBirth ? dayjs(detail.employee.dateOfBirth).format("DD MMM YYYY") : "-"}
              </Descriptions.Item>
              <Descriptions.Item label="Gender">{detail.employee.gender ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Father's name">{detail.employee.fatherName ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Pincode">{detail.employee.pincode ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Address" span={2}>{detail.employee.address ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Emergency contact">
                {detail.employee.emergencyContactName ?? "-"}
              </Descriptions.Item>
              <Descriptions.Item label="Emergency number">
                {detail.employee.emergencyContactPhone ?? "-"}
              </Descriptions.Item>
              <Descriptions.Item label="Designation">{detail.employee.designation ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Joining date">
                {detail.employee.joiningDate ? dayjs(detail.employee.joiningDate).format("DD MMM YYYY") : "-"}
              </Descriptions.Item>
              <Descriptions.Item label="City">{detail.employee.city?.name ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Hubs">
                {detail.employee.hubScopes?.length
                  ? detail.employee.hubScopes.map((scope) => scope.hub.name).join(", ")
                  : detail.employee.hub?.name ?? "-"}
              </Descriptions.Item>
              <Descriptions.Item label="Language">
                {detail.employee.language ? LANGUAGE_LABELS[detail.employee.language] : "-"}
              </Descriptions.Item>
              <Descriptions.Item label="Earnings type">
                {detail.employee.earningsType ? EARNINGS_LABELS[detail.employee.earningsType] : "-"}
              </Descriptions.Item>
              <Descriptions.Item label="Heard about us from">
                {detail.employee.discoverySource === "OTHER"
                  ? `Other — ${detail.employee.discoverySourceOther ?? "not said"}`
                  : detail.employee.discoverySource
                    ? DISCOVERY_SOURCE_LABELS[detail.employee.discoverySource] ?? detail.employee.discoverySource
                    : "-"}
              </Descriptions.Item>
              <Descriptions.Item label="Experienced">
                {detail.employee.isExperienced === null ? "-" : detail.employee.isExperienced ? "Yes" : "No, first job"}
              </Descriptions.Item>
              <Descriptions.Item label="Applied on" span={2}>
                {dayjs(detail.employee.submittedForVerificationAt ?? detail.employee.createdAt).format("DD MMM YYYY, h:mm A")}
                {!detail.employee.submittedForVerificationAt && (
                  <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>(account created; not sent yet)</Text>
                )}
              </Descriptions.Item>
            </Descriptions>

            <Descriptions bordered size="small" column={2} title="Numbers and bank">
              <Descriptions.Item label="Aadhaar number">{detail.employee.aadhaarNumber ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="PAN number">{detail.employee.panNumber ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Account holder">{detail.employee.bankAccountName ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="Account number">{detail.employee.bankAccountNumber ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="IFSC">{detail.employee.bankIfsc ?? "-"}</Descriptions.Item>
              <Descriptions.Item label="UPI ID">{detail.employee.upiId ?? "-"}</Descriptions.Item>
            </Descriptions>

            <div>
              <Text strong>Documents</Text>
              <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
                Check each one against the number above.
              </Text>
              <Space wrap align="start" style={{ marginTop: 10 }}>
                {detail.documents.length === 0 ? (
                  <Text type="secondary">Nothing uploaded yet.</Text>
                ) : (
                  detail.documents.map((document) => (
                    <DocumentPreview key={document.type} document={document} />
                  ))
                )}
              </Space>
            </div>
          </Space>
        )}
      </Drawer>

      <ReasonModal
        open={rejectTarget !== null}
        title="Send back to the employee"
        actionLabel="Send back"
        loading={rejectMutation.isPending}
        onCancel={() => setRejectTarget(null)}
        onConfirm={(reason) => {
          if (rejectTarget !== null) rejectMutation.mutate({ id: rejectTarget, reason });
        }}
      />
    </>
  );
}
