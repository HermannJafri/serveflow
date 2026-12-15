"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Alert, Button, DatePicker, Drawer, Form, Input, InputNumber, Select, Space,
  Typography,
} from "antd";
import { MinusCircleOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import apiClient from "@/services/api/client";
import { settleBooking } from "../services/bookings-service";
import { listCustomers, getCustomer } from "@/features/customers/services/customers-service";
import { listHeroes } from "@/features/heroes/services/heroes-service";
import type { SettleBookingPayload } from "../types";
import type { CustomerListItem } from "@/features/customers/types";
import { PinnedLocationField } from "./pinned-location-field";

const { Text } = Typography;
const { Option } = Select;

interface Props {
  open: boolean;
  onClose: () => void;
}

interface ServiceOpt {
  id: number;
  name: string;
  categoryId: number;
  price?: string | number | null;
  /** How the catalogue taxes this service — the basis for the GST suggestion. */
  taxMode?: string | null;
  taxValue?: string | number | null;
}

interface AddressLike {
  addressLine1: string;
  addressLine2?: string | null;
  city: { name: string };
  pincode?: string | null;
}

function formatAddress(a: AddressLike): string {
  const parts = [a.addressLine1, a.addressLine2, a.city.name].filter(Boolean);
  const line = parts.join(", ");
  return a.pincode ? `${line} - ${a.pincode}` : line;
}

const money = (value: number) => Math.round(value * 100) / 100;

/**
 * Writing down a job the office took on the phone.
 *
 * It reads like New Booking on purpose — the same customer search, the same
 * address, the same lines of service — because it is the same information, and
 * an operator switching between the two should not have to learn a second form.
 * Where it differs, it differs because the work has already happened:
 *
 *   - the times are typed, not picked from a slot grid: the day is gone and its
 *     availability with it
 *   - the hero is the one who *did* the job, recorded rather than dispatched
 *   - the outcome, the money and the GST are stated, not quoted
 *
 * Nothing here dispatches, reserves capacity or asks anyone for money. The
 * banner at the top says so, because an operator who believes otherwise will
 * sit waiting for a hero to be offered a job that finished last week.
 */
export function SettleBookingDrawer({ open, onClose }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  const [selectedCustomerId, setSelectedCustomerId] = useState<number | undefined>();
  const [customerSearch, setCustomerSearch] = useState("");

  const { data: customerResults } = useQuery({
    queryKey: ["customers-search", customerSearch],
    queryFn: () => listCustomers({ search: customerSearch, limit: 20 }),
    enabled: open && customerSearch.trim().length >= 2,
  });

  const { data: selectedCustomer } = useQuery({
    queryKey: ["customer", selectedCustomerId],
    queryFn: () => getCustomer(selectedCustomerId!),
    enabled: !!selectedCustomerId,
  });

  const { data: services = [] } = useQuery<ServiceOpt[]>({
    queryKey: ["all-services", "active"],
    queryFn: () =>
      apiClient
        .get<{ data: { services: ServiceOpt[] } }>("/catalog/services", {
          params: { limit: 500, active: "true" },
        })
        .then((r) => r.data.data.services),
    enabled: open,
  });

  const { data: cities = [] } = useQuery<{ id: number; name: string }[]>({
    queryKey: ["cities-all", "active"],
    queryFn: () =>
      apiClient
        .get<{ data: { id: number; name: string }[] }>("/geography/cities", { params: { active: "true" } })
        .then((r) => r.data.data),
    enabled: open,
  });

  // Every active hero of the job's city, not the ones dispatch would have
  // offered this job to: the office already sent somebody, and who they sent
  // is the fact being recorded. Filtering by eligibility would hide the right
  // answer; the city does not, and a Lucknow job listed every city's heroes.
  // With no city chosen yet, every city's.
  const watchedCityId = Form.useWatch<number | undefined>("cityId", form);
  const { data: heroResult } = useQuery({
    queryKey: ["heroes-for-settlement", watchedCityId ?? null],
    queryFn: () => listHeroes({ isActive: "true", limit: 500, cityId: watchedCityId }),
    enabled: open,
  });
  const heroes = heroResult?.heroes ?? [];
  // A hero picked before the city changed may not work there.
  useEffect(() => {
    const picked = form.getFieldValue("assignedHeroId") as number | undefined;
    if (heroResult && picked != null && !heroResult.heroes.some((h) => h.id === picked)) {
      form.setFieldValue("assignedHeroId", undefined);
    }
  }, [heroResult, form]);

  const watchedStatus = Form.useWatch<"COMPLETED" | "CANCELLED" | undefined>("status", form);
  const watchedPaymentStatus = Form.useWatch<string | undefined>("paymentStatus", form);
  const watchedItems = Form.useWatch<Array<{ serviceId?: number; quantity?: number; unitPrice?: number }> | undefined>("items", form);
  const watchedDiscount = Form.useWatch<number | undefined>("discountTotal", form);
  const watchedTax = Form.useWatch<number | undefined>("taxTotal", form);
  const watchedLongitude = Form.useWatch<number | undefined>("longitude", form);

  const subtotal = useMemo(
    () =>
      money(
        (watchedItems ?? []).reduce(
          (sum, item) => sum + (Number(item?.unitPrice) || 0) * (Number(item?.quantity) || 1),
          0,
        ),
      ),
    [watchedItems],
  );
  const payableTotal = money(subtotal - (Number(watchedDiscount) || 0) + (Number(watchedTax) || 0));

  /**
   * GST the catalogue would have charged for these lines.
   *
   * Offered, never imposed. An offline job is often billed at a figure agreed
   * on the doorstep, and the operator is recording what was actually taken —
   * so the suggestion is one button away and the field stays theirs.
   */
  const suggestedTax = useMemo(
    () =>
      money(
        (watchedItems ?? []).reduce((sum, item) => {
          const service = services.find((s) => s.id === item?.serviceId);
          if (!service) return sum;
          const line = (Number(item?.unitPrice) || 0) * (Number(item?.quantity) || 1);
          const value = Number(service.taxValue) || 0;
          if (value <= 0) return sum;
          if (service.taxMode === "PERCENTAGE") return sum + (line * value) / 100;
          if (service.taxMode === "FIXED") return sum + value * (Number(item?.quantity) || 1);
          return sum;
        }, 0),
      ),
    [watchedItems, services],
  );

  useEffect(() => {
    if (!selectedCustomer) return;
    form.setFieldsValue({
      customerName: selectedCustomer.name ?? "",
      customerPhone: selectedCustomer.phone,
      customerAltPhone: selectedCustomer.alternatePhone,
      customerEmail: selectedCustomer.email,
    });
    const defaultAddr =
      selectedCustomer.addresses.find((a) => a.isDefault && a.isActive) ??
      selectedCustomer.addresses.find((a) => a.isActive);
    if (defaultAddr) {
      form.setFieldsValue({
        customerAddressId: defaultAddr.id,
        serviceAddress: formatAddress(defaultAddr),
        cityId: defaultAddr.city.id,
        latitude: Number(defaultAddr.latitude),
        longitude: Number(defaultAddr.longitude),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomer]);

  const settleMutation = useMutation({
    mutationFn: settleBooking,
    onSuccess: (booking) => {
      void message.success(`Settled as ${booking.bookingNo}`);
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["booking-stats"] });
      onClose();
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      void message.error(msg ?? "Could not settle this booking");
    },
  });

  const onFinish = (raw: Record<string, unknown>) => {
    const rows = (raw["items"] ?? []) as Array<{
      serviceId?: number; name?: string; quantity?: number; unitPrice?: number;
    }>;
    const items = rows
      .filter((it) => it && it.unitPrice != null)
      .map((it) => ({
        serviceId: it.serviceId,
        name: it.name ?? services.find((s) => s.id === it.serviceId)?.name ?? "Service",
        quantity: it.quantity ?? 1,
        unitPrice: Number(it.unitPrice),
        totalAmount: money(Number(it.unitPrice) * (it.quantity ?? 1)),
      }));

    const status = raw["status"] as "COMPLETED" | "CANCELLED";
    const completedOn = raw["completedAt"] as string | undefined;

    const payload: SettleBookingPayload = {
      customerId: selectedCustomerId,
      customerAddressId: raw["customerAddressId"] as number | undefined,
      cityId: raw["cityId"] as number,
      customerName: raw["customerName"] as string,
      customerPhone: raw["customerPhone"] as string,
      customerAltPhone: (raw["customerAltPhone"] as string) || undefined,
      customerEmail: (raw["customerEmail"] as string) || undefined,
      serviceAddress: raw["serviceAddress"] as string,
      latitude: raw["latitude"] as number | undefined,
      longitude: raw["longitude"] as number | undefined,
      scheduledDate: dayjs(raw["scheduledDate"] as string).format("YYYY-MM-DD"),
      scheduledFromTime: (raw["scheduledFromTime"] as string) || undefined,
      scheduledToTime: (raw["scheduledToTime"] as string) || undefined,
      completedAt:
        status === "COMPLETED" && completedOn
          ? dayjs(completedOn).toISOString()
          : undefined,
      assignedHeroId: status === "COMPLETED" ? (raw["assignedHeroId"] as number) : undefined,
      status,
      paymentStatus: raw["paymentStatus"] as SettleBookingPayload["paymentStatus"],
      paymentMethod: (raw["paymentMethod"] as string) || undefined,
      items,
      subtotal,
      discountTotal: Number(raw["discountTotal"]) || 0,
      taxTotal: Number(raw["taxTotal"]) || 0,
      payableTotal,
      customerNotes: (raw["customerNotes"] as string) || undefined,
      adminNotes: (raw["adminNotes"] as string) || undefined,
    };
    settleMutation.mutate(payload);
  };

  const handleServicePick = (rowName: number, serviceId: number) => {
    const svc = services.find((s) => s.id === serviceId);
    if (!svc) return;
    const items = (form.getFieldValue("items") ?? []) as Array<Record<string, unknown>>;
    if (items[rowName]) {
      items[rowName]["serviceId"] = svc.id;
      items[rowName]["name"] = svc.name;
      items[rowName]["unitPrice"] = svc.price ? Number(svc.price) : 0;
      if (!items[rowName]["quantity"]) items[rowName]["quantity"] = 1;
      form.setFieldsValue({ items });
    }
  };

  return (
    <Drawer
      rootClassName="booking-settlement"
      title="Settle an offline booking"
      open={open}
      onClose={onClose}
      // Clearing belongs to the close, not to a render reacting to it.
      afterOpenChange={(isOpen) => {
        if (isOpen) return;
        form.resetFields();
        setSelectedCustomerId(undefined);
        setCustomerSearch("");
      }}
      forceRender
      styles={{ wrapper: { width: "720px" } }}
      extra={
        <Space>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="primary"
            loading={settleMutation.isPending}
            onClick={() => form.submit()}
          >
            Save settlement
          </Button>
        </Space>
      }
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="This records a job that already happened"
        description="No hero is offered the job, no capacity is held and nobody is asked to pay. Use New Booking for work still to be done."
      />

      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        initialValues={{
          status: "COMPLETED",
          paymentStatus: "PAID",
          paymentMethod: "CASH",
          discountTotal: 0,
          taxTotal: 0,
          items: [{ quantity: 1 }],
        }}
      >
        <Text strong>Customer</Text>
        <Form.Item
          label="Search customer (by name or phone)"
          help="Optional. A job taken on the phone from somebody with no account can be settled on the name and number alone."
          style={{ marginTop: 8 }}
        >
          <Select
            showSearch
            allowClear
            placeholder="Type at least 2 characters"
            filterOption={false}
            onSearch={setCustomerSearch}
            onChange={(value?: number) => setSelectedCustomerId(value)}
            value={selectedCustomerId}
            notFoundContent={customerSearch.length < 2 ? "Keep typing…" : "No match"}
          >
            {(customerResults?.customers ?? []).map((c: CustomerListItem) => (
              <Option key={c.id} value={c.id}>
                {c.name} · {c.phone}
              </Option>
            ))}
          </Select>
        </Form.Item>

        {(selectedCustomer?.addresses ?? []).filter((a) => a.isActive).length > 0 && (
          <Form.Item name="customerAddressId" label="Use saved address">
            <Select
              allowClear
              placeholder="Pick one of their addresses"
              onChange={(addressId?: number) => {
                const addr = selectedCustomer?.addresses.find((a) => a.id === addressId);
                if (!addr) return;
                form.setFieldsValue({
                  serviceAddress: formatAddress(addr),
                  cityId: addr.city.id,
                  latitude: Number(addr.latitude),
                  longitude: Number(addr.longitude),
                });
              }}
            >
              {(selectedCustomer?.addresses ?? [])
                .filter((a) => a.isActive)
                .map((a) => (
                  <Option key={a.id} value={a.id}>
                    {formatAddress(a)}
                  </Option>
                ))}
            </Select>
          </Form.Item>
        )}

        <Space style={{ width: "100%" }} size={12}>
          <Form.Item name="customerName" label="Customer name" rules={[{ required: true }]}>
            <Input placeholder="Name" />
          </Form.Item>
          <Form.Item
            name="customerPhone"
            label="Phone"
            rules={[
              { required: true, message: "Required" },
              { pattern: /^\d{10}$/, message: "10 digits" },
            ]}
          >
            <Input placeholder="10-digit number" />
          </Form.Item>
          <Form.Item name="customerAltPhone" label="Alt. phone">
            <Input placeholder="Optional" />
          </Form.Item>
        </Space>

        <Form.Item name="customerEmail" label="Email">
          <Input placeholder="Optional" />
        </Form.Item>

        <Form.Item
          name="serviceAddress"
          label="Service address"
          rules={[{ required: true, message: "Required" }]}
        >
          <Input.TextArea rows={2} placeholder="Where the work was done" />
        </Form.Item>

        <Form.Item name="cityId" label="City" rules={[{ required: true, message: "Required" }]}>
          <Select placeholder="Pick the city" showSearch optionFilterProp="children">
            {cities.map((c) => (
              <Option key={c.id} value={c.id}>{c.name}</Option>
            ))}
          </Select>
        </Form.Item>

        {/* Welcome but not demanded, unlike New Booking. There the pin is what
            the hero's arrival is geofenced against; here the hero came and went
            days ago, so a settlement without one is a fact recorded slightly
            less precisely, not a booking nobody can start. */}
        <Form.Item name="longitude" hidden><InputNumber /></Form.Item>
        <Form.Item name="latitude" label="Customer location coordinates (optional)">
          <PinnedLocationField
            longitude={watchedLongitude}
            onPicked={({ longitude, address }) => {
              form.setFieldsValue({ longitude });
              if (address && !form.getFieldValue("serviceAddress")) {
                form.setFieldsValue({ serviceAddress: address });
              }
            }}
          />
        </Form.Item>

        <Text strong>When the work happened</Text>
        <Space style={{ width: "100%", marginTop: 8 }} size={12} align="start">
          <Form.Item
            name="scheduledDate"
            label="Date"
            rules={[{ required: true, message: "Required" }]}
          >
            <DatePicker
              style={{ width: 170 }}
              // Today counts: the office settles the evening's jobs the same day.
              disabledDate={(d) => d.isAfter(dayjs(), "day")}
            />
          </Form.Item>
          <Form.Item
            name="scheduledFromTime"
            label="From"
            help="Typed, not picked"
            rules={[{ pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: "HH:MM" }]}
          >
            <Input placeholder="10:00" style={{ width: 110 }} />
          </Form.Item>
          <Form.Item
            name="scheduledToTime"
            label="To"
            rules={[{ pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: "HH:MM" }]}
          >
            <Input placeholder="11:00" style={{ width: 110 }} />
          </Form.Item>
        </Space>

        <Text strong>What happened</Text>
        <Space style={{ width: "100%", marginTop: 8 }} size={12} align="start">
          <Form.Item name="status" label="Outcome" rules={[{ required: true }]}>
            <Select style={{ width: 180 }}>
              <Option value="COMPLETED">Completed</Option>
              <Option value="CANCELLED">Cancelled</Option>
            </Select>
          </Form.Item>
          {watchedStatus === "COMPLETED" && (
            <>
              <Form.Item
                name="assignedHeroId"
                label="Hero who did the job"
                rules={[{ required: true, message: "Required" }]}
              >
                <Select
                  showSearch
                  optionFilterProp="children"
                  placeholder={watchedCityId ? "Pick the hero" : "Pick the hero (choose the city to narrow)"}
                  notFoundContent={watchedCityId ? "No active hero in this city" : undefined}
                  style={{ width: 230 }}
                >
                  {heroes.map((h) => (
                    <Option key={h.id} value={h.id}>
                      {h.name} · {h.phone}
                    </Option>
                  ))}
                </Select>
              </Form.Item>
              <Form.Item
                name="completedAt"
                label="Finished at"
                rules={[{ required: true, message: "Required" }]}
              >
                <DatePicker
                  showTime={{ format: "HH:mm" }}
                  format="DD MMM YYYY HH:mm"
                  style={{ width: 210 }}
                  disabledDate={(d) => d.isAfter(dayjs(), "day")}
                />
              </Form.Item>
            </>
          )}
        </Space>

        <Text strong>Services</Text>
        <Form.List name="items">
          {(fields, { add, remove }) => (
            <>
              {fields.map(({ key, name, ...rest }) => (
                <Space key={key} align="baseline" style={{ display: "flex", marginTop: 8 }}>
                  <Form.Item {...rest} name={[name, "serviceId"]} noStyle>
                    <Select
                      showSearch
                      optionFilterProp="children"
                      placeholder="Service"
                      style={{ width: 280 }}
                      onChange={(id: number) => handleServicePick(name, id)}
                    >
                      {services.map((s) => (
                        <Option key={s.id} value={s.id}>{s.name}</Option>
                      ))}
                    </Select>
                  </Form.Item>
                  <Form.Item {...rest} name={[name, "quantity"]} noStyle initialValue={1}>
                    <InputNumber min={1} style={{ width: 80 }} placeholder="Qty" />
                  </Form.Item>
                  <Form.Item
                    {...rest}
                    name={[name, "unitPrice"]}
                    noStyle
                    rules={[{ required: true, message: "Price" }]}
                  >
                    <InputNumber min={0} style={{ width: 130 }} placeholder="Unit price" prefix="₹" />
                  </Form.Item>
                  <Form.Item {...rest} name={[name, "name"]} noStyle hidden><Input /></Form.Item>
                  {fields.length > 1 && (
                    <MinusCircleOutlined onClick={() => remove(name)} />
                  )}
                </Space>
              ))}
              <Button
                type="dashed"
                icon={<PlusOutlined />}
                onClick={() => add({ quantity: 1 })}
                style={{ marginTop: 10, width: "100%" }}
              >
                Add a service
              </Button>
            </>
          )}
        </Form.List>

        <Text strong style={{ display: "block", marginTop: 20 }}>Money</Text>
        <Space style={{ width: "100%", marginTop: 8 }} size={12} align="start">
          <Form.Item label="Subtotal" help="From the lines above">
            <InputNumber value={subtotal} disabled style={{ width: 130 }} prefix="₹" />
          </Form.Item>
          <Form.Item name="discountTotal" label="Discount">
            <InputNumber min={0} style={{ width: 130 }} prefix="₹" />
          </Form.Item>
          <Form.Item
            name="taxTotal"
            label="GST"
            help={
              suggestedTax > 0 ? (
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: "auto" }}
                  onClick={() => form.setFieldsValue({ taxTotal: suggestedTax })}
                >
                  Use catalogue GST (₹{suggestedTax.toFixed(2)})
                </Button>
              ) : (
                "What was actually charged"
              )
            }
          >
            <InputNumber min={0} style={{ width: 130 }} prefix="₹" />
          </Form.Item>
          <Form.Item label="Total">
            <InputNumber value={payableTotal} disabled style={{ width: 130 }} prefix="₹" />
          </Form.Item>
        </Space>

        <Space style={{ width: "100%" }} size={12} align="start">
          <Form.Item name="paymentStatus" label="Payment" rules={[{ required: true }]}>
            <Select style={{ width: 170 }}>
              <Option value="PAID">Paid</Option>
              <Option value="UNPAID">Not paid</Option>
              <Option value="REFUNDED">Refunded</Option>
            </Select>
          </Form.Item>
          <Form.Item
            name="paymentMethod"
            label="How"
            help="Home's cash and online split is built from this"
            rules={[
              {
                required: watchedPaymentStatus === "PAID",
                message: "Required when it was paid",
              },
            ]}
          >
            <Select style={{ width: 190 }} allowClear>
              <Option value="CASH">Cash</Option>
              <Option value="ONLINE">Online</Option>
              <Option value="UPI">UPI</Option>
              <Option value="CARD">Card</Option>
            </Select>
          </Form.Item>
        </Space>

        <Form.Item name="customerNotes" label="Customer notes">
          <Input.TextArea rows={2} placeholder="Anything the customer said" />
        </Form.Item>
        <Form.Item
          name="adminNotes"
          label="Why this is being settled"
          help="Kept on the booking and in its history, so the entry can be explained later."
        >
          <Input.TextArea rows={2} placeholder="e.g. Taken on the office phone on 15 Sep, hero sent by hand" />
        </Form.Item>
      </Form>
    </Drawer>
  );
}
