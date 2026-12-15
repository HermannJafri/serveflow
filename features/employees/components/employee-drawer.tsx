import { PRODUCT_NAME } from "@/constants/product";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Card,
  DatePicker,
  Divider,
  Drawer,
  Form,
  Input,
  Radio,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from "antd";
import { isSwitchedOn, keepAssignedOptions, usableOptions } from "@/lib/utils/usable-options";
import { MultiSelect } from "@/components/shared/multi-select";
import { ImageUploadField } from "@/components/media/image-upload-field";
import { DocumentUploadField } from "@/components/media/document-upload-field";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { formatRole } from "@/lib/utils/format";
// The same words the employee saw on their own verification form.
import { DISCOVERY_SOURCE_LABELS, EARNINGS_LABELS, LANGUAGE_LABELS } from "@/features/heroes/constants";
import { getEmployee, uploadEmployeeDocument } from "../services/employees-service";
import {
  removeEmployeeVerificationDocument,
  uploadEmployeeVerificationDocument,
} from "../services/verification-service";
import type { Employee, EmployeeCity, EmployeeFormValues, EmployeeHub } from "../types";
import type { EmployeeDocumentType, EmployeeVerificationDocument } from "../verification-types";
// The verification screen's own document list, so the two can never disagree.
import { DOCUMENTS, EXPERIENCE_DOCUMENTS, STATUS_TAG } from "./my-verification-view";

const { Text } = Typography;

const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const GENDER_OPTIONS = [
  { value: "MALE", label: "Male" },
  { value: "FEMALE", label: "Female" },
  { value: "OTHER", label: "Other" },
];

interface EmployeeDrawerProps {
  open: boolean;
  editing: Employee | null;
  cities: EmployeeCity[];
  hubs: EmployeeHub[];
  creatableRoles: string[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (values: EmployeeFormValues) => void;
}

export function EmployeeDrawer({
  open,
  editing,
  cities,
  hubs,
  creatableRoles,
  saving,
  onClose,
  onSubmit,
}: EmployeeDrawerProps) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<EmployeeFormValues>();
  // Not a form field: it only narrows the city and hub lists, and is never saved.
  const [stateFilter, setStateFilter] = useState<number[]>([]);
  // Only cities and hubs that are on can be picked; one already on this
  // employee that has since been switched off stays, marked inactive.
  const chosenCityIds = Form.useWatch("cityIds", form);
  const chosenHubIds = Form.useWatch("hubIds", form);
  const discoverySource = Form.useWatch("discoverySource", form);
  const stateNames = new Map<number, string>();
  for (const city of cities) if (city.state) stateNames.set(city.state.id, city.state.name);
  const stateOptions = [...stateNames].map(([value, label]) => ({ value, label }));
  // Whatever is already chosen stays listed, so it never shows as a bare id.
  const inStates = (stateId?: number) => stateFilter.length === 0 || (stateId != null && stateFilter.includes(stateId));
  const visibleCities = cities.filter((city) => inStates(city.state?.id) || chosenCityIds?.includes(city.id));
  const visibleHubs = hubs.filter((hub) => inStates(hub.city?.state?.id) || chosenHubIds?.includes(hub.id));
  // The lists the drawer is given hold only what is on, so a city or hub this
  // employee was assigned before it was switched off is not in them — it is
  // named from the employee's own record instead of showing as a bare id.
  const assignedCities = [
    ...(editing?.cityScopes?.map((scope) => scope.city) ?? []),
    ...(editing?.city ? [editing.city] : []),
  ];
  const assignedHubs = [
    ...(editing?.hubScopes?.map((scope) => scope.hub) ?? []),
    ...(editing?.hub ? [editing.hub] : []),
  ];
  const cityOptions = keepAssignedOptions(
    usableOptions(visibleCities, chosenCityIds, (city) => ({ value: city.id, label: city.name }), isSwitchedOn),
    chosenCityIds,
    assignedCities,
  );
  const hubOptions = keepAssignedOptions(
    usableOptions(
      visibleHubs,
      chosenHubIds,
      (hub) => ({ value: hub.id, label: hub.city?.name ? `${hub.name} (${hub.city.name})` : hub.name }),
      isSwitchedOn,
    ),
    chosenHubIds,
    assignedHubs,
  );

  // The one record the list leaves the documents out of.
  const detailKey = ["employees", "detail", editing?.id];
  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: detailKey,
    queryFn: () => getEmployee(editing!.id),
    enabled: open && Boolean(editing),
  });
  const currentDetail = detail && detail.id === editing?.id ? detail : undefined;
  const documents = currentDetail?.documents ?? [];
  const docOf = (type: EmployeeDocumentType) => documents.find((doc) => doc.type === type);

  const keepDocuments = (next: EmployeeVerificationDocument[]) =>
    queryClient.setQueryData<Employee>(detailKey, (old) => (old ? { ...old, documents: next } : old));

  const uploadDocument = (type: EmployeeDocumentType, side: "front" | "back") => async (file: File) => {
    const next = await uploadEmployeeVerificationDocument(editing!.id, { file, type, side });
    keepDocuments(next);
    const doc = next.find((item) => item.type === type);
    return (side === "front" ? doc?.frontUrl : doc?.backUrl) ?? "";
  };

  // The field reports its new value; only a cleared one (Remove) needs the server.
  const removeDocument = (type: EmployeeDocumentType, side: "front" | "back") => (value: string | null) => {
    if (value !== null || !editing) return;
    removeEmployeeVerificationDocument(editing.id, type, side)
      .then((next) => {
        keepDocuments(next);
        void message.success("Removed");
      })
      .catch((error) => void message.error(getApiErrorMessage(error, "Could not remove the document"), 8));
  };

  const documentField = (type: EmployeeDocumentType, side: "front" | "back", helperText?: string) => {
    const doc = docOf(type);
    return (
      <DocumentUploadField
        helperText={helperText}
        value={(side === "front" ? doc?.frontUrl : doc?.backUrl) ?? null}
        onUpload={uploadDocument(type, side)}
        onChange={removeDocument(type, side)}
        emptyLabel="Not uploaded"
      />
    );
  };

  const status = editing?.verificationStatus ? STATUS_TAG[editing.verificationStatus] ?? STATUS_TAG.INCOMPLETE : null;
  // The older single-image fields may hold a copy of a verification document (an earlier
  // drawer copied them over); such a copy is already shown under Documents, so it is hidden.
  const documentUrls = new Set(documents.flatMap((doc) => [doc.frontUrl, doc.backUrl]).filter(Boolean));
  const ownFile = (url?: string | null) => Boolean(url) && !documentUrls.has(url!);
  const showOldPan = ownFile(editing?.panCardUrl);
  const showOldAadhaar = ownFile(editing?.aadhaarCardUrl);
  const showProfilePhoto = !editing?.profilePhotoUrl || ownFile(editing.profilePhotoUrl);

  return (
    <Drawer
      title={editing ? `Edit - ${editing.name}` : "Add Employee"}
      open={open}
      size={480}
      onClose={() => {
        onClose();
        form.resetFields();
        setStateFilter([]);
      }}
      afterOpenChange={(isOpen) => {
        if (!isOpen) {
          return;
        }

        if (editing) {
          form.setFieldsValue({
            name: editing.name,
            email: editing.email ?? undefined,
            phone: editing.phone ?? undefined,
            alternatePhone: editing.alternatePhone ?? undefined,
            dateOfBirth: editing.dateOfBirth ? dayjs(editing.dateOfBirth) : undefined,
            profilePhotoUrl: editing.profilePhotoUrl ?? undefined,
            bankAccountNumber: editing.bankAccountNumber ?? undefined,
            bankIfsc: editing.bankIfsc ?? undefined,
            panCardUrl: editing.panCardUrl ?? undefined,
            aadhaarCardUrl: editing.aadhaarCardUrl ?? undefined,
            role: editing.role,
            cityIds: editing.cityScopes?.map((scope) => scope.city.id) ?? (editing.cityId ? [editing.cityId] : []),
            hubIds: editing.hubScopes?.map((scope) => scope.hub.id) ?? (editing.hubId ? [editing.hubId] : []),
            address: editing.address ?? undefined,
            joiningDate: editing.joiningDate ? dayjs(editing.joiningDate) : undefined,
            endDate: editing.endDate ? dayjs(editing.endDate) : undefined,
            gender: editing.gender ?? undefined,
            fatherName: editing.fatherName ?? undefined,
            pincode: editing.pincode ?? undefined,
            emergencyContactName: editing.emergencyContactName ?? undefined,
            emergencyContactPhone: editing.emergencyContactPhone ?? undefined,
            language: editing.language ?? undefined,
            bankAccountName: editing.bankAccountName ?? undefined,
            upiId: editing.upiId ?? undefined,
            aadhaarNumber: editing.aadhaarNumber ?? undefined,
            panNumber: editing.panNumber ?? undefined,
            designation: editing.designation ?? undefined,
            earningsType: editing.earningsType ?? undefined,
            discoverySource: editing.discoverySource ?? undefined,
            discoverySourceOther: editing.discoverySourceOther ?? undefined,
            isExperienced: editing.isExperienced ?? undefined,
          });
        } else {
          form.resetFields();
        }
      }}
      extra={
        <Button type="primary" loading={saving} onClick={() => form.submit()}>
          {editing ? "Save Changes" : "Create Employee"}
        </Button>
      }
      forceRender
    >
      {editing && status && (
        <Space direction="vertical" size={8} style={{ width: "100%", marginBottom: 16 }}>
          <Space wrap>
            <Text type="secondary">Verification</Text>
            <Tag color={status.color}>{status.label}</Tag>
            {editing.submittedForVerificationAt && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                Applied on {dayjs(editing.submittedForVerificationAt).format("DD MMM YYYY, h:mm A")}
              </Text>
            )}
          </Space>
          {editing.verificationStatus === "REJECTED" && editing.verificationRejectionReason && (
            <Alert type="error" showIcon message="Sent back for" description={editing.verificationRejectionReason} />
          )}
        </Space>
      )}

      <Form form={form} layout="vertical" onFinish={onSubmit}>
        <Divider titlePlacement="start" plain>Account</Divider>
        {editing ? (
          <Form.Item label="Username" extra="Login username — cannot be changed here.">
            <Input disabled value={editing.username} />
          </Form.Item>
        ) : (
          <>
            <Form.Item
              name="username"
              label="Username"
              rules={[
                { required: true },
                { pattern: /^[a-z0-9_]+$/, message: "Lowercase, numbers, underscores only" },
              ]}
            >
              <Input autoComplete="off" placeholder="e.g. john_hr" />
            </Form.Item>
            <Form.Item
              name="password"
              label="Password"
              rules={[
                { required: true, min: 8 },
                { pattern: /[A-Z]/, message: "Must contain an uppercase letter" },
                { pattern: /[0-9]/, message: "Must contain a number" },
              ]}
            >
              <Input.Password
                autoComplete="new-password"
                placeholder="Min 8 chars, 1 uppercase, 1 number"
              />
            </Form.Item>
          </>
        )}
        <Form.Item name="role" label="Role" rules={[{ required: true }]}>
          <Select
            placeholder="Select role"
            options={creatableRoles.map((role) => ({ value: role, label: formatRole(role) }))}
            disabled={Boolean(editing) && creatableRoles.length === 0}
          />
        </Form.Item>
        {editing && (
          <Form.Item label="Employee Code" extra="Auto-generated, cannot be edited.">
            <Input disabled value={editing.employeeCode ?? "—"} />
          </Form.Item>
        )}
        {showProfilePhoto && (
          <Form.Item name="profilePhotoUrl" label="Profile Picture">
            <ImageUploadField
              compact
              previewWidth={100}
              previewHeight={100}
              emptyLabel="No photo"
              onUpload={(file) => uploadEmployeeDocument(file, "profile-photo")}
            />
          </Form.Item>
        )}

        <Divider titlePlacement="start" plain>Details</Divider>
        <Form.Item name="name" label="Full name" rules={[{ required: true }]}>
          <Input autoComplete="off" placeholder="e.g. Rahul Kumar" />
        </Form.Item>
        <Form.Item name="phone" label="Mobile number">
          <Input autoComplete="off" maxLength={10} placeholder="10-digit mobile number" />
        </Form.Item>
        <Form.Item name="email" label="Email address">
          <Input autoComplete="off" type="email" placeholder="email@example.com" />
        </Form.Item>
        <Form.Item name="dateOfBirth" label="Date of birth">
          <DatePicker style={{ width: "100%" }} format="DD MMM YYYY" />
        </Form.Item>
        <Form.Item name="gender" label="Gender">
          <Select allowClear placeholder="Select gender" options={GENDER_OPTIONS} />
        </Form.Item>
        <Form.Item name="fatherName" label="Father's name">
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="address" label="Address">
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item name="pincode" label="Pincode">
          <Input autoComplete="off" maxLength={10} />
        </Form.Item>
        <Form.Item
          name="alternatePhone"
          label="Alternate number"
          rules={[{ pattern: /^[6-9]\d{9}$/, message: "Enter a valid 10-digit mobile number" }]}
        >
          <Input autoComplete="off" maxLength={10} />
        </Form.Item>
        <Form.Item name="emergencyContactName" label="Emergency contact name">
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="emergencyContactPhone" label="Emergency contact number">
          <Input autoComplete="off" maxLength={15} />
        </Form.Item>
        <Form.Item name="language" label="Language">
          <Select allowClear placeholder="Select language" options={toOptions(LANGUAGE_LABELS)} />
        </Form.Item>

        <Divider titlePlacement="start" plain>Job</Divider>
        <Form.Item name="designation" label="Designation" extra="What the role is called, e.g. Supervisor">
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="joiningDate" label="Joining date">
          <DatePicker style={{ width: "100%" }} format="DD MMM YYYY" />
        </Form.Item>
        <Form.Item name="endDate" label="End date / resignation date">
          <DatePicker style={{ width: "100%" }} format="DD MMM YYYY" />
        </Form.Item>
        <Form.Item name="earningsType" label="Earnings type">
          <Select allowClear placeholder="Select earnings type" options={toOptions(EARNINGS_LABELS)} />
        </Form.Item>
        <Form.Item label="States" extra="Only narrows the city and hub lists below.">
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All states"
            options={stateOptions}
            value={stateFilter}
            onChange={setStateFilter}
          />
        </Form.Item>
        <Form.Item name="cityIds" label="Cities" extra="Select every city this employee may manage.">
          <MultiSelect
            allowClear
            placeholder="Select city"
            options={cityOptions}
          />
        </Form.Item>
        <Form.Item name="hubIds" label="Working hubs" extra="Every hub they work at. The first is their main hub.">
          <MultiSelect
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Select hub"
            options={hubOptions}
          />
        </Form.Item>
        <Form.Item name="discoverySource" label="Heard about us from">
          <Select allowClear placeholder="Select source" options={toOptions(DISCOVERY_SOURCE_LABELS)} />
        </Form.Item>
        {discoverySource === "OTHER" && (
          <Form.Item name="discoverySourceOther" label={`Where they heard about ${PRODUCT_NAME}`}>
            <Input autoComplete="off" maxLength={120} />
          </Form.Item>
        )}
        <Form.Item name="isExperienced" label="Worked before?">
          <Radio.Group
            options={[
              { value: true, label: "Yes, experienced" },
              { value: false, label: "No, first job" },
            ]}
          />
        </Form.Item>

        <Divider titlePlacement="start" plain>Numbers and bank</Divider>
        <Form.Item name="aadhaarNumber" label="Aadhaar number">
          <Input autoComplete="off" maxLength={20} />
        </Form.Item>
        <Form.Item name="panNumber" label="PAN number">
          <Input autoComplete="off" maxLength={20} />
        </Form.Item>
        <Form.Item name="bankAccountName" label="Account holder name">
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item name="bankAccountNumber" label="Bank account number">
          <Input autoComplete="off" />
        </Form.Item>
        <Form.Item
          name="bankIfsc"
          label="IFSC code"
          rules={[{ pattern: /^[A-Z]{4}0[A-Z0-9]{6}$/, message: "Enter a valid IFSC code" }]}
          normalize={(value?: string) => value?.toUpperCase()}
        >
          <Input autoComplete="off" maxLength={11} placeholder="e.g. SBIN0001234" />
        </Form.Item>
        <Form.Item name="upiId" label="UPI ID">
          <Input autoComplete="off" />
        </Form.Item>

        <Divider titlePlacement="start" plain>Documents</Divider>
        {!editing ? (
          <Text type="secondary">Create the employee first, then add their documents here.</Text>
        ) : detailLoading ? (
          <Spin />
        ) : (
          <Space direction="vertical" size={12} style={{ width: "100%", marginBottom: 16 }}>
            {[...DOCUMENTS, ...EXPERIENCE_DOCUMENTS].map((doc) => {
              const needsBack = "needsBack" in doc && Boolean(doc.needsBack);
              return (
                <Card
                  key={doc.type}
                  size="small"
                  title={doc.label}
                  extra={docOf(doc.type)?.isVerified ? <Tag color="success">Checked</Tag> : null}
                >
                  <Text type="secondary" style={{ fontSize: 12 }}>{doc.hint}</Text>
                  <div style={{ marginTop: 10 }}>{documentField(doc.type, "front", needsBack ? "Front" : undefined)}</div>
                  {needsBack && <div style={{ marginTop: 10 }}>{documentField(doc.type, "back", "Back")}</div>}
                </Card>
              );
            })}
          </Space>
        )}

        {/* Single-image fields from before verification existed; shown only while they hold a file. */}
        {(showOldPan || showOldAadhaar) && (
          <>
            <Divider titlePlacement="start" plain>Older uploads</Divider>
            {showOldPan && (
              <Form.Item name="panCardUrl" label="PAN card (old upload)">
                <DocumentUploadField
                  emptyLabel="No PAN card uploaded"
                  onUpload={(file) => uploadEmployeeDocument(file, "pan-card")}
                />
              </Form.Item>
            )}
            {showOldAadhaar && (
              <Form.Item name="aadhaarCardUrl" label="Aadhaar card (old upload)">
                <DocumentUploadField
                  emptyLabel="No Aadhaar card uploaded"
                  onUpload={(file) => uploadEmployeeDocument(file, "aadhaar-card")}
                />
              </Form.Item>
            )}
          </>
        )}
      </Form>
    </Drawer>
  );
}
