"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { Alert, Select, Space, Tag, Typography } from "antd";
import { getSlotAvailability } from "../services/bookings-service";
import type { SlotAvailability } from "../types";

const { Text } = Typography;

export function formatSlotTime(time: string) {
  const [h, m] = time.split(":").map(Number);
  const period = (h ?? 0) >= 12 ? "PM" : "AM";
  const h12 = (h ?? 0) % 12 || 12;
  return `${h12}:${(m ?? 0).toString().padStart(2, "0")} ${period}`;
}

interface Props {
  cityId?: number;
  /** YYYY-MM-DD. */
  date?: string;
  serviceCategoryId?: number;
  value?: number;
  onChange?: (slotId: number | undefined, slot?: SlotAvailability) => void;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * A time-slot picker that says whether the slot can actually be worked.
 *
 * Booking a slot with nobody free is how a customer ends up waiting for a hero
 * who was never going to come — the office had no way to see it, because the
 * plain slot list is the same list every day regardless of who is on shift.
 * This asks the same availability endpoint the Slot Availability tab uses, so
 * the two can never disagree, and refuses to offer a full slot at all.
 *
 * City and date are what the answer depends on, so with either missing this
 * says so rather than showing a list that means nothing.
 */
export function SlotAvailabilitySelect({
  cityId, date, serviceCategoryId, value, onChange, disabled, placeholder,
}: Props) {
  const ready = Boolean(cityId && date);

  const { data: slots = [], isLoading, isError } = useQuery({
    queryKey: ["slot-availability", cityId, date, serviceCategoryId],
    queryFn: () => getSlotAvailability(cityId!, date!, serviceCategoryId),
    enabled: ready,
    staleTime: 30_000,
  });

  // A slot chosen for one day can be full on another. Clearing it is the only
  // honest option: silently keeping it would book into a slot the office was
  // just told is unavailable.
  useEffect(() => {
    if (!value || slots.length === 0) return;
    const chosen = slots.find((s) => s.id === value);
    if (chosen && (chosen.isFull || chosen.isUnavailable)) onChange?.(undefined);
  }, [slots, value, onChange]);

  if (!ready) {
    return (
      <Select
        disabled
        placeholder={cityId ? "Pick a date to see slots" : "Pick a city and date to see slots"}
      />
    );
  }

  if (isError) {
    return <Alert type="warning" showIcon message="Could not load slot availability" />;
  }

  return (
    <Select
      loading={isLoading}
      disabled={disabled}
      allowClear
      value={value}
      placeholder={placeholder ?? "Select slot"}
      // The field is often narrow — inside a form column, or a modal — and the
      // count is the whole point, so the list gets its own width rather than
      // clipping "0 booked" to "0 booke…".
      popupMatchSelectWidth={340}
      onChange={(id: number | undefined) => onChange?.(id, slots.find((s) => s.id === id))}
      options={slots.map((slot) => ({
        value: slot.id,
        disabled: slot.isFull || slot.isUnavailable,
        label: `${slot.name} (${formatSlotTime(slot.fromTime)}–${formatSlotTime(slot.toTime)})`,
      }))}
      // The count is the point of this control, so it belongs in the open list
      // where the choice is made — not in the closed field, where it would be
      // a stale number sitting next to a slot already picked.
      optionRender={(option) => {
        const slot = slots.find((s) => s.id === option.value);
        if (!slot) return option.label;
        const unavailable = slot.isFull || slot.isUnavailable;
        return (
          <Space size={6} style={{ width: "100%", justifyContent: "space-between" }}>
            <span>
              {slot.name}{" "}
              <Text type="secondary" style={{ fontSize: 12 }}>
                {formatSlotTime(slot.fromTime)}–{formatSlotTime(slot.toTime)}
              </Text>
            </span>
            {unavailable ? (
              <Tag color="red" style={{ marginInlineEnd: 0 }}>{slot.isUnavailable ? "Closed" : "Full"}</Tag>
            ) : (
              <Tag color={slot.availableHeroes > 2 ? "green" : "orange"} style={{ marginInlineEnd: 0 }}>
                {slot.availableHeroes} free · {slot.bookedCount} booked
              </Tag>
            )}
          </Space>
        );
      }}
    />
  );
}
