"use client";

import { useQuery } from "@tanstack/react-query";
import { Alert, Empty, Skeleton, Tag, Tooltip, Typography } from "antd";
import apiClient from "@/services/api/client";

const { Text } = Typography;

/** One bookable slot, exactly as the customer app receives it. */
export interface ServiceSlot {
  time: string;
  endTime: string;
  timeLabel?: string | null;
  slotStartAt?: string | null;
  slotEndAt?: string | null;
  available: boolean;
  /** What the slot said about capacity when it was shown. */
  heroesAvailable?: number | null;
  heroPool?: number | null;
  heroesNeeded?: number | null;
  overtimeFeeAmount?: number | null;
  /** Set on a slot inside the heroes' lunch window that the lunch rule sells at a surge. */
  lunchSurgeAmount?: number | null;
  availabilitySource?: string | null;
  confidence?: string | null;
  routeEtaMinutes?: number | null;
  blockedReason?: string | null;
}

interface SlotResponse {
  slots: ServiceSlot[];
  availabilitySource?: string;
  confidence?: string;
  reason?: string;
}

/**
 * The day, in the order it happens — the customer app's own periods
 * (slot_period.dart), so a slot sits in the same part of the day in both
 * places. Together they cover 00:00–24:00 with no gap: an hour in no period
 * would hide slots that exist.
 */
const PERIODS = [
  { label: "Early", start: 0, end: 5 },
  { label: "Morning", start: 5, end: 12 },
  { label: "Afternoon", start: 12, end: 17 },
  { label: "Evening", start: 17, end: 21 },
  { label: "Night", start: 21, end: 24 },
] as const;

/** An unparseable time counts as midnight rather than vanishing from the grid. */
function hourOf(time: string): number {
  const hour = Number.parseInt(time.split(":")[0] ?? "", 10);
  return Number.isFinite(hour) ? hour : 0;
}

function clock(time: string): string {
  const [h = "0", m = "00"] = time.split(":");
  const hour = Number(h);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${m} ${suffix}`;
}

/**
 * The slot picker the customer app shows, in the dashboard.
 *
 * The office used to choose from the four catalogue slots with a count of free
 * heroes beside each. A customer never sees those: they are offered
 * service-aware slots that already account for the hub's capacity plan, live
 * hero routes, the advance-notice rule and any overtime the job would spill
 * into. So the two screens could offer different times for the same job, and
 * the office could promise one the app would refuse.
 *
 * This asks the same endpoint the app asks, and draws the same answer: chips
 * grouped by part of the day, a slot that cannot be taken shown but not
 * selectable, and the overtime fee and hero ETA where they apply.
 */
export function ServiceSlotGrid({
  cityId,
  date,
  serviceId,
  quantity = 1,
  extraItems = "",
  latitude,
  longitude,
  value,
  onChange,
  slots: providedSlots,
  readOnly = false,
  onBlockedClick,
}: {
  cityId?: number;
  date?: string;
  serviceId?: number;
  quantity?: number;
  /** The booking's other lines, `serviceId:variantId:quantity` joined by commas, so slots are as long as the whole visit. */
  extraItems?: string;
  latitude?: number;
  longitude?: number;
  value?: ServiceSlot | null;
  onChange?: (slot: ServiceSlot | undefined) => void;
  /**
   * Slots already in hand, for a caller that fetched them alongside something
   * else. Given these, the grid draws and does not ask again — one renderer,
   * so every screen shows a slot the same way, without a second round trip.
   */
  slots?: ServiceSlot[];
  /** Show the day without offering it: nothing here is being booked. */
  readOnly?: boolean;
  /**
   * Called when a slot that cannot be taken is clicked.
   *
   * A Full chip says the time is gone and nothing else. Given this, it
   * becomes something to press for the reason — the work already holding it.
   */
  onBlockedClick?: (slot: ServiceSlot) => void;
}) {
  const ready = Boolean(cityId && date && serviceId);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["service-slots", cityId, date, serviceId, quantity, extraItems, latitude, longitude],
    queryFn: () =>
      apiClient
        .get<{ data: SlotResponse }>("/public/service-slots", {
          params: {
            cityId,
            date,
            serviceId,
            quantity,
            ...(extraItems ? { extraItems } : {}),
            ...(latitude != null && longitude != null
              ? { latitude, longitude, useLiveHeroAvailability: "true" }
              : {}),
          },
        })
        .then((r) => r.data.data),
    enabled: ready && providedSlots === undefined,
    staleTime: 30_000,
  });

  if (!ready && providedSlots === undefined) {
    return (
      <Text type="secondary">
        {!cityId ? "Pick a city" : !serviceId ? "Add a service first — slots depend on it" : "Pick a date"}
        {" to see the times a customer would be offered."}
      </Text>
    );
  }
  if (providedSlots === undefined) {
    if (isLoading) return <Skeleton active paragraph={{ rows: 2 }} title={false} />;
    if (isError) return <Alert type="warning" showIcon message="Could not load slots" />;
  }

  const slots = providedSlots ?? data?.slots ?? [];
  if (slots.length === 0) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No slots for this day" />;
  }

  const groups = PERIODS.map((period) => ({
    label: period.label,
    slots: slots.filter((slot) => {
      const hour = hourOf(slot.time);
      return hour >= period.start && hour < period.end;
    }),
  })).filter((group) => group.slots.length > 0);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {groups.map((group) => (
        <div key={group.label}>
          <Text type="secondary" style={{ fontSize: 12, textTransform: "uppercase", letterSpacing: "0.06em" }}>
            {group.label}
          </Text>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
            {group.slots.map((slot) => {
              const picked = value?.time === slot.time && value?.endTime === slot.endTime;
              // Not selectable when the customer could not take it either —
              // the office offering a time the app refuses is the mismatch
              // this replaces.
              // A blocked chip stays pressable when somebody is listening for
              // it: the press asks what took the time, it does not book it.
              // A lunch-time slot is closed by the lunch rule, not by work, so
              // there is nothing holding it to show.
              const lunchBlocked = slot.blockedReason === "lunch_break";
              const blockedIsPressable = !slot.available && !lunchBlocked && onBlockedClick != null;
              const chip = (
                <button
                  key={`${slot.time}-${slot.endTime}`}
                  type="button"
                  disabled={blockedIsPressable ? false : !slot.available || readOnly}
                  onClick={() =>
                    blockedIsPressable ? onBlockedClick!(slot) : onChange?.(picked ? undefined : slot)
                  }
                  className={`jf-slot-chip${picked ? " is-picked" : ""}${slot.available ? "" : " is-blocked"}`}
                >
                  <span className="jf-slot-chip-time">
                    {/* Start only. timeLabel is deliberately not used here:
                        it carries the range, and a chip that names an end time
                        reads as a promised finish rather than an arrival. */}
                    {clock(slot.time)}
                  </span>
                  {slot.overtimeFeeAmount ? (
                    <Tag color="orange" style={{ marginInlineEnd: 0 }}>
                      +₹{Math.round(slot.overtimeFeeAmount)}
                    </Tag>
                  ) : null}
                  {slot.lunchSurgeAmount ? (
                    <Tooltip title="Lunch-hour surge, paid to the heroes">
                      <Tag color="gold" style={{ marginInlineEnd: 0 }}>
                        +₹{Math.round(slot.lunchSurgeAmount)} lunch
                      </Tag>
                    </Tooltip>
                  ) : null}
                  {slot.available && slot.routeEtaMinutes != null && slot.confidence === "HIGH" ? (
                    <Text type="secondary" style={{ fontSize: 11 }}>~{slot.routeEtaMinutes}m away</Text>
                  ) : null}
                  {!slot.available ? (
                    <Text type="secondary" style={{ fontSize: 11 }}>
                      {/* "Past" and "Full" are different answers: one is the
                          clock, the other is the work. */}
                      {slot.blockedReason === "time_has_passed" ? "Past" : slot.blockedReason === "lunch_break" ? "Lunch" : "Full"}
                    </Text>
                  ) : null}
                </button>
              );
              return slot.available ? (
                chip
              ) : (
                <Tooltip key={`${slot.time}-${slot.endTime}`} title={
                    lunchBlocked
                      ? "Heroes' lunch time. The lunch rule does not offer it."
                      : onBlockedClick
                      ? slot.blockedReason === "time_has_passed"
                        ? "This hour has gone — press to see what ran over it"
                        : "Press to see what is holding this time"
                      : (slot.blockedReason ?? "No hero free for this slot")
                  }>
                  <span>{chip}</span>
                </Tooltip>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * A booking's lines as the slot grid asks for them: the first service, and
 * the rest as `serviceId:variantId:quantity` — so the slot is as long as the
 * whole job and needs the biggest team on it. Asking with the first line
 * alone found a 30-minute slot for a job that runs an hour.
 */
export function bookingSlotLines(items: { serviceId?: number | null; serviceVariantId?: number | null; quantity?: number | null }[] | undefined) {
  const lines = (items ?? []).filter((item) => item.serviceId != null);
  const [first, ...rest] = lines;
  return {
    serviceId: first?.serviceId ?? undefined,
    quantity: first?.quantity ?? 1,
    extraItems: rest.map((item) => `${item.serviceId}:${item.serviceVariantId ?? 0}:${item.quantity ?? 1}`).join(","),
  };
}
