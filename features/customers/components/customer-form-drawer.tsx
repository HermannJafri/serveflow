"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  DatePicker,
  Divider,
  Drawer,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Switch,
  Typography,
  message,
} from "antd";
import dayjs from "dayjs";
import apiClient from "@/services/api/client";
import {
  addCustomerAddress,
  createCustomer,
  updateCustomer,
} from "../services/customers-service";
import type { Customer, CustomerFormValues } from "../types";
import { OFFICE_SOURCE_OPTIONS } from "../lib/lead-source";
import { LeadSourceTag } from "./lead-source-tag";

const { Option } = Select;
const { Title, Text } = Typography;

interface City {
  id: number;
  name: string;
  stateId: number;
  state?: { id: number; name: string };
}
interface State {
  id: number;
  name: string;
}

interface Props {
  customer?: Customer;
  open: boolean;
  onClose: () => void;
}

export function CustomerFormDrawer({ customer, open, onClose }: Props) {
  const [form] = Form.useForm();
  const selectedStateId = Form.useWatch<number | undefined>("stateId", form);
  const qc = useQueryClient();

  const { data: states = [] } = useQuery<State[]>({
    // A customer's address goes in a state and city that are on.
    queryKey: ["states-all", "active"],
    queryFn: () =>
      apiClient
        .get<{ data: State[] }>("/geography/states", { params: { active: "true" } })
        .then((r) => r.data.data),
  });

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-all", "active"],
    queryFn: () =>
      apiClient
        .get<{ data: City[] }>("/geography/cities", { params: { active: "true" } })
        .then((r) => r.data.data),
  });

  const filteredCities = selectedStateId
    ? cities.filter(
        (c) => c.stateId === selectedStateId || c.state?.id === selectedStateId,
      )
    : cities;

  useEffect(() => {
    if (open) {
      if (customer) {
        form.setFieldsValue({
          phone: customer.phone,
          alternatePhone: customer.alternatePhone,
          name: customer.name,
          email: customer.email,
          gender: customer.gender,
          dateOfBirth: customer.dateOfBirth
            ? dayjs(customer.dateOfBirth)
            : undefined,
          whatsappOptIn: customer.whatsappOptIn,
          referralCode: customer.referralCode,
          referredByPhone: customer.referredByPhone,
          notes: customer.notes,
        });
      } else {
        form.resetFields();
        form.setFieldsValue({ whatsappOptIn: true, signupSource: "DASHBOARD" });
      }
    }
  }, [open, customer, form]);

  const { mutate, isPending } = useMutation({
    mutationFn: async (values: Record<string, unknown>) => {
      const customerPayload: CustomerFormValues = {
        phone: values.phone as string,
        alternatePhone: values.alternatePhone as string | undefined,
        name: values.name as string | undefined,
        email: values.email as string | undefined,
        gender: values.gender as CustomerFormValues["gender"],
        dateOfBirth: values.dateOfBirth
          ? dayjs(values.dateOfBirth as dayjs.Dayjs).format("YYYY-MM-DD")
          : undefined,
        whatsappOptIn: values.whatsappOptIn as boolean | undefined,
        referralCode: values.referralCode as string | undefined,
        referredByPhone: values.referredByPhone as string | undefined,
        notes: values.notes as string | undefined,
        // Where the customer came from is set when the account is opened and
        // never changed, so an edit does not send it.
        ...(customer ? {} : { signupSource: values.signupSource as CustomerFormValues["signupSource"] }),
      };

      const saved = customer
        ? await updateCustomer(customer.id, customerPayload)
        : await createCustomer(customerPayload);

      // If address fields are filled (create mode only), add the address
      if (!customer && values.addressLine1 && values.cityId) {
        await addCustomerAddress(saved.id, {
          label: (values.addressLabel as string) || "Home",
          addressLine1: values.addressLine1 as string,
          addressLine2: values.addressLine2 as string | undefined,
          cityId: values.cityId as number,
          pincode: values.pincode as string,
          latitude: values.latitude as number,
          longitude: values.longitude as number,
          isDefault: true,
        });
      }

      return saved;
    },
    onSuccess: () => {
      message.success(customer ? "Customer updated" : "Customer created");
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["customer-stats"] });
      if (customer)
        qc.invalidateQueries({ queryKey: ["customer", customer.id] });
      onClose();
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })
        ?.response?.data?.message;
      message.error(msg ?? "Failed to save customer");
    },
  });

  return (
    <Drawer
      title={customer ? "Edit Customer" : "Add Customer"}
      open={open}
      onClose={onClose}
      styles={{ wrapper: { width: "540px" } }}
      destroyOnClose
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="primary"
            loading={isPending}
            onClick={() => form.submit()}
          >
            {customer ? "Save" : "Create"}
          </Button>
        </div>
      }
    >
      <Form form={form} layout="vertical" onFinish={(v) => mutate(v)}>
        {/* ── Personal Info ── */}
        <Form.Item
          name="phone"
          label="Phone Number"
          rules={[
            { required: true, message: "Required" },
            {
              pattern: /^[6-9]\d{9}$/,
              message: "Enter a valid 10-digit Indian mobile number",
            },
          ]}
        >
          <Input
            placeholder="0000000001"
            maxLength={10}
            disabled={!!customer}
          />
        </Form.Item>

        <Form.Item
          name="alternatePhone"
          label="Alternate Phone"
          rules={[
            {
              pattern: /^[6-9]\d{9}$/,
              message: "Enter a valid 10-digit Indian mobile number",
            },
          ]}
        >
          <Input placeholder="0000000001 (optional)" maxLength={10} />
        </Form.Item>

        <Form.Item name="name" label="Full Name">
          <Input placeholder="Ramesh Kumar" maxLength={100} />
        </Form.Item>

        <Form.Item
          name="email"
          label="Email"
          rules={[{ type: "email", message: "Enter a valid email" }]}
        >
          <Input placeholder="ramesh@example.com" />
        </Form.Item>

        <div style={{ display: "flex", gap: 12 }}>
          <Form.Item name="gender" label="Gender" style={{ flex: 1 }}>
            <Select placeholder="Select" allowClear>
              <Option value="MALE">Male</Option>
              <Option value="FEMALE">Female</Option>
              <Option value="OTHER">Other</Option>
            </Select>
          </Form.Item>

          <Form.Item
            name="dateOfBirth"
            label="Date of Birth"
            style={{ flex: 1 }}
          >
            <DatePicker
              style={{ width: "100%" }}
              format="DD/MM/YYYY"
              disabledDate={(d) => d.isAfter(dayjs())}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="whatsappOptIn"
          label="WhatsApp Opt-in"
          valuePropName="checked"
        >
          <Switch checkedChildren="Yes" unCheckedChildren="No" />
        </Form.Item>

        {customer ? (
          <Form.Item label="Source">
            <Space size={8}>
              <LeadSourceTag source={customer.signupSource} />
              <Text type="secondary" style={{ fontSize: 12 }}>Set when the account was opened; it cannot be changed.</Text>
            </Space>
          </Form.Item>
        ) : (
          <Form.Item
            name="signupSource"
            label="Source"
            extra="Where this customer came from. It is saved once and cannot be changed later."
          >
            <Select options={OFFICE_SOURCE_OPTIONS} />
          </Form.Item>
        )}

        <Form.Item name="referralCode" label="Referral Code">
          <Input placeholder="Auto-generated if empty" maxLength={20} />
        </Form.Item>

        <Form.Item
          name="referredByPhone"
          label="Referred By (Phone)"
          rules={[
            {
              pattern: /^[6-9]\d{9}$/,
              message: "Enter a valid 10-digit Indian mobile number",
            },
          ]}
        >
          <Input placeholder="Referrer's phone number" maxLength={10} />
        </Form.Item>

        <Form.Item name="notes" label="Notes">
          <Input.TextArea
            rows={2}
            placeholder="Internal notes about this customer"
            maxLength={1000}
          />
        </Form.Item>

        {/* ── Address (create mode only) ── */}
        {!customer && (
          <>
            <Divider />
            <Title level={5} style={{ marginTop: 0, marginBottom: 16 }}>
              Address{" "}
              <Typography.Text
                type="secondary"
                style={{ fontSize: 13, fontWeight: 400 }}
              >
                (optional — can be added later)
              </Typography.Text>
            </Title>

            <Form.Item name="addressLabel" label="Label">
              <Select placeholder="Home" allowClear>
                <Option value="Home">Home</Option>
                <Option value="Office">Office</Option>
                <Option value="Other">Other</Option>
              </Select>
            </Form.Item>

            <Form.Item name="addressLine1" label="House / Flat / Street">
              <Input placeholder="Flat / Building / Street" />
            </Form.Item>

            <Form.Item
              name="addressLine2"
              label="Area / Locality"
              rules={[
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!getFieldValue("addressLine1") || value)
                      return Promise.resolve();
                    return Promise.reject(
                      new Error("Area / Locality is required"),
                    );
                  },
                }),
              ]}
            >
              <Input placeholder="Area / Locality, e.g. Humayun Nagar" />
            </Form.Item>

            <div style={{ display: "flex", gap: 12 }}>
              <Form.Item name="stateId" label="State" style={{ flex: 1 }}>
                <Select
                  placeholder="Select state"
                  allowClear
                  onChange={() => {
                    form.setFieldValue("cityId", undefined);
                  }}
                >
                  {states.map((s) => (
                    <Option key={s.id} value={s.id}>
                      {s.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>

              <Form.Item
                name="cityId"
                label="City"
                style={{ flex: 1 }}
                rules={[
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!getFieldValue("addressLine1") || value)
                        return Promise.resolve();
                      return Promise.reject(new Error("Select a city"));
                    },
                  }),
                ]}
              >
                <Select
                  placeholder="Select city"
                  showSearch
                  optionFilterProp="children"
                  allowClear
                >
                  {filteredCities.map((c) => (
                    <Option key={c.id} value={c.id}>
                      {c.name}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
            </div>

            <Form.Item
              name="pincode"
              label="Pincode"
              rules={[
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!getFieldValue("addressLine1"))
                      return Promise.resolve();
                    if (value && /^\d{6}$/.test(value))
                      return Promise.resolve();
                    return Promise.reject(
                      new Error("Enter a valid 6-digit pincode"),
                    );
                  },
                }),
              ]}
            >
              <Input placeholder="110001" maxLength={6} />
            </Form.Item>

            <div style={{ display: "flex", gap: 12 }}>
              <Form.Item
                name="latitude"
                label="Latitude (map pin)"
                style={{ flex: 1 }}
                rules={[
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!getFieldValue("addressLine1"))
                        return Promise.resolve();
                      if (
                        value !== undefined &&
                        value !== null &&
                        value >= -90 &&
                        value <= 90
                      )
                        return Promise.resolve();
                      return Promise.reject(new Error("Required (-90 to 90)"));
                    },
                  }),
                ]}
              >
                <InputNumber
                  style={{ width: "100%" }}
                  placeholder="e.g. 25.5941"
                  step={0.000001}
                />
              </Form.Item>

              <Form.Item
                name="longitude"
                label="Longitude (map pin)"
                style={{ flex: 1 }}
                rules={[
                  ({ getFieldValue }) => ({
                    validator(_, value) {
                      if (!getFieldValue("addressLine1"))
                        return Promise.resolve();
                      if (
                        value !== undefined &&
                        value !== null &&
                        value >= -180 &&
                        value <= 180
                      )
                        return Promise.resolve();
                      return Promise.reject(
                        new Error("Required (-180 to 180)"),
                      );
                    },
                  }),
                ]}
              >
                <InputNumber
                  style={{ width: "100%" }}
                  placeholder="e.g. 85.1376"
                  step={0.000001}
                />
              </Form.Item>
            </div>
          </>
        )}
      </Form>
    </Drawer>
  );
}
