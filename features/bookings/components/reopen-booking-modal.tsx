"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { App, Alert, DatePicker, Form, Input, Modal, Segmented } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { reopenBooking } from "../services/bookings-service";
import { ServiceSlotGrid, type ServiceSlot } from "./service-slot-grid";

interface Props {
  bookingId: number;
  bookingNo: string;
  cityId: number;
  serviceId?: number;
  quantity?: number;
  extraItems?: string;
  latitude?: number;
  longitude?: number;
  /** A package visit takes one of the package's visits again. */
  isPackageVisit?: boolean;
  onClose: () => void;
}

/**
 * Brings a cancelled booking back, on a day and a free slot, so the work can
 * be done after all. It goes back to waiting for a hero — whoever had it
 * before is not kept — and dispatch offers it to the heroes free then.
 */
export function ReopenBookingModal({
  bookingId, bookingNo, cityId, serviceId, quantity, extraItems, latitude, longitude, isPackageVisit, onClose,
}: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [date, setDate] = useState<Dayjs>(dayjs());
  const [slot, setSlot] = useState<ServiceSlot | undefined>();
  const [reason, setReason] = useState("");

  const today = dayjs().startOf("day");
  const quick = date.isSame(today, "day") ? "today" : date.isSame(today.add(1, "day"), "day") ? "tomorrow" : "other";

  const pick = (next: Dayjs) => { setDate(next); setSlot(undefined); };

  const mutation = useMutation({
    mutationFn: () =>
      reopenBooking(bookingId, {
        scheduledDate: date.format("YYYY-MM-DD"),
        scheduledFromTime: slot!.time,
        scheduledToTime: slot!.endTime,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      void message.success(`${bookingNo} reopened — offering it to heroes now`);
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["booking-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["service-slots"] });
      onClose();
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Could not reopen this booking")),
  });

  const missing = !slot ? "Pick a slot" : !reason.trim() ? "Say why it is being reopened" : null;

  return (
    <Modal
      title={`Reopen ${bookingNo}`}
      open
      onCancel={onClose}
      okText="Reopen booking"
      okButtonProps={{ disabled: !!missing, loading: mutation.isPending }}
      onOk={() => mutation.mutate()}
      width={640}
      destroyOnHidden
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="The booking goes back to waiting for a hero"
        description={
          isPackageVisit
            ? "Heroes free at the new time are offered it. This visit is taken from the customer's package again."
            : "Heroes free at the new time are offered it. The hero it had before is not kept."
        }
      />

      <Form layout="vertical">
        <Form.Item label="Day" required>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <Segmented
              value={quick}
              onChange={(v) => {
                if (v === "today") pick(today);
                else if (v === "tomorrow") pick(today.add(1, "day"));
              }}
              options={[
                { value: "today", label: "Today" },
                { value: "tomorrow", label: "Tomorrow" },
                { value: "other", label: "Another day", disabled: true },
              ]}
            />
            <DatePicker
              value={date}
              allowClear={false}
              format="ddd, D MMM YYYY"
              onChange={(value) => { if (value) pick(value); }}
              disabledDate={(d) => d.isBefore(today, "day")}
              style={{ flex: 1, minWidth: 180 }}
            />
          </div>
        </Form.Item>

        <ServiceSlotGrid
          cityId={cityId}
          date={date.format("YYYY-MM-DD")}
          serviceId={serviceId}
          quantity={quantity}
          extraItems={extraItems}
          latitude={latitude}
          longitude={longitude}
          value={slot}
          onChange={setSlot}
        />

        <Form.Item label="Why is it being reopened?" required extra="Kept on the booking's history.">
          <Input.TextArea
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Customer called back — wants it done tomorrow morning"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
