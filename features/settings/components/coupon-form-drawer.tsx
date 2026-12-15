"use client";

import { useEffect } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Alert, App, Button, Col, DatePicker, Drawer, Form, Input, InputNumber, Row, Select, Space,
  Switch,
} from "antd";
import { ReloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import apiClient from "@/services/api/client";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  createCoupon, generateCouponCode, updateCoupon,
  type CouponAudience, type CouponPayload, type CouponRow,
} from "../services/coupons-service";

const { RangePicker } = DatePicker;
const { TextArea } = Input;

interface City { id: number; name: string; stateId: number }
interface StateRow { id: number; name: string }
interface ServiceOpt { id: number; name: string }

interface FormValues {
  code: string;
  name: string;
  description?: string;
  discountType: "FLAT" | "PERCENTAGE";
  discountValue: number;
  maxDiscountAmount?: number | null;
  minCartAmount?: number | null;
  maxCartAmount?: number | null;
  stateIds?: number[];
  cityIds?: number[];
  serviceIds?: number[];
  audience: CouponAudience;
  minCompletedBookings?: number | null;
  usageLimitTotal?: number | null;
  usageLimitPerCustomer: number;
  isActive: boolean;
  isFeatured: boolean;
  range?: [dayjs.Dayjs, dayjs.Dayjs] | null;
}

/**
 * Create or edit a code.
 *
 * The form mirrors the rules the backend enforces rather than a superset of
 * them — every field here is one the payout actually reads, so an operator
 * cannot configure something that quietly does nothing.
 */
export function CouponFormDrawer({
  open,
  coupon,
  onClose,
  onSaved,
}: {
  open: boolean;
  coupon: CouponRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const discountType = Form.useWatch("discountType", form);
  const audience = Form.useWatch("audience", form);
  const pickedStates = Form.useWatch("stateIds", form) as number[] | undefined;

  const cities = useQuery({
    // A coupon can only be aimed at cities, states and services that are on.
    queryKey: ["geo-cities", "active"],
    queryFn: () => apiClient.get<{ data: City[] }>("/geography/cities", { params: { active: "true" } }).then((r) => r.data.data),
    staleTime: 5 * 60_000,
  });
  const states = useQuery({
    queryKey: ["geo-states", "active"],
    queryFn: () => apiClient.get<{ data: StateRow[] }>("/geography/states", { params: { active: "true" } }).then((r) => r.data.data),
    staleTime: 5 * 60_000,
  });
  const services = useQuery({
    queryKey: ["catalog-services-flat", "active"],
    queryFn: () =>
      apiClient
        .get<{ data: { services: ServiceOpt[] } }>("/catalog/services", { params: { limit: 500, active: "true" } })
        .then((r) => r.data.data.services),
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (!open) return;
    if (coupon) {
      form.setFieldsValue({
        code: coupon.code,
        name: coupon.name,
        description: coupon.description ?? undefined,
        discountType: coupon.discountType,
        discountValue: Number(coupon.discountValue),
        maxDiscountAmount:
          coupon.maxDiscountAmount == null ? null : Number(coupon.maxDiscountAmount),
        minCartAmount: coupon.minCartAmount == null ? null : Number(coupon.minCartAmount),
        maxCartAmount: coupon.maxCartAmount == null ? null : Number(coupon.maxCartAmount),
        stateIds: coupon.states.map((s) => s.state.id),
        cityIds: coupon.cities.map((c) => c.city.id),
        serviceIds: coupon.services.map((s) => s.service.id),
        audience: coupon.audience,
        minCompletedBookings: coupon.minCompletedBookings,
        usageLimitTotal: coupon.usageLimitTotal,
        usageLimitPerCustomer: coupon.usageLimitPerCustomer,
        isActive: coupon.isActive,
        isFeatured: coupon.isFeatured,
        range:
          coupon.startsAt && coupon.endsAt
            ? [dayjs(coupon.startsAt), dayjs(coupon.endsAt)]
            : null,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        discountType: "PERCENTAGE",
        audience: "ALL",
        usageLimitPerCustomer: 1,
        isActive: true,
        isFeatured: false,
      });
    }
  }, [open, coupon, form]);

  const save = useMutation({
    mutationFn: (values: FormValues) => {
      const payload: CouponPayload = {
        code: values.code.trim().toUpperCase(),
        name: values.name.trim(),
        title: values.name.trim(),
        description: values.description ?? null,
        discountType: values.discountType,
        discountValue: values.discountValue,
        // A cap only means anything on a percentage; sending one with a flat
        // amount would show a limit in the dashboard that never applies.
        maxDiscountAmount:
          values.discountType === "PERCENTAGE" ? (values.maxDiscountAmount ?? null) : null,
        minCartAmount: values.minCartAmount ?? null,
        maxCartAmount: values.maxCartAmount ?? null,
        stateIds: values.stateIds ?? [],
        cityIds: values.cityIds ?? [],
        serviceIds: values.serviceIds ?? [],
        audience: values.audience,
        minCompletedBookings:
          values.audience === "AFTER_N_BOOKINGS" ? (values.minCompletedBookings ?? 0) : null,
        usageLimitTotal: values.usageLimitTotal ?? null,
        usageLimitPerCustomer: values.usageLimitPerCustomer,
        isActive: values.isActive,
        isFeatured: values.isFeatured,
        startsAt: values.range?.[0]?.startOf("day").toISOString() ?? null,
        endsAt: values.range?.[1]?.endOf("day").toISOString() ?? null,
      };
      return coupon ? updateCoupon(coupon.id, payload) : createCoupon(payload);
    },
    onSuccess: () => {
      message.success(coupon ? "Code updated" : "Code created");
      onSaved();
    },
    onError: (error) =>
      message.error(getApiErrorMessage(error, "Could not save the code")),
  });

  const generate = useMutation({
    mutationFn: () => generateCouponCode(form.getFieldValue("code")?.slice(0, 6) ?? ""),
    onSuccess: (code) => form.setFieldValue("code", code),
    onError: (error) =>
      message.error(getApiErrorMessage(error, "Could not generate a code")),
  });

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={560}
      title={coupon ? `Edit ${coupon.code}` : "New promo code"}
      extra={
        <Space>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" loading={save.isPending} onClick={() => form.submit()}>
            Save
          </Button>
        </Space>
      }
    >
      <Form<FormValues> form={form} layout="vertical" onFinish={(v) => save.mutate(v)}>
        <Form.Item
          name="code"
          label="Code"
          rules={[{ required: true, message: "A code is required" }]}
          extra="Type your own, or generate one. Generated codes leave out characters people mistype."
        >
          <Input
            placeholder="DIWALI20"
            style={{ textTransform: "uppercase" }}
            addonAfter={
              <Button
                type="text"
                size="small"
                icon={<ReloadOutlined />}
                loading={generate.isPending}
                onClick={() => generate.mutate()}
              >
                Generate
              </Button>
            }
          />
        </Form.Item>

        <Form.Item
          name="name"
          label="Name"
          rules={[{ required: true, message: "A name is required" }]}
          extra="Shown to the customer when the code is applied."
        >
          <Input placeholder="20% off every service" />
        </Form.Item>

        <Form.Item name="description" label="Description">
          <TextArea rows={2} placeholder="Internal note or customer-facing detail" />
        </Form.Item>

        <Row gutter={12}>
          <Col span={8}>
            <Form.Item name="discountType" label="Type">
              <Select
                options={[
                  { value: "PERCENTAGE", label: "Percentage" },
                  { value: "FLAT", label: "Flat ₹" },
                ]}
              />
            </Form.Item>
          </Col>
          <Col span={8}>
            <Form.Item
              name="discountValue"
              label={discountType === "FLAT" ? "Amount (₹)" : "Percent"}
              rules={[{ required: true, message: "Required" }]}
            >
              <InputNumber min={1} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col span={8}>
            {discountType === "PERCENTAGE" && (
              <Form.Item name="maxDiscountAmount" label="Max discount (₹)">
                <InputNumber min={0} style={{ width: "100%" }} />
              </Form.Item>
            )}
          </Col>
        </Row>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item
              name="minCartAmount"
              label="Minimum cart (₹)"
              extra="Leave empty for no minimum."
            >
              <InputNumber min={0} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="maxCartAmount"
              label="Maximum cart (₹)"
              extra="Leave empty for no maximum. The code works only for carts up to this value."
              dependencies={["minCartAmount"]}
              rules={[
                ({ getFieldValue }) => ({
                  validator(_, value: number | null | undefined) {
                    const min = getFieldValue("minCartAmount") as number | null | undefined;
                    if (value == null || min == null || value >= min) return Promise.resolve();
                    return Promise.reject(new Error("Must be at least the minimum cart"));
                  },
                }),
              ]}
            >
              <InputNumber min={0} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="stateIds" label="States" extra="Empty means every state.">
              <Select
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="All states"
                options={(states.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
                onChange={(next: number[]) => {
                  // Cities of a state taken off the list go with it.
                  if (!next.length) return;
                  const byId = new Map((cities.data ?? []).map((c) => [c.id, c.stateId]));
                  const kept = ((form.getFieldValue("cityIds") as number[] | undefined) ?? []).filter((id) =>
                    next.includes(byId.get(id) ?? -1),
                  );
                  form.setFieldValue("cityIds", kept);
                }}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="cityIds"
              label="Cities"
              extra="Empty means every city of the states picked. Pick cities to run only there; a state with none of its cities picked runs across the whole state."
            >
              <Select
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder={pickedStates?.length ? "All cities of these states" : "All cities"}
                options={(cities.data ?? [])
                  .filter((c) => !pickedStates?.length || pickedStates.includes(c.stateId))
                  .map((c) => ({ value: c.id, label: c.name }))}
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="serviceIds"
          label="Services"
          extra="Empty means every service. The discount applies to the whole cart when one of these is in it."
        >
          <Select
            mode="multiple"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="All services"
            options={(services.data ?? []).map((s) => ({ value: s.id, label: s.name }))}
          />
        </Form.Item>

        <Form.Item name="range" label="Runs between" extra="Leave empty to run indefinitely.">
          <RangePicker style={{ width: "100%" }} />
        </Form.Item>

        <Form.Item name="audience" label="Who can use it">
          <Select
            options={[
              { value: "ALL", label: "Everyone" },
              { value: "FIRST_TIME", label: "First-time customers only" },
              { value: "AFTER_N_BOOKINGS", label: "After a number of bookings" },
            ]}
          />
        </Form.Item>

        {audience === "AFTER_N_BOOKINGS" && (
          <Form.Item
            name="minCompletedBookings"
            label="Completed bookings required"
            rules={[{ required: true, message: "Required" }]}
            extra="Counted over completed bookings, so cancellations cannot be used to reach it."
          >
            <InputNumber min={1} style={{ width: "100%" }} />
          </Form.Item>
        )}

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item
              name="usageLimitTotal"
              label="Total uses"
              extra="Empty means unlimited."
            >
              <InputNumber min={1} style={{ width: "100%" }} placeholder="Unlimited" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="usageLimitPerCustomer"
              label="Uses per customer"
              rules={[{ required: true, message: "Required" }]}
            >
              <InputNumber min={1} style={{ width: "100%" }} />
            </Form.Item>
          </Col>
        </Row>

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Both limits are enforced by the database"
          description="Two checkouts racing for the last use cannot both take it, and a cancelled booking hands its use back to the customer and to the campaign."
        />

        <Space size={32}>
          <Form.Item name="isActive" label="Active" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item
            name="isFeatured"
            label="Show in app"
            valuePropName="checked"
            tooltip="Featured codes can be surfaced to customers rather than only working when typed."
          >
            <Switch />
          </Form.Item>
        </Space>
      </Form>
    </Drawer>
  );
}
