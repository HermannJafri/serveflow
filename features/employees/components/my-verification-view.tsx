"use client";

import { PRODUCT_NAME } from "@/constants/product";
import { ProductWordmark } from "@/components/layout/product-wordmark";
import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  Radio,
  Row,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { CheckCircleOutlined, SendOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DocumentUploadField } from "@/components/media/document-upload-field";
// The hero form's own labels, so a person reads the same words either way.
import { DISCOVERY_SOURCE_LABELS, EARNINGS_LABELS, LANGUAGE_LABELS } from "@/features/heroes/constants";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { useAuthStore } from "@/stores/auth-store";
import {
  getMyVerification,
  getMyVerificationOptions,
  removeMyDocument,
  saveMyVerification,
  submitMyVerification,
  uploadMyDocument,
} from "../services/verification-service";
import type {
  EmployeeDocumentType,
  EmployeeVerification,
  EmployeeVerificationDocument,
} from "../verification-types";
import { VerificationSteps } from "./verification-steps";

const { Title, Text, Paragraph } = Typography;

/**
 * The one screen an employee can reach before an admin has checked them.
 *
 * It has to carry the whole job on its own: say where they are, say exactly
 * what is still needed in the words the reviewer will see, take the details and
 * the documents, and send it in. Anything vaguer leaves someone locked out of
 * the dashboard with no idea what to do about it.
 */

/** Each document, what it is called, and whether the back matters. */
export const DOCUMENTS: {
  type: EmployeeDocumentType;
  label: string;
  hint: string;
  needsBack?: boolean;
  numberField?: "aadhaarNumber" | "panNumber";
}[] = [
  {
    type: "AADHAR",
    label: "Aadhaar card",
    hint: "Both sides. The number must match the card.",
    needsBack: true,
    numberField: "aadhaarNumber",
  },
  { type: "PAN", label: "PAN card", hint: "The side with your photo and number.", numberField: "panNumber" },
  { type: "BANK_PASSBOOK", label: "Bank passbook", hint: "The page showing your account number and IFSC." },
  {
    type: "SELFIE",
    label: "Upload your best photo",
    hint: "Upload best photo — a clear, recent photo of your face, as on the Aadhaar.",
  },
];

/** Offered only to someone who says they are experienced, and never required. */
export const EXPERIENCE_DOCUMENTS: { type: EmployeeDocumentType; label: string; hint: string }[] = [
  { type: "EXPERIENCE_LETTER", label: "Past company experience letter", hint: "Optional." },
  { type: "OFFER_LETTER", label: "Past company offer letter", hint: "Optional." },
  { type: "APPOINTMENT_LETTER", label: "Past appointment letter", hint: "Optional." },
];

const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const STATUS_TAG: Record<string, { color: string; label: string }> = {
  INCOMPLETE: { color: "default", label: "Not sent yet" },
  PENDING_APPROVAL: { color: "processing", label: "Waiting for an admin" },
  VERIFIED: { color: "success", label: "Verified" },
  REJECTED: { color: "error", label: "Sent back" },
};

function docOf(documents: EmployeeVerificationDocument[], type: EmployeeDocumentType) {
  return documents.find((doc) => doc.type === type);
}

export function MyVerificationView() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [form] = Form.useForm();
  const setAuth = useAuthStore((state) => state.setAuth);
  const user = useAuthStore((state) => state.user);
  const accessToken = useAuthStore((state) => state.accessToken);
  const refreshToken = useAuthStore((state) => state.refreshToken);

  const { data, isLoading } = useQuery({
    queryKey: ["employees", "me", "verification"],
    queryFn: getMyVerification,
    // While an admin has it, keep asking: otherwise someone verified a minute
    // ago sits on "waiting" until they think to reload the page.
    refetchInterval: (query) =>
      query.state.data?.employee.verificationStatus === "PENDING_APPROVAL" ? 30_000 : false,
    refetchIntervalInBackground: false,
  });

  const { data: options } = useQuery({
    queryKey: ["employees", "me", "verification", "options"],
    queryFn: getMyVerificationOptions,
    staleTime: 5 * 60_000,
  });

  // What the form says right now, before saving: the hub list follows the city
  // being picked, and the letters appear the moment someone answers "yes".
  const watchedStateIds = (Form.useWatch("stateIds", form) as number[] | undefined) ?? [];
  const watchedHubIds = (Form.useWatch("hubIds", form) as number[] | undefined) ?? [];
  const watchedExperienced = Form.useWatch("isExperienced", form) as boolean | null | undefined;
  const watchedSource = Form.useWatch("discoverySource", form) as string | null | undefined;
  const cityById = new Map((options?.cities ?? []).map((city) => [city.id, city]));
  const stateOptions = (options?.states ?? []).map((state) => ({ value: state.id, label: state.name }));
  // States only narrow the list; hubs already picked stay in it so they never show as bare ids.
  const hubOptions = (options?.hubs ?? [])
    .filter(
      (hub) =>
        watchedStateIds.length === 0 ||
        watchedHubIds.includes(hub.id) ||
        watchedStateIds.includes(cityById.get(hub.cityId)?.stateId ?? -1),
    )
    .map((hub) => {
      const city = cityById.get(hub.cityId);
      return { value: hub.id, label: city ? `${hub.name} (${city.name})` : hub.name };
    });

  // The form is filled from these once per person: antd applies initialValues
  // only when the Form mounts, and the Form is keyed by employee id. A refetch
  // after saving therefore never retypes a field under someone mid-edit, which
  // is how half-written answers get lost.
  const employeeId = data?.employee.id;
  const initialValues = useMemo(() => {
    if (!data) return undefined;
    const e = data.employee;
    return {
      ...e,
      hubIds: e.hubScopes?.length ? e.hubScopes.map((scope) => scope.hub.id) : e.hubId ? [e.hubId] : [],
      dateOfBirth: e.dateOfBirth ? dayjs(e.dateOfBirth) : null,
      joiningDate: e.joiningDate ? dayjs(e.joiningDate) : null,
    };
    // Deliberately keyed on the person, not on every refetch of their data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);

  // Once an admin verifies, the stored session still says otherwise, which
  // would bounce the person back here on the next navigation.
  useEffect(() => {
    if (!data || !user || !accessToken) return;
    if (data.employee.verificationStatus === user.verificationStatus) return;
    setAuth(
      { ...user, verificationStatus: data.employee.verificationStatus },
      accessToken,
      refreshToken ?? "",
    );
  }, [accessToken, data, refreshToken, setAuth, user]);

  const saveMutation = useMutation({
    mutationFn: saveMyVerification,
    onSuccess: (result) => {
      queryClient.setQueryData(["employees", "me", "verification"], result);
      void message.success("Saved");
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not save your details"), 8),
  });

  const submitMutation = useMutation({
    mutationFn: submitMyVerification,
    onSuccess: (result) => {
      queryClient.setQueryData(["employees", "me", "verification"], result);
      void message.success("Sent for review");
    },
    // Refused while anything is missing; the server names what.
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not send this for review"), 8),
  });

  const removeMutation = useMutation({
    mutationFn: removeMyDocument,
    onSuccess: (result) => {
      queryClient.setQueryData(["employees", "me", "verification"], result);
      void message.success("Removed");
    },
    onError: (error) => void message.error(getApiErrorMessage(error, "Could not remove the document"), 8),
  });

  const missingByGroup = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const item of data?.missing ?? []) {
      groups.set(item.group, [...(groups.get(item.group) ?? []), item.label]);
    }
    return groups;
  }, [data?.missing]);

  if (isLoading || !data) return <Card loading style={{ margin: 24 }} />;

  const employee = data.employee;
  const readOnly = employee.verificationStatus === "VERIFIED";
  const tag = STATUS_TAG[employee.verificationStatus] ?? STATUS_TAG.INCOMPLETE;

  const handleUpload = (type: EmployeeDocumentType, side: "front" | "back") => async (file: File) => {
    const result: EmployeeVerification = await uploadMyDocument({ file, type, side });
    queryClient.setQueryData(["employees", "me", "verification"], result);
    return (side === "front" ? docOf(result.documents, type)?.frontUrl : docOf(result.documents, type)?.backUrl) ?? "";
  };

  // The field reports its new value; only a cleared one (Remove) needs the server here.
  const handleRemove = (type: EmployeeDocumentType, side: "front" | "back") => (value: string | null) => {
    if (value === null) removeMutation.mutate({ type, side });
  };

  return (
    <div style={{ maxWidth: 980, margin: "0 auto", padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
      <Card>
        <Space direction="vertical" size={4} style={{ width: "100%" }}>
          <Space align="center" wrap>
            <ProductWordmark />
            <Title level={4} style={{ margin: 0 }}>Get verified</Title>
            <Tag color={tag.color}>{tag.label}</Tag>
          </Space>
          <Text type="secondary">
            An admin checks your details and documents before the dashboard opens. Fill everything
            in, then send it for review.
          </Text>
        </Space>
        <Divider style={{ margin: "16px 0 4px" }} />
        <VerificationSteps status={employee.verificationStatus} missing={data.missing} />
      </Card>

      {employee.verificationStatus === "REJECTED" && employee.verificationRejectionReason && (
        <Alert
          type="error"
          showIcon
          message="An admin sent this back"
          description={
            <>
              <Paragraph style={{ marginBottom: 4 }}>{employee.verificationRejectionReason}</Paragraph>
              <Text type="secondary">Fix what is mentioned above and send it again.</Text>
            </>
          }
        />
      )}

      {employee.verificationStatus === "PENDING_APPROVAL" && (
        <Alert
          type="info"
          showIcon
          message="Waiting for an admin to check this"
          description="You can still correct anything below until someone opens it."
        />
      )}

      {employee.verificationStatus === "VERIFIED" && (
        <Alert
          type="success"
          showIcon
          icon={<CheckCircleOutlined />}
          message="You are verified"
          description={
            <Space direction="vertical" size={8}>
              <Text>The dashboard is open. To change any of these details, ask an admin.</Text>
              <Button type="primary" onClick={() => router.replace("/")}>
                Go to dashboard
              </Button>
            </Space>
          }
        />
      )}

      {data.missing.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Still needed (${data.missing.length})`}
          description={
            <Space direction="vertical" size={2}>
              {[...missingByGroup.entries()].map(([group, labels]) => (
                <Text key={group}>
                  <Text strong>{group === "WORK" ? "Your job" : group.charAt(0) + group.slice(1).toLowerCase()}:</Text>{" "}
                  {labels.join(", ")}
                </Text>
              ))}
            </Space>
          }
        />
      )}

      <Card title="Your details">
        <Form
          key={employee.id}
          form={form}
          initialValues={initialValues}
          layout="vertical"
          disabled={readOnly}
          onFinish={(values) => {
            const payload = { ...values };
            delete payload.stateIds; // only narrows the hub list; not saved
            saveMutation.mutate({
              ...payload,
              dateOfBirth: values.dateOfBirth ? dayjs(values.dateOfBirth).format("YYYY-MM-DD") : null,
              joiningDate: values.joiningDate ? dayjs(values.joiningDate).format("YYYY-MM-DD") : null,
            });
          }}
        >
          <Row gutter={16}>
            <Col xs={24} md={8}><Form.Item name="name" label="Full name"><Input /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="phone" label="Mobile number"><Input /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="email" label="Email address"><Input /></Form.Item></Col>
            <Col xs={24} md={8}>
              <Form.Item name="dateOfBirth" label="Date of birth"><DatePicker style={{ width: "100%" }} format="DD MMM YYYY" /></Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="gender" label="Gender">
                <Select
                  options={[
                    { value: "MALE", label: "Male" },
                    { value: "FEMALE", label: "Female" },
                    { value: "OTHER", label: "Other" },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}><Form.Item name="fatherName" label="Father's name"><Input /></Form.Item></Col>
            <Col xs={24} md={8}>
              <Form.Item name="language" label="Language">
                <Select allowClear options={toOptions(LANGUAGE_LABELS)} />
              </Form.Item>
            </Col>
            <Col xs={24} md={16}><Form.Item name="address" label="Address"><Input.TextArea rows={2} /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="pincode" label="Pincode"><Input /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="alternatePhone" label="Alternate number"><Input /></Form.Item></Col>
            <Col xs={24} md={8}>
              <Form.Item name="emergencyContactName" label="Emergency contact name"><Input /></Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="emergencyContactPhone" label="Emergency contact number"><Input /></Form.Item>
            </Col>
          </Row>

          <Divider titlePlacement="start" plain>Your job</Divider>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="designation" label="Designation" extra="What your role is called, e.g. Supervisor">
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="joiningDate" label="Joining date">
                <DatePicker style={{ width: "100%" }} format="DD MMM YYYY" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="earningsType" label="Earnings type">
                <Select options={toOptions(EARNINGS_LABELS)} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="stateIds" label="States" extra="Only narrows the hub list.">
                <Select
                  mode="multiple"
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  options={stateOptions}
                  placeholder="All states"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="hubIds" label="Hubs" extra="Every hub you work at. The first is your main hub.">
                <Select
                  mode="multiple"
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  options={hubOptions}
                  placeholder="Choose your hubs"
                  notFoundContent="No hubs in these states yet"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="discoverySource" label="Heard about us from">
                <Select options={toOptions(DISCOVERY_SOURCE_LABELS)} />
              </Form.Item>
            </Col>
            {watchedSource === "OTHER" && (
              <Col xs={24} md={8}>
                <Form.Item name="discoverySourceOther" label={`Where you heard about ${PRODUCT_NAME}`}>
                  <Input maxLength={120} />
                </Form.Item>
              </Col>
            )}
            <Col xs={24}>
              <Form.Item
                name="isExperienced"
                label="Have you worked before?"
                extra="If yes, you can add letters from your past company below. They are optional."
              >
                <Radio.Group
                  options={[
                    { value: true, label: "Yes, I am experienced" },
                    { value: false, label: "No, this is my first job" },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider titlePlacement="start" plain>Numbers and bank</Divider>
          <Row gutter={16}>
            <Col xs={24} md={8}><Form.Item name="aadhaarNumber" label="Aadhaar number"><Input /></Form.Item></Col>
            <Col xs={24} md={8}><Form.Item name="panNumber" label="PAN number"><Input /></Form.Item></Col>
            <Col xs={24} md={8}>
              <Form.Item name="bankAccountName" label="Account holder name"><Input /></Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="bankAccountNumber" label="Bank account number"><Input /></Form.Item>
            </Col>
            <Col xs={24} md={8}><Form.Item name="bankIfsc" label="IFSC code"><Input /></Form.Item></Col>
            <Col xs={24} md={8}>
              <Form.Item name="upiId" label="UPI ID" extra="Salary and reimbursements are paid here.">
                <Input />
              </Form.Item>
            </Col>
          </Row>

          {!readOnly && (
            <Button type="primary" htmlType="submit" loading={saveMutation.isPending}>
              Save details
            </Button>
          )}
        </Form>
      </Card>

      <Card title="Documents">
        <Row gutter={[16, 16]}>
          {DOCUMENTS.map((doc) => {
            const record = docOf(data.documents, doc.type);
            return (
              <Col xs={24} md={12} key={doc.type}>
                <Card size="small" title={doc.label} extra={record?.isVerified ? <Tag color="success">Checked</Tag> : null}>
                  <Text type="secondary" style={{ fontSize: 12 }}>{doc.hint}</Text>
                  <div style={{ marginTop: 10 }}>
                    <DocumentUploadField
                      helperText={doc.needsBack ? "Front" : undefined}
                      value={record?.frontUrl ?? null}
                      onUpload={handleUpload(doc.type, "front")}
                      onChange={handleRemove(doc.type, "front")}
                      emptyLabel="Not uploaded"
                    />
                  </div>
                  {doc.needsBack && (
                    <div style={{ marginTop: 10 }}>
                      <DocumentUploadField
                        helperText="Back"
                        value={record?.backUrl ?? null}
                        onUpload={handleUpload(doc.type, "back")}
                        onChange={handleRemove(doc.type, "back")}
                        emptyLabel="Not uploaded"
                      />
                    </div>
                  )}
                </Card>
              </Col>
            );
          })}
        </Row>
      </Card>

      {(watchedExperienced ?? employee.isExperienced) === true && (
        <Card
          title="Past work (optional)"
          extra={<Text type="secondary" style={{ fontSize: 12 }}>Not needed to send for review</Text>}
        >
          <Row gutter={[16, 16]}>
            {EXPERIENCE_DOCUMENTS.map((doc) => {
              const record = docOf(data.documents, doc.type);
              return (
                <Col xs={24} md={8} key={doc.type}>
                  <Card size="small" title={doc.label}>
                    <Text type="secondary" style={{ fontSize: 12 }}>{doc.hint}</Text>
                    <div style={{ marginTop: 10 }}>
                      <DocumentUploadField
                        value={record?.frontUrl ?? null}
                        onUpload={handleUpload(doc.type, "front")}
                        onChange={handleRemove(doc.type, "front")}
                        emptyLabel="Not uploaded"
                      />
                    </div>
                  </Card>
                </Col>
              );
            })}
          </Row>
        </Card>
      )}

      {!readOnly && (
        <Card>
          <Space direction="vertical" size={8} style={{ width: "100%" }}>
            <Text type="secondary">
              {data.complete
                ? "Everything is filled in. Send it to an admin to check."
                : "Send for review becomes available once nothing is left on the list above."}
            </Text>
            <Button
              type="primary"
              size="large"
              icon={<SendOutlined />}
              disabled={!data.complete}
              loading={submitMutation.isPending}
              onClick={() => submitMutation.mutate()}
            >
              {employee.verificationStatus === "PENDING_APPROVAL" ? "Send again" : "Send for review"}
            </Button>
          </Space>
        </Card>
      )}
    </div>
  );
}
