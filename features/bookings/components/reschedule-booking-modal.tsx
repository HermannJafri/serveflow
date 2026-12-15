"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { App, Alert, DatePicker, Form, Input, Modal, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { rescheduleBooking } from "../services/bookings-service";
import { ServiceSlotGrid, type ServiceSlot } from "./service-slot-grid";

const { Text } = Typography;

interface Props {
  bookingId: number;
  bookingNo: string;
  cityId: number;
  /** The service the slot has to fit — a booking with several is one visit. */
  serviceId?: number;
  quantity?: number;
  /** The booking's other lines, so the slot is as long as the whole job. */
  extraItems?: string;
  latitude?: number;
  longitude?: number;
  currentDate?: string | null;
  currentSlotName?: string | null;
  open: boolean;
  onClose: () => void;
}

/**
 * Moving a booking, the way support does it on the phone.
 *
 * The times are the same grid the customer sees in the app, for the same
 * reason they are a grid there: support is reading options down a phone line,
 * and a dropdown that has to be opened to find out what is inside it makes
 * that conversation slower than it needs to be. A full slot is shown and
 * cannot be picked — offering one would only move the problem to the morning
 * of. Picking a different date re-asks, because a slot that is free on
 * Tuesday can be full on Wednesday.
 */
export function RescheduleBookingModal({
  bookingId, bookingNo, cityId, serviceId, quantity, extraItems, latitude, longitude, currentDate, currentSlotName, open, onClose,
}: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  // Its own day when that is still ahead; a booking whose day has gone opens
  // on today — the past day's empty grid read as every slot free.
  const [date, setDate] = useState<Dayjs | null>(
    currentDate && !dayjs(currentDate).isBefore(dayjs(), "day") ? dayjs(currentDate) : dayjs(),
  );
  const [slot, setSlot] = useState<ServiceSlot | undefined>();
  const [reason, setReason] = useState("");

  const mutation = useMutation({
    mutationFn: () =>
      rescheduleBooking(bookingId, {
        scheduledDate: date!.format("YYYY-MM-DD"),
        // No timeSlotId: these come from the customer endpoint and have no
        // catalogue row behind them. The hours are what the booking keeps,
        // and what scheduled dispatch reads.
        scheduledFromTime: slot?.time,
        scheduledToTime: slot?.endTime,
        reason: reason.trim() || undefined,
      }),
    onSuccess: () => {
      void message.success("Booking rescheduled");
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["slot-availability"] });
      onClose();
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      void message.error(msg ?? "Could not reschedule this booking");
    },
  });

  return (
    <Modal
      title={`Reschedule ${bookingNo}`}
      open={open}
      onCancel={onClose}
      okText="Move booking"
      okButtonProps={{ disabled: !date, loading: mutation.isPending }}
      onOk={() => mutation.mutate()}
      destroyOnHidden
    >
      {(currentDate || currentSlotName) && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            <Text>
              Currently {currentDate ? dayjs(currentDate).format("DD MMM YYYY") : "unscheduled"}
              {currentSlotName ? ` · ${currentSlotName}` : ""}
            </Text>
          }
        />
      )}

      <Form layout="vertical">
        <Form.Item label="New date" required>
          <DatePicker
            style={{ width: "100%" }}
            value={date}
            onChange={(value) => { setDate(value); setSlot(undefined); }}
            disabledDate={(d) => d.isBefore(dayjs(), "day")}
          />
        </Form.Item>

        <ServiceSlotGrid
          cityId={cityId}
          date={date ? date.format("YYYY-MM-DD") : undefined}
          serviceId={serviceId}
          quantity={quantity}
          extraItems={extraItems}
          latitude={latitude}
          longitude={longitude}
          value={slot}
          onChange={setSlot}
        />

        <Form.Item label="Reason" extra="Kept on the booking's history.">
          <Input.TextArea
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Customer called — wants Saturday morning instead"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
