"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Col,
  DatePicker,
  Divider,
  Drawer,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Typography,
} from "antd";
import dayjs, { type Dayjs } from "dayjs";
import {
  rescheduleBooking,
  updateBooking,
  type UpdateBookingPayload,
} from "../services/bookings-service";
import { ServiceSlotGrid, bookingSlotLines, type ServiceSlot } from "./service-slot-grid";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { formatTime12h } from "@/lib/utils/format-time";
import { normalisePhone } from "@/lib/utils/phone";
import type { Booking } from "../types";

const { Text } = Typography;

interface Props {
  booking: Booking;
  open: boolean;
  onClose: () => void;
}

/**
 * Statuses where the bill is closed.
 *
 * The same list the server keeps in booking-edit-guard.ts. Mirrored here so the
 * money fields arrive already disabled with the reason on them, rather than an
 * operator typing a new price, saving, and being told no.
 */
const SETTLED = ["COMPLETED", "CANCELLED", "REFUNDED", "LEGACY_ARCHIVED"];

const PAYMENT_METHODS = ["CASH", "UPI", "CARD", "ONLINE", "BANK_TRANSFER"];

/** A time of day as the booking stores it: 24-hour HH:MM. */
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const num = (value: string | undefined) => (value == null ? 0 : Number(value));

/**
 * A map pin typed or pasted by a person: "25.614998, 85.095621", or a Google
 * Maps link with the coordinates in it (…/@25.61,85.09,17z or ?q=25.61,85.09).
 * Null when it holds no usable point.
 */
export function parsePin(text: string): { latitude: number; longitude: number } | null {
  const match = text.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (!match) return null;
  const latitude = Number(match[1]);
  const longitude = Number(match[2]);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

const pinText = (latitude?: string | number | null, longitude?: string | number | null) =>
  latitude == null || longitude == null || latitude === "" || longitude === ""
    ? ""
    : `${Number(latitude).toFixed(6)}, ${Number(longitude).toFixed(6)}`;

/** A blank field means "clear it", which is null on the wire — "" would write an empty string. */
const orNull = (value: unknown) => {
  const text = typeof value === "string" ? value.trim() : value;
  return text === "" || text === undefined ? null : (text as string);
};

/**
 * Correcting a booking that already exists.
 *
 * Deliberately not a second Create form. Three kinds of field behave
 * differently here and the drawer is built around that:
 *
 * - **When it happens** is on this form, but it is not a field like the
 *   others. Moving a booking has to move the assigned hero, the day's
 *   capacity and the customer's notice with it, and the update endpoint
 *   refuses the time fields outright for exactly that reason. So the date and
 *   slot here save through Reschedule — the same call, the same history
 *   entry, the same grid support reads down the phone — while everything else
 *   goes the ordinary way. Operators were being sent to a second screen for
 *   the commonest correction of all.
 * - **What it costs** is editable only while the job is still in play. Once it
 *   is completed or cancelled the figure has been billed and reported.
 * - **Who and where** stays editable always — a misspelt name or a wrong flat
 *   number on a finished job is exactly the thing support needs to fix.
 *
 * The booking's version travels with the save, so two people editing the same
 * row do not silently overwrite each other; the loser is told to reload. The
 * fields are written before any move for the same reason: a reschedule bumps
 * the version, and doing it first would make this form's own save the loser.
 */
export function EditBookingDrawer({ booking, open, onClose }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();

  const settled = SETTLED.includes(booking.status);
  const paid = booking.paidTotal ?? 0;

  const originalDate = booking.scheduledDate ? dayjs(booking.scheduledDate).format("YYYY-MM-DD") : null;
  const [date, setDate] = useState<Dayjs | null>(
    booking.scheduledDate ? dayjs(booking.scheduledDate) : null,
  );
  const [slot, setSlot] = useState<ServiceSlot | undefined>();
  const [moveReason, setMoveReason] = useState("");
  // The hours typed instead of picked. The grid offers only what the customer
  // app would sell for this service today, so a booking whose service is off
  // sale, or a day whose slots have passed, showed "No slots for this day" and
  // left a booking with no time no way to get one.
  const [byHand, setByHand] = useState(false);
  const [handFrom, setHandFrom] = useState(booking.scheduledFromTime ?? "");
  const [handTo, setHandTo] = useState(booking.scheduledToTime ?? "");
  const handValid = HHMM.test(handFrom) && HHMM.test(handTo) && handTo > handFrom;
  const chosen: { time: string; endTime: string } | undefined = byHand
    ? (handValid ? { time: handFrom, endTime: handTo } : undefined)
    : slot;

  // A booking with a date and no hours is the case the assign screen refuses
  // outright — "no time slot, so a hero cannot be assigned to it yet". Setting
  // the hours is a move like any other, so the section opens ready for it.
  const hasNoTimes = !booking.scheduledFromTime || !booking.scheduledToTime;

  // Only when the booking would actually land somewhere else.
  //
  // Any picked slot used to count as a move, so saving an edit re-ran
  // Reschedule with the times the booking already had. That is not harmless:
  // rescheduling a booking a hero has accepted puts it back in the pool and
  // broadcasts it again. JB-20260917-732256 went round that loop four times in
  // twenty minutes — "Moved to 11:00" from 11:00, offered, claimed, accepted,
  // edited, offered again — while the hero wondered where their job kept going.
  const dateChanged = date != null && date.format("YYYY-MM-DD") !== originalDate;
  const timeChanged =
    chosen != null &&
    (chosen.time !== booking.scheduledFromTime || chosen.endTime !== booking.scheduledToTime);
  const movesBooking = !settled && date != null && (dateChanged || timeChanged);

  const mutation = useMutation({
    mutationFn: async (payload: UpdateBookingPayload) => {
      // Fields first. The version on this payload is the one the form opened
      // with, and a reschedule increments it — moving first would make this
      // save collide with our own move.
      await updateBooking(booking.id, payload);
      if (movesBooking) {
        await rescheduleBooking(booking.id, {
          scheduledDate: date!.format("YYYY-MM-DD"),
          // No timeSlotId: the grid's slots come from the customer endpoint
          // and have no catalogue row behind them. The hours are what the
          // booking keeps and what scheduled dispatch reads.
          scheduledFromTime: chosen?.time,
          scheduledToTime: chosen?.endTime,
          reason: moveReason.trim() || undefined,
        });
      }
    },
    onSuccess: () => {
      void message.success(movesBooking ? "Booking updated and moved" : "Booking updated");
      void queryClient.invalidateQueries({ queryKey: ["booking", booking.id] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["slot-availability"] });
      onClose();
    },
    onError: (err: unknown) => {
      void message.error(getApiErrorMessage(err, "Could not save this booking"));
    },
  });

  const handleFinish = (values: Record<string, unknown>) => {
    if (byHand && !handValid) {
      void message.error("Enter the start and end time as HH:MM, with the end after the start");
      return;
    }
    const payload: UpdateBookingPayload = {
      customerName: String(values["customerName"] ?? "").trim(),
      customerPhone: String(values["customerPhone"] ?? "").trim(),
      customerAltPhone: orNull(values["customerAltPhone"]),
      customerEmail: orNull(values["customerEmail"]),
      serviceAddress: String(values["serviceAddress"] ?? "").trim(),
      customerNotes: orNull(values["customerNotes"]),
      adminNotes: orNull(values["adminNotes"]),
      // The copy this form was opened on. The server compares it and refuses a
      // write that would land on top of somebody else's.
      version: booking.version,
    };

    // Sent only when they can be, so a settled booking's save carries no money
    // at all rather than re-sending the figures it already holds — which the
    // server would read as an attempt to re-price it and refuse.
    // The pin only when it actually moved, so an unrelated edit does not
    // rewrite it with the rounded copy shown in the field.
    const pin = parsePin(String(values["pin"] ?? ""));
    if (pin && String(values["pin"] ?? "").trim() !== pinText(booking.latitude, booking.longitude)) {
      payload.latitude = pin.latitude;
      payload.longitude = pin.longitude;
    }

    if (!settled) {
      payload.subtotal = Number(values["subtotal"] ?? 0);
      payload.discountTotal = Number(values["discountTotal"] ?? 0);
      payload.taxTotal = Number(values["taxTotal"] ?? 0);
      payload.payableTotal = Number(values["payableTotal"] ?? 0);
      payload.couponCode = orNull(values["couponCode"]);
      const method = values["paymentMethod"];
      if (method) payload.paymentMethod = String(method);
    }

    mutation.mutate(payload);
  };

  return (
    <Drawer
      title={`Edit booking · ${booking.bookingNo}`}
      open={open}
      onClose={onClose}
      styles={{ wrapper: { width: "640px" } }}
      extra={
        <Space>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="primary"
            loading={mutation.isPending}
            onClick={() => form.submit()}
          >
            Save changes
          </Button>
        </Space>
      }
    >
      {settled && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={`This booking is ${booking.status.toLowerCase().replace(/_/g, " ")}`}
          description="Its price can no longer be changed — that figure has been billed and reported. Contact details, address and notes are still editable."
        />
      )}

      <Form
        form={form}
        layout="vertical"
        initialValues={{
          customerName: booking.customerName,
          customerPhone: booking.customerPhone,
          customerAltPhone: booking.customerAltPhone,
          customerEmail: booking.customerEmail,
          serviceAddress: booking.serviceAddress,
          pin: pinText(booking.latitude, booking.longitude),
          subtotal: num(booking.subtotal),
          discountTotal: num(booking.discountTotal),
          taxTotal: num(booking.taxTotal),
          payableTotal: num(booking.payableTotal),
          couponCode: booking.couponCode,
          paymentMethod: booking.paymentMethod,
          customerNotes: booking.customerNotes,
          adminNotes: booking.adminNotes,
        }}
        onFinish={handleFinish}
      >
        <Divider titlePlacement="start" plain style={{ marginTop: 0 }}>When</Divider>

        {settled ? (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="This booking can no longer be moved"
            description={
              booking.scheduledDate
                ? `It stays on ${dayjs(booking.scheduledDate).format("DD MMM YYYY")}${
                    booking.scheduledFromTime ? ` · ${formatTime12h(booking.scheduledFromTime)}` : ""
                  }.`
                : undefined
            }
          />
        ) : (
          <>
            {hasNoTimes && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                message="This booking has no time slot"
                description="A hero cannot be assigned until it has one. Pick a slot below, or set the time by hand, and save."
              />
            )}

            <Row gutter={12}>
              <Col span={12}>
                <Form.Item label="Date" style={{ marginBottom: 12 }}>
                  <DatePicker
                    style={{ width: "100%" }}
                    value={date}
                    onChange={(value) => { setDate(value); setSlot(undefined); }}
                    disabledDate={(d) => d.isBefore(dayjs(), "day")}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  label="Currently"
                  style={{ marginBottom: 12 }}
                >
                  <Input
                    disabled
                    value={
                      booking.scheduledDate
                        ? `${dayjs(booking.scheduledDate).format("DD MMM YYYY")}${
                            booking.scheduledFromTime
                              ? ` · ${formatTime12h(booking.scheduledFromTime)}`
                              : " · no time set"
                          }`
                        : "Unscheduled"
                    }
                  />
                </Form.Item>
              </Col>
            </Row>

            {/* Re-asked per date on purpose: a slot free on Tuesday can be full
                on Wednesday, so the grid reloads whenever the date changes. */}
            {byHand ? (
              <Row gutter={12}>
                <Col span={12}>
                  <Form.Item
                    label="Start time"
                    style={{ marginBottom: 8 }}
                    validateStatus={handFrom && !HHMM.test(handFrom) ? "error" : undefined}
                  >
                    <Input value={handFrom} onChange={(e) => setHandFrom(e.target.value.trim())} placeholder="10:00" />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item
                    label="End time"
                    style={{ marginBottom: 8 }}
                    validateStatus={handTo && (!HHMM.test(handTo) || (HHMM.test(handFrom) && handTo <= handFrom)) ? "error" : undefined}
                    help={handTo && HHMM.test(handFrom) && HHMM.test(handTo) && handTo <= handFrom ? "Must be after the start" : undefined}
                  >
                    <Input value={handTo} onChange={(e) => setHandTo(e.target.value.trim())} placeholder="11:00" />
                  </Form.Item>
                </Col>
              </Row>
            ) : (
              <ServiceSlotGrid
                cityId={booking.city?.id ?? 0}
                date={date ? date.format("YYYY-MM-DD") : undefined}
                {...bookingSlotLines(booking.items)}
                latitude={booking.latitude ? Number(booking.latitude) : undefined}
                longitude={booking.longitude ? Number(booking.longitude) : undefined}
                value={slot}
                onChange={setSlot}
              />
            )}
            <Button
              type="link"
              size="small"
              style={{ padding: 0, marginBottom: 12 }}
              onClick={() => { setByHand(!byHand); setSlot(undefined); }}
            >
              {byHand ? "Pick from the slots instead" : "No suitable slot? Set the time by hand"}
            </Button>

            {movesBooking && (
              <Form.Item
                label="Why it is moving"
                extra="Kept on the booking's history, and this is a move — the hero and the customer are told."
              >
                <Input.TextArea
                  rows={2}
                  value={moveReason}
                  onChange={(e) => setMoveReason(e.target.value)}
                  placeholder="e.g. Customer called — wants Saturday morning instead"
                />
              </Form.Item>
            )}
          </>
        )}

        <Divider titlePlacement="start" plain>Customer</Divider>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item
              name="customerName"
              label="Name"
              rules={[{ required: true, message: "Required" }, { max: 100, message: "Too long" }]}
            >
              <Input />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="customerPhone"
              label="Phone"
              // maxLength clipped a pasted number before its spaces and +91
              // were stripped, losing the last digit. See lib/utils/phone.ts.
              normalize={normalisePhone}
              rules={[
                { required: true, message: "Required" },
                { pattern: /^\d{10}$/, message: "Ten digits, no country code" },
              ]}
            >
              <Input />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item
              name="customerAltPhone"
              label="Alternate phone"
              normalize={normalisePhone}
              rules={[{ pattern: /^\d{10}$/, message: "Ten digits, no country code" }]}
            >
              <Input placeholder="Optional" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="customerEmail"
              label="Email"
              rules={[{ type: "email", message: "Not an email address" }]}
            >
              <Input placeholder="Optional" />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="serviceAddress"
          label="Service address"
          rules={[{ required: true, message: "Required" }]}
          extra="The written address only. The hero navigates to, and is checked in against, the map pin below."
        >
          <Input.TextArea rows={2} />
        </Form.Item>

        <Form.Item
          name="pin"
          label="Map pin (latitude, longitude)"
          extra={'Where the hero goes and where "I\'ve arrived" is checked. Paste "25.614998, 85.095621" or a Google Maps link. If the hero is already at the right door, use "Set pin to where the hero is" on the booking instead.'}
          rules={[
            {
              validator: (_, value) => {
                const text = String(value ?? "").trim();
                if (!text) {
                  return booking.latitude == null
                    ? Promise.resolve()
                    : Promise.reject(new Error("A booking that has a pin cannot have it removed"));
                }
                return parsePin(text)
                  ? Promise.resolve()
                  : Promise.reject(new Error("Not a location. Use \"latitude, longitude\" or a Google Maps link."));
              },
            },
          ]}
        >
          <Input placeholder="25.614998, 85.095621" allowClear />
        </Form.Item>

        <Divider titlePlacement="start" plain>Bill</Divider>

        {!settled && paid > 0 && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message={
              <Text>
                Rs {paid.toFixed(2)} has already been taken on this booking. Lowering the total
                below that leaves it over-paid.
              </Text>
            }
          />
        )}

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="subtotal" label="Subtotal">
              <InputNumber min={0} disabled={settled} style={{ width: "100%" }} prefix="Rs" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="discountTotal" label="Discount">
              <InputNumber min={0} disabled={settled} style={{ width: "100%" }} prefix="Rs" />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="taxTotal" label="Tax / GST">
              <InputNumber min={0} disabled={settled} style={{ width: "100%" }} prefix="Rs" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              name="payableTotal"
              label="Payable total"
              extra={
                settled
                  ? undefined
                  : "What the customer owes. Changing it recalculates paid / part paid / due."
              }
              rules={[
                {
                  validator: (_, value) => {
                    if (settled) return Promise.resolve();
                    const amount = Number(value);
                    if (!(amount >= 0)) return Promise.reject(new Error("Cannot be negative"));
                    return Promise.resolve();
                  },
                },
              ]}
            >
              <InputNumber min={0} disabled={settled} style={{ width: "100%" }} prefix="Rs" />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={12}>
          <Col span={12}>
            <Form.Item name="couponCode" label="Coupon code">
              <Input disabled={settled} placeholder="Optional" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item name="paymentMethod" label="Payment method">
              <Select
                disabled={settled}
                allowClear
                placeholder="Not set"
                // ADVANCE is set by the server when advances paid the whole
                // bill; it is shown so the field reads right, never offered.
                options={[
                  ...PAYMENT_METHODS,
                  ...(booking.paymentMethod === "ADVANCE" ? ["ADVANCE"] : []),
                ].map((value) => ({ value, label: value.replace(/_/g, " ") }))}
              />
            </Form.Item>
          </Col>
        </Row>

        <Divider titlePlacement="start" plain>Notes</Divider>

        <Form.Item name="customerNotes" label="Customer note">
          <Input.TextArea rows={2} placeholder="What the customer asked for" />
        </Form.Item>
        <Form.Item
          name="adminNotes"
          label="Office note"
          extra="Internal. The customer and the hero never see this."
        >
          <Input.TextArea rows={3} />
        </Form.Item>
      </Form>
    </Drawer>
  );
}
