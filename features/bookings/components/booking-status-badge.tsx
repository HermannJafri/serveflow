"use client";

import { Tag } from "antd";
import type { BookingStatus, PaymentStatus } from "../types";

const STATUS_COLOR: Record<BookingStatus, string> = {
  DRAFT: "default",
  PENDING_PAYMENT: "orange",
  PENDING_ASSIGNMENT: "gold",
  ASSIGNED: "blue",
  ACCEPTED: "cyan",
  ON_THE_WAY: "geekblue",
  ARRIVED: "purple",
  IN_PROGRESS: "processing",
  COMPLETED: "green",
  CANCELLED: "red",
  REFUNDED: "purple",
  ON_HOLD: "warning",
  // Unused in practice — LEGACY_ARCHIVED is special-cased in the component
  // below with its own distinct, non-live styling. Present only so this map
  // stays exhaustive over BookingStatus.
  LEGACY_ARCHIVED: "default",
};

export const STATUS_LABEL: Record<BookingStatus, string> = {
  DRAFT: "Draft",
  PENDING_PAYMENT: "Pending Payment",
  PENDING_ASSIGNMENT: "Pending",
  ASSIGNED: "Assigned",
  ACCEPTED: "Accepted",
  ON_THE_WAY: "On The Way",
  ARRIVED: "At Customer",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
  ON_HOLD: "On Hold",
  LEGACY_ARCHIVED: "Legacy — Archived",
};

// Only CANCELLED/COMPLETED were safe to import as their real BookingStatus
// value — every other legacy status was imported as LEGACY_ARCHIVED with the
// original string preserved in legacyOriginalStatus (see the field's schema
// comment). These are the human meanings the owner confirmed for each one —
// mirrored server-side in sales-report.service.ts for the sales report's
// status breakdown, so keep the two in sync if this changes.
export const LEGACY_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  NEW_BOOKING: { label: "New Booking (Legacy)", color: "blue" },
  PENDING_QUOTE: { label: "In Progress (Legacy)", color: "processing" },
  RUNNING: { label: "In Progress (Legacy)", color: "processing" },
  WORK_DONE: { label: "Work Done — Payment Pending (Legacy)", color: "gold" },
  HOLD: { label: "On Hold (Legacy)", color: "default" },
};

const PAYMENT_COLOR: Record<PaymentStatus, string> = {
  UNPAID: "default",
  PENDING: "orange",
  PAID: "green",
  // Gold, not green: money is owed. The same colour the legacy "work done,
  // payment pending" state uses, because it is the same situation.
  PARTIALLY_PAID: "gold",
  FAILED: "red",
  REFUNDED: "purple",
  PARTIALLY_REFUNDED: "cyan",
};

export function BookingStatusBadge({
  status,
  legacyOriginalStatus,
}: {
  status: BookingStatus;
  legacyOriginalStatus?: string | null;
}) {
  if (status === "LEGACY_ARCHIVED") {
    const known = legacyOriginalStatus ? LEGACY_STATUS_LABELS[legacyOriginalStatus] : undefined;
    if (known) {
      return (
        <Tag color={known.color}>
          {known.label}
        </Tag>
      );
    }
    // Deliberately not one of the live-status Tag colors above — this is
    // historical-only, non-actionable data and must never be visually
    // confused with a real in-flight or terminal booking state.
    return (
      <Tag color="default">
        {STATUS_LABEL.LEGACY_ARCHIVED}
        {legacyOriginalStatus ? ` (${legacyOriginalStatus})` : ""}
      </Tag>
    );
  }
  return <Tag color={STATUS_COLOR[status]}>{STATUS_LABEL[status]}</Tag>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Tag color={PAYMENT_COLOR[status]}>{status}</Tag>;
}
