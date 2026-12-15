"use client";

import { useState } from "react";
import { DataTable, PANEL_TABLE_HEIGHT } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { StartOtpCard } from "./start-otp-card";
import { AutoAssignCard } from "./auto-assign-card";
import { DispatchReportCard } from "./dispatch-report-card";
import {
  Alert,
  App,
  Badge,
  Button,
  Descriptions,
  Drawer,
  Empty,
  Image,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
} from "antd";
import {
  UserAddOutlined,
  CalendarOutlined,
  CloseCircleOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  FilePdfOutlined,
  RedoOutlined,
  RollbackOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import {
  getBooking,
  cancelBooking,
  deleteBooking,
  downloadBookingInvoicePdf,
  markBookingArrived,
  setBookingPinFromHero,
  setBookingSource,
  setBookingTelecaller,
  listBookingTelecallers,
  updateBooking,
  voidBookingPayment,
  voidBookingCompletion,
  type VoidCompletionResult,
} from "../services/bookings-service";
import { BookingStatusBadge, PaymentStatusBadge } from "./booking-status-badge";
import { AssignHeroModal } from "./assign-hero-modal";
import { RescheduleBookingModal } from "./reschedule-booking-modal";
import { ReopenBookingModal } from "./reopen-booking-modal";
import { bookingSlotLines } from "./service-slot-grid";
import { RecordPaymentModal } from "./record-payment-modal";
import { RecordWorkModal } from "./record-work-modal";
import { EditBookingDrawer, parsePin } from "./edit-booking-drawer";
import { ReviseBillModal } from "./revise-bill-modal";
import { useAccess } from "@/features/access/hooks/use-access";
import { useAuthStore } from "@/stores/auth-store";
import type { Booking, BookingPayment } from "../types";
import { OFFICE_SOURCE_OPTIONS, isLeadSource, type LeadSource } from "@/features/customers/lib/lead-source";
import { LeadSourceTag } from "@/features/customers/components/lead-source-tag";
import { formatTime12h } from "@/lib/utils/format-time";
import { getApiErrorMessage } from "@/lib/utils/errors";

const { Title, Text } = Typography;

/**
 * The work this booking is for, by name.
 *
 * The drawer named the group and stopped there, so "Kitchen Cleaning" was all
 * anyone opening a booking could see — not which kitchen job, at which size or
 * tier, and the price beside it had nothing to explain it. The group is the
 * shelf; this is what is on it.
 */
function serviceNamesLabel(booking: Booking) {
  const names = new Set(
    (booking.items ?? [])
      .map((item) => item.service?.name ?? item.serviceVariant?.name ?? item.name)
      .filter((name): name is string => Boolean(name && name.trim())),
  );
  return names.size ? [...names].join(", ") : "—";
}

function serviceGroupLabel(booking: Booking) {
  const labels = new Set(
    (booking.items ?? [])
      .map((item) => {
        let group = item.service?.serviceGroup;
        if (!group) return null;
        while (group.parent) group = group.parent;
        return group.name;
      })
      .filter((label): label is string => Boolean(label)),
  );
  if (labels.size) return [...labels].join(", ");
  if (booking.serviceCategory?.name) return booking.serviceCategory.name;
  // No live catalog category link exists for this booking (typically a
  // legacy import whose legacy tag never resolved to a V2 service) — fall
  // back to the item's own category, then to its raw snapshot name, rather
  // than showing nothing when the source data actually has a value.
  const item = booking.items?.[0];
  return item?.service?.category?.name ?? item?.name ?? "—";
}

/**
 * Status history rows that record an automatic offer the hero did not take.
 * The booking's status does not move, so "Pending → Pending" would say
 * nothing; the row is shown by what happened instead.
 */
const OFFER_OUTCOME_TAGS: Record<string, { label: string; color: string }> = {
  DISPATCH_OFFER_DECLINED: { label: "Offer declined", color: "red" },
  DISPATCH_OFFER_NOT_ANSWERED: { label: "Offer not answered", color: "orange" },
};

function refundStatus(booking: Booking): "PENDING" | "REQUIRED" | null {
  const actions = (booking.paymentOrders ?? []).flatMap(
    (order) => order.auditLogs ?? [],
  );
  if (actions.some((entry) => entry.action === "REFUND_REQUESTED")) {
    return "PENDING";
  }
  if (actions.some((entry) => entry.action === "REFUND_REQUIRED")) {
    return "REQUIRED";
  }
  return null;
}

interface Props {
  bookingId: number | null;
  onClose: () => void;
}

export function BookingDetailDrawer({ bookingId, onClose }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [assignOpen, setAssignOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [workOpen, setWorkOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [reviseOpen, setReviseOpen] = useState(false);
  const access = useAccess();
  // The manual handlers on a booking — recording or voiding money, writing down
  // the hero's work by hand, putting a hero on it, offering it now — are super
  // admin only. Each overrides what the hero app or the payment provider would
  // otherwise record, so they stay with one role rather than with whoever holds
  // the matching right in Access Control. Deleting a booking is the same.
  const isSuperAdmin = useAuthStore((state) => state.user?.role) === "SUPER_ADMIN";
  const canRecordPayment = isSuperAdmin;
  const canRecordWork = isSuperAdmin;
  // The same right that already covers rescheduling and status. Editing the
  // details is the milder half of it.
  const canEdit = access.can("bookings.edit");
  // Re-pricing a finished job is its own right, not bookings.edit. It moves
  // what the customer owes, tops up the hero's commission and shows up in
  // every report, which is a heavier thing than correcting an address.
  const canReviseBill = access.can("bookings.revise-bill");

  // Voiding takes a wrongly entered payment back out of the total. The row is
  // marked failed rather than deleted — a money entry somebody made and
  // somebody undid is exactly what an audit needs to still be able to see.
  const voidMutation = useMutation({
    mutationFn: voidBookingPayment,
    onSuccess: () => {
      void message.success("Payment voided");
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (err: unknown) =>
      void message.error(getApiErrorMessage(err, "Could not void that payment")),
  });

  const { data: booking, isLoading } = useQuery({
    queryKey: ["booking", bookingId],
    queryFn: () => getBooking(bookingId!),
    enabled: bookingId !== null,
  });
  // Cancelling asks why, and the answer is kept on the booking. Every dashboard
  // cancel used to be recorded as "Cancelled by dashboard", so nobody could
  // later tell a customer who changed their mind from a hero who never came.
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const cancelReasonOk = cancelReason.trim().length >= 5;
  const cancelMutation = useMutation({
    mutationFn: (reason: string) => cancelBooking(bookingId!, reason),
    onSuccess: () => {
      setCancelOpen(false);
      setCancelReason("");
      void message.success("Booking cancelled");
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
    },
    // Surface what the server actually said. The generic line hid the real
    // reason - an already-cancelled booking, a city outside the operator scope,
    // a role that may not cancel - and left operations staring at a button that
    // simply did nothing.
    onError: (err: unknown) =>
      void message.error(getApiErrorMessage(err, "Failed to cancel booking")),
  });

  // Undoing a completion entered by mistake. A completed job cannot be
  // cancelled, and deleting it only hid the booking: its invoice and the cash
  // written against it stayed in every report and in the accounts export.
  const [undoOpen, setUndoOpen] = useState(false);
  const [undoReason, setUndoReason] = useState("");
  const [undoResult, setUndoResult] = useState<VoidCompletionResult | null>(null);
  const undoReasonOk = undoReason.trim().length >= 10;
  const undoMutation = useMutation({
    mutationFn: (reason: string) => voidBookingCompletion(bookingId!, reason),
    onSuccess: (result) => {
      setUndoOpen(false);
      setUndoReason("");
      setUndoResult(result);
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
    },
    onError: (err: unknown) =>
      void message.error(getApiErrorMessage(err, "Could not undo the completion")),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteBooking(bookingId!),
    onSuccess: () => {
      void message.success("Booking deleted");
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      onClose();
    },
    onError: (err: unknown) =>
      void message.error(getApiErrorMessage(err, "Failed to delete booking")),
  });

  const invoiceMutation = useMutation({
    mutationFn: (id: number) => downloadBookingInvoicePdf(id),
    onError: () => void message.error("Could not download invoice"),
  });

  // A job is assignable while nobody has started it. That includes bookings
  // imported from the old system whose old status is still open: the old admin
  // is in use until cutover, so those are real work someone has to do, not
  // history. It also covers reassigning one that already has a hero, which
  // operations needs when a hero calls in sick.
  const LEGACY_STILL_OPEN = ["NEW_BOOKING", "PENDING_QUOTE", "HOLD", "RUNNING"];
  // Super admin only, like the other manual handlers above.
  const canAssign =
    isSuperAdmin &&
    (booking?.status === "PENDING_ASSIGNMENT" ||
      booking?.status === "ON_HOLD" ||
      booking?.status === "ASSIGNED" ||
      (booking?.status === "LEGACY_ARCHIVED" &&
        LEGACY_STILL_OPEN.includes(booking.legacyOriginalStatus ?? "")));

  // Mirrors what the reschedule endpoint accepts: anything that has not
  // already happened. Offering it on a completed job would only produce a 409.
  const canReschedule = Boolean(
    booking && !["COMPLETED", "CANCELLED", "REFUNDED", "LEGACY_ARCHIVED"].includes(booking.status),
  );

  // A cancelled booking can be put back on a new day and slot. The server
  // refuses the few it must not (a refund under way, a package purchase).
  const canReopen = Boolean(canEdit && booking?.status === "CANCELLED");
  const [reopenOpen, setReopenOpen] = useState(false);

  const isTakeover = booking?.status === "LEGACY_ARCHIVED";
  const isReassign = booking?.status === "ASSIGNED";
  // Mirrors what the backend actually permits a dashboard operator to cancel.
  // Deriving it by exclusion offered the button on statuses the API refuses —
  // IN_PROGRESS and imported LEGACY_ARCHIVED rows — so the click looked like it
  // had done nothing.
  const DASHBOARD_CANCELLABLE = [
    "DRAFT",
    "PENDING_PAYMENT",
    "PENDING_ASSIGNMENT",
    "ON_HOLD",
    "ASSIGNED",
    "ACCEPTED",
    "ON_THE_WAY",
    "ARRIVED",
  ];
  const canCancel = Boolean(booking && DASHBOARD_CANCELLABLE.includes(booking.status));
  // The server also refuses package purchases and gateway-paid jobs, with a
  // message saying why; the detail payload does not carry enough to hide it.
  const canUndoCompletion = Boolean(isSuperAdmin && booking && booking.status === "COMPLETED");

  return (
    <>
      <Drawer
        rootClassName="booking-detail"
        title={
          <Space wrap>
            <span>Booking</span>
            {booking && <Tag>{booking.bookingNo}</Tag>}
            {booking?.previousBookingNo && (
              <Tooltip title="Its number before booking numbers became a running count">
                <Text type="secondary" style={{ fontSize: 12 }}>was {booking.previousBookingNo}</Text>
              </Tooltip>
            )}
            {booking && (
              <BookingStatusBadge
                status={booking.status}
                legacyOriginalStatus={booking.legacyOriginalStatus}
              />
            )}
          </Space>
        }
        open={bookingId !== null}
        onClose={onClose}
        styles={{ wrapper: { width: "700px" } }}
        loading={isLoading}
        extra={
          <Space>
            {booking && (
              <Button
                icon={<FilePdfOutlined />}
                loading={invoiceMutation.isPending}
                onClick={() => invoiceMutation.mutate(booking.id)}
              >
                Invoice
              </Button>
            )}
            {canEdit && booking && (
              <Button icon={<EditOutlined />} onClick={() => setEditOpen(true)}>
                Edit
              </Button>
            )}
            {canReviseBill && booking && (
              <Button onClick={() => setReviseOpen(true)}>
                Revise bill
              </Button>
            )}
            {canReopen && (
              <Button type="primary" icon={<RedoOutlined />} onClick={() => setReopenOpen(true)}>
                Reopen
              </Button>
            )}
            {canReschedule && (
              <Button
                icon={<CalendarOutlined />}
                onClick={() => setRescheduleOpen(true)}
              >
                Reschedule
              </Button>
            )}
            {canAssign && (
              <Button
                type="primary"
                icon={<UserAddOutlined />}
                onClick={() => setAssignOpen(true)}
              >
                {isReassign ? "Change Hero" : isTakeover ? "Take Over & Assign" : "Assign Hero"}
              </Button>
            )}
            {canRecordWork && (
              <Button
                icon={<CheckCircleOutlined />}
                onClick={() => setWorkOpen(true)}
              >
                Manual Task Allot
              </Button>
            )}
            {canCancel && (
              <Button
                danger
                icon={<CloseCircleOutlined />}
                loading={cancelMutation.isPending}
                onClick={() => setCancelOpen(true)}
              >
                Cancel
              </Button>
            )}
            {canUndoCompletion && (
              <Button
                danger
                icon={<RollbackOutlined />}
                loading={undoMutation.isPending}
                onClick={() => setUndoOpen(true)}
              >
                Undo completion
              </Button>
            )}
            {/* Super admin only, and the server enforces the same. Removing a
                booking takes its history, its payments and the hero's record of
                the work with it — not an everyday correction. */}
            {isSuperAdmin && (
              <Popconfirm
                title="Delete booking? This is a soft delete for records."
                onConfirm={() => deleteMutation.mutate()}
                okText="Delete"
                okButtonProps={{ danger: true }}
              >
                <Button
                  icon={<DeleteOutlined />}
                  loading={deleteMutation.isPending}
                />
              </Popconfirm>
            )}
          </Space>
        }
      >
        {booking && (
          <BookingDetailContent
            booking={booking}
            canMovePin={canEdit}
            canEditSource={canEdit}
            onRecordPayment={canRecordPayment ? () => setPaymentOpen(true) : undefined}
            onVoidPayment={
              canRecordPayment ? (paymentId) => voidMutation.mutate(paymentId) : undefined
            }
          />
        )}
      </Drawer>

      <Modal
        title={`Cancel booking${booking ? ` ${booking.bookingNo}` : ""}?`}
        open={cancelOpen}
        onCancel={() => setCancelOpen(false)}
        okText="Cancel booking"
        cancelText="Keep it"
        okButtonProps={{ danger: true, disabled: !cancelReasonOk, loading: cancelMutation.isPending }}
        onOk={() => cancelMutation.mutate(cancelReason.trim())}
        destroyOnHidden
      >
        <Text>Why is it being cancelled? This is saved on the booking and shown to anyone who opens it later.</Text>
        <Input.TextArea
          style={{ marginTop: 8 }}
          rows={3}
          maxLength={500}
          showCount
          autoFocus
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="e.g. Customer called — no longer needs it; Hero unavailable, customer did not want another day"
        />
        {!cancelReasonOk && cancelReason.length > 0 && (
          <Text type="danger" style={{ fontSize: 12 }}>A few more words, please.</Text>
        )}
      </Modal>

      <Modal
        title={`Undo completion of ${booking?.bookingNo ?? "booking"}?`}
        open={undoOpen}
        onCancel={() => setUndoOpen(false)}
        okText="Undo completion"
        cancelText="Keep it"
        okButtonProps={{ danger: true, disabled: !undoReasonOk, loading: undoMutation.isPending }}
        onOk={() => undoMutation.mutate(undoReason.trim())}
        destroyOnHidden
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Only for a job that was marked complete by mistake"
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              <li>The booking becomes Cancelled and cannot be reopened.</li>
              <li>Its invoice is voided (the number is kept, marked cancelled).</li>
              <li>
                Cash, UPI or card entries recorded on it are voided. If money was really
                collected, do not use this.
              </li>
              <li>The hero&apos;s commission and incentives are not changed; you will be shown them.</li>
            </ul>
          }
        />
        <Text>Why is this being undone? This is saved on the booking.</Text>
        <Input.TextArea
          style={{ marginTop: 8 }}
          rows={3}
          maxLength={500}
          showCount
          autoFocus
          value={undoReason}
          onChange={(e) => setUndoReason(e.target.value)}
          placeholder="e.g. Marked complete by mistake from Manual Task Allot; job never happened, no money received"
        />
        {!undoReasonOk && undoReason.length > 0 && (
          <Text type="danger" style={{ fontSize: 12 }}>At least 10 characters, please.</Text>
        )}
      </Modal>

      <Modal
        title={`Completion undone: ${undoResult?.bookingNo ?? ""}`}
        open={undoResult !== null}
        onCancel={() => setUndoResult(null)}
        onOk={() => setUndoResult(null)}
        cancelButtonProps={{ style: { display: "none" } }}
        okText="Done"
      >
        {undoResult && (
          <Space direction="vertical" style={{ width: "100%" }}>
            <Text>
              Booking cancelled.{" "}
              {undoResult.voidedInvoices.length > 0
                ? `Invoice ${undoResult.voidedInvoices.join(", ")} voided.`
                : "It had no invoice."}
            </Text>
            <Text>
              {undoResult.voidedPayments.length > 0
                ? `${undoResult.voidedPayments.length} payment(s) voided, ₹${undoResult.voidedPaymentTotal.toFixed(2)} in all.`
                : "No hand-recorded payments to void."}
              {undoResult.advancesReturned > 0 && ` ${undoResult.advancesReturned} advance amount(s) returned to the customer's advance.`}
              {undoResult.packageVisitReturned && " The visit went back to the customer's package."}
            </Text>
            {undoResult.heroWalletEntries.length > 0 && (
              <Alert
                type="info"
                showIcon
                message="Hero wallet entries from this job were left as they are"
                description={
                  <>
                    <ul style={{ margin: "4px 0", paddingLeft: 18 }}>
                      {undoResult.heroWalletEntries.map((e) => (
                        <li key={e.id}>
                          {e.heroName ?? `Hero #${e.heroId}`}: {e.type.replace(/_/g, " ").toLowerCase()} ₹{e.amount.toFixed(2)}
                          {e.inPayslip ? " (already in a payslip)" : ""}
                        </li>
                      ))}
                    </ul>
                    If they should not keep these, add an adjustment for the hero.
                  </>
                }
              />
            )}
            {undoResult.customerRewardEntries.length > 0 && (
              <Alert
                type="info"
                showIcon
                message={`The customer was credited a booking reward of ₹${undoResult.customerRewardEntries
                  .reduce((s, e) => s + e.amount, 0)
                  .toFixed(2)} for this job. It was left in their wallet.`}
              />
            )}
            {undoResult.referralQualified && (
              <Alert type="info" showIcon message="This job qualified a referral. The referral reward was left as it is." />
            )}
          </Space>
        )}
      </Modal>

      {booking && rescheduleOpen && (
        <RescheduleBookingModal
          bookingId={booking.id}
          bookingNo={booking.bookingNo}
          cityId={booking.city?.id ?? 0}
          {...bookingSlotLines(booking.items)}
          latitude={booking.latitude ? Number(booking.latitude) : undefined}
          longitude={booking.longitude ? Number(booking.longitude) : undefined}
          currentDate={booking.scheduledDate}
          currentSlotName={booking.timeSlot?.name}
          open={rescheduleOpen}
          onClose={() => setRescheduleOpen(false)}
        />
      )}

      {booking && reopenOpen && (
        <ReopenBookingModal
          bookingId={booking.id}
          bookingNo={booking.bookingNo}
          cityId={booking.city?.id ?? 0}
          {...bookingSlotLines(booking.items)}
          latitude={booking.latitude ? Number(booking.latitude) : undefined}
          longitude={booking.longitude ? Number(booking.longitude) : undefined}
          isPackageVisit={booking.customerServicePackage != null}
          onClose={() => setReopenOpen(false)}
        />
      )}

      {booking && editOpen && (
        <EditBookingDrawer
          booking={booking}
          open={editOpen}
          onClose={() => setEditOpen(false)}
        />
      )}

      {booking && reviseOpen && (
        <ReviseBillModal
          booking={booking}
          open={reviseOpen}
          onClose={() => setReviseOpen(false)}
        />
      )}

      {booking && workOpen && (
        <RecordWorkModal
          booking={booking}
          open={workOpen}
          onClose={() => setWorkOpen(false)}
        />
      )}

      {booking && paymentOpen && (
        <RecordPaymentModal
          bookingId={booking.id}
          bookingNo={booking.bookingNo}
          customerId={booking.customerId}
          payableTotal={Number(booking.payableTotal)}
          paidTotal={booking.paidTotal ?? 0}
          open={paymentOpen}
          onClose={() => setPaymentOpen(false)}
        />
      )}

      {booking && assignOpen && (
        <AssignHeroModal
          bookingId={booking.id}
          bookingNo={booking.bookingNo}
          open={assignOpen}
          onClose={() => setAssignOpen(false)}
        />
      )}
    </>
  );
}

function BookingDetailContent({
  booking,
  canMovePin,
  canEditSource,
  onRecordPayment,
  onVoidPayment,
}: {
  booking: Booking;
  /** May correct the map pin (bookings.edit). */
  canMovePin?: boolean;
  /** May correct where the booking came from (bookings.edit). */
  canEditSource?: boolean;
  /** Absent when the person may not record money. */
  onRecordPayment?: () => void;
  /** Absent for the same reason. */
  onVoidPayment?: (paymentId: number) => void;
}) {
  const pendingRefund = refundStatus(booking);
  const isSuperAdminViewer = useAccess().isSuperAdmin;
  const itemColumns = [
    { title: "Service", dataIndex: "name", key: "name" },
    { title: "Qty", dataIndex: "quantity", key: "quantity", width: 60 },
    {
      title: "Unit Price",
      dataIndex: "unitPrice",
      key: "unitPrice",
      render: (v: string) => `₹${Number(v).toFixed(2)}`,
    },
    {
      title: "Total",
      dataIndex: "totalAmount",
      key: "totalAmount",
      render: (v: string) => (
        <span>
          ₹{Number(v).toFixed(2)}
          {Number(v) === 0 && booking.creationSource === "PACKAGE_VISIT" && (
            <Text type="secondary" style={{ fontStyle: "italic", fontSize: 12 }}>
              {" "}
              (included in package)
            </Text>
          )}
        </span>
      ),
    },
  ];

  const paymentColumns = [
    {
      title: "Provider",
      dataIndex: "provider",
      key: "provider",
      width: 150,
      render: (v: string | undefined, row: BookingPayment) =>
        v === "ZOHO_PAYMENTS" ? "Zoho Payments"
          // Paid from an advance; its reference is ADVANCE-<id>.
          : v === "ADVANCE" ? (
            <Tag color="cyan" style={{ marginInlineEnd: 0 }}>
              Advance #{row.reference?.replace(/^ADVANCE-/, "") ?? "?"}
            </Tag>
          )
          : (v ?? "Manual"),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (v: BookingPayment["status"]) => (
        <PaymentStatusBadge status={v} />
      ),
    },
    {
      title: "Amount",
      dataIndex: "amount",
      key: "amount",
      width: 100,
      render: (v: string) => `₹${Number(v).toFixed(2)}`,
    },
    {
      title: "Payment ID",
      dataIndex: "providerPaymentId",
      key: "providerPaymentId",
      render: (v?: string) => <ReferenceText value={v} />,
    },
    {
      title: "Link ID",
      dataIndex: "providerOrderId",
      key: "providerOrderId",
      render: (v?: string) => <ReferenceText value={v} />,
    },
    {
      title: "Reference",
      dataIndex: "reference",
      key: "reference",
      render: (v?: string) => <ReferenceText value={v} />,
    },
    {
      title: "Paid On",
      dataIndex: "paidAt",
      key: "paidAt",
      width: 145,
      render: (v?: string) => (v ? dayjs(v).format("DD MMM, HH:mm") : "—"),
    },
    // Undoing a payment entered by mistake. Offered only on the ones this
    // office wrote down itself, and only while they still count: a provider's
    // record of money it actually moved is not ours to void, and a row already
    // voided has nothing left to undo.
    ...(onVoidPayment
      ? [
          {
            title: "",
            key: "void",
            width: 90,
            render: (_: unknown, row: BookingPayment) =>
              row.status === "PAID" && !row.provider ? (
                <Popconfirm
                  title="Void this payment?"
                  description="It stops counting towards what this booking has been paid. The row itself stays on the record."
                  okText="Void it"
                  okButtonProps={{ danger: true }}
                  onConfirm={() => onVoidPayment(row.id)}
                >
                  <Button type="link" size="small" danger>
                    Void
                  </Button>
                </Popconfirm>
              ) : null,
          },
        ]
      : []),
  ];

  // Same shape of information as a live payment, resolved at read time from
  // the imported invoice snapshot instead — see LegacyInvoiceSnapshot's own
  // schema.prisma comment. Never written into the live Payment/Invoice
  // tables. Rendered through the same Table used for live payments, just
  // with columns suited to an invoice breakdown rather than a transaction.
  const legacyInvoiceColumns = [
    {
      title: "Invoice #",
      dataIndex: "legacyInvoiceNumber",
      key: "legacyInvoiceNumber",
      width: 130,
      render: (v?: string) => v ?? "—",
    },
    {
      title: "Payment Mode",
      dataIndex: "paymentMode",
      key: "paymentMode",
      width: 110,
      render: (v?: string) => v ?? "—",
    },
    {
      title: "Sub Total",
      dataIndex: "subTotal",
      key: "subTotal",
      width: 100,
      render: (v: string) => `₹${Number(v).toFixed(2)}`,
    },
    {
      title: "Discount",
      dataIndex: "discountTotal",
      key: "discountTotal",
      width: 100,
      render: (v: string) => `₹${Number(v).toFixed(2)}`,
    },
    {
      title: "GST",
      dataIndex: "gstAmount",
      key: "gstAmount",
      width: 90,
      render: (v: string) => `₹${Number(v).toFixed(2)}`,
    },
    {
      title: "Payable Total",
      dataIndex: "payableTotal",
      key: "payableTotal",
      width: 110,
      render: (v: string) => <Text strong>{`₹${Number(v).toFixed(2)}`}</Text>,
    },
    {
      title: "Paid",
      dataIndex: "totalPaid",
      key: "totalPaid",
      width: 100,
      render: (v: string) => `₹${Number(v).toFixed(2)}`,
    },
    {
      title: "Reference",
      dataIndex: "payRef",
      key: "payRef",
      render: (v?: string) => <ReferenceText value={v} />,
    },
    {
      title: "Invoice Date",
      dataIndex: "invoiceDate",
      key: "invoiceDate",
      width: 130,
      render: (v?: string) => (v ? dayjs(v).format("DD MMM YYYY") : "—"),
    },
  ];

  const hasLivePayments = Boolean(booking.payments && booking.payments.length > 0);
  const legacyInvoices = booking.legacyInvoiceSnapshots ?? [];

  // Services: prefer the original invoice's own line items when present —
  // more granular and authentic than the single synthesized BookingItem row
  // created at import time for schema-fit purposes. Falls back to live
  // items otherwise. Same Services table either way, nothing hidden.
  const legacyLineItems = legacyInvoices.flatMap((inv, invIdx) =>
    (inv.rawItems ?? []).map((item, itemIdx) => ({
      key: `${inv.id}-${invIdx}-${itemIdx}`,
      name: item.name ?? "—",
      quantity: item.qty ?? "—",
      unitPrice: item.rate,
      totalAmount:
        item.rate && item.qty ? String(Number(item.rate) * Number(item.qty)) : item.rate,
    })),
  );
  const serviceRows = legacyLineItems.length > 0 ? legacyLineItems : (booking.items ?? []);

  // Status History: merge the live status-transition timeline with the
  // original invoice's own activity log (both are read-only event trails),
  // sorted chronologically into one Timeline instead of two separate blocks.
  const legacyActivityEntries = legacyInvoices.flatMap((inv) =>
    (inv.rawActivityLog ?? [])
      .map((entry) => {
        const parsed = dayjs(entry.time, "DD-MM-YYYY hh:mm:ss a");
        return {
          kind: "legacy-activity" as const,
          timestamp: parsed.isValid() ? parsed : dayjs(0),
          action: entry.action,
          by: entry.by_user,
          msg: entry.msg,
        };
      })
      .filter((entry) => entry.timestamp.isValid()),
  );
  const statusEntries = (booking.statusHistory ?? []).map((h) => ({
    kind: "status" as const,
    timestamp: dayjs(h.createdAt),
    entry: h,
  }));
  const combinedTimelineEntries = [...statusEntries, ...legacyActivityEntries].sort(
    (a, b) => a.timestamp.valueOf() - b.timestamp.valueOf(),
  );

  // Billing name/address from the legacy invoice occasionally differs from
  // the booking's own customer record (e.g. a relative's name on the
  // invoice) — surfaced only when it actually differs, so it isn't a
  // pointless repeat of Customer Info above.
  const billingNote = legacyInvoices.find(
    (inv) =>
      (inv.billingName && inv.billingName !== booking.customerName) ||
      (inv.billingAddress && inv.billingAddress !== booking.serviceAddress),
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <CancellationNote booking={booking} />

      {/* Customer */}
      <div>
        <Title level={5} style={{ marginBottom: 12 }}>
          Customer Info
        </Title>
        <Descriptions size="small" column={{ xs: 1, sm: 1, md: 2 }} bordered>
          <Descriptions.Item label="Name">
            {booking.customerName}
          </Descriptions.Item>
          <Descriptions.Item label="Phone">
            {booking.customerPhone}
          </Descriptions.Item>
          {booking.customerEmail && (
            <Descriptions.Item label="Email" span="filled">
              {booking.customerEmail}
            </Descriptions.Item>
          )}
          <Descriptions.Item label="Address" span="filled">
            {booking.serviceAddress}
          </Descriptions.Item>
          <Descriptions.Item label="Location pin" span="filled">
            <LocationPin latitude={booking.latitude} longitude={booking.longitude} />
            {canMovePin && !PIN_LOCKED_STATUSES.includes(booking.status) && (
              <ManualPinButton booking={booking} />
            )}
            {canMovePin && booking.assignedHeroId != null && ["ON_THE_WAY", "ARRIVED"].includes(booking.status) && (
              <PinFromHeroButton bookingId={booking.id} />
            )}
            {canMovePin && booking.assignedHeroId != null && booking.status === "ON_THE_WAY" && isCarWash(booking) && (
              <MarkArrivedButton bookingId={booking.id} />
            )}
          </Descriptions.Item>
          {booking.customerNotes && (
            <Descriptions.Item label="Notes" span="filled">
              {booking.customerNotes}
            </Descriptions.Item>
          )}
        </Descriptions>
      </div>

      {/* Above the details on purpose: the hero is on the phone waiting. */}
      <StartOtpCard booking={booking} />

      {/* Waiting for a hero: what automatic assignment is doing about it. */}
      <AutoAssignCard booking={booking} />

      {/* Why it did or did not get a hero, after the fact. Super admin only. */}
      {isSuperAdminViewer && <DispatchReportCard bookingId={booking.id} />}

      {/* Booking Details */}
      <div>
        <Title level={5} style={{ marginBottom: 12 }}>
          Booking Details
        </Title>
        <Descriptions size="small" column={{ xs: 1, sm: 1, md: 2 }} bordered>
          <Descriptions.Item label="City">
            {booking.city?.name}
          </Descriptions.Item>
          <Descriptions.Item label="Pincode">
            {booking.servicePincode || "—"}
          </Descriptions.Item>
          <Descriptions.Item label="Service">
            {serviceNamesLabel(booking)}
          </Descriptions.Item>
          <Descriptions.Item label="Service Group">
            {serviceGroupLabel(booking)}
          </Descriptions.Item>
          <Descriptions.Item label="Scheduled Date">
            {booking.scheduledDate
              ? dayjs(booking.scheduledDate).format("DD MMM YYYY")
              : "—"}
          </Descriptions.Item>
          <Descriptions.Item label="Time Slot">
            {/* The start is what anyone reading this needs: when the hero is
                due. The end was only ever the slot's own arithmetic, and
                printing both invited it to be read as a promised finish. */}
            {booking.timeSlot ? (
              `${booking.timeSlot.name} (${formatTime12h(booking.timeSlot.fromTime)})`
            ) : booking.scheduledFromTime ? (
              formatTime12h(booking.scheduledFromTime)
            ) : booking.legacyTimeSlotLabel ? (
              <Text type="secondary" style={{ fontStyle: "italic" }}>
                {booking.legacyTimeSlotLabel} (legacy)
              </Text>
            ) : (
              "—"
            )}
          </Descriptions.Item>
          <Descriptions.Item label="Type">
            {booking.bookingType}
          </Descriptions.Item>
          <Descriptions.Item label="Assigned Hero">
            {booking.assignedHero
              ? `${booking.assignedHero.name ?? booking.assignedHero.phone} (${booking.assignedHero.phone})`
              : booking.resolvedAssignedHeroName ?? "Not assigned"}
          </Descriptions.Item>
          <Descriptions.Item label="Payment Status">
            <PaymentStatusBadge status={booking.paymentStatus} />
          </Descriptions.Item>
          {pendingRefund && (
            <Descriptions.Item label="Refund">
              <Tag color={pendingRefund === "PENDING" ? "orange" : "red"}>
                {pendingRefund === "PENDING"
                  ? "Refund pending"
                  : "Refund action required"}
              </Tag>
            </Descriptions.Item>
          )}
          {!(booking.legacyInvoiceSnapshots && booking.legacyInvoiceSnapshots.length > 0) && (
            <Descriptions.Item label="Amount">
              {Number(booking.payableTotal) === 0 && booking.legacyChargeAmount != null ? (
                <>
                  ₹{Number(booking.legacyChargeAmount).toFixed(2)}
                  <Text type="secondary" style={{ fontStyle: "italic", fontSize: 12 }}>
                    {" "}(legacy)
                  </Text>
                </>
              ) : (
                `₹${Number(booking.payableTotal).toFixed(2)}`
              )}
            </Descriptions.Item>
          )}
          {Number(booking.lunchSurgeAmount ?? 0) > 0 && (
            <Descriptions.Item label="Lunch-hour surge">
              ₹{Number(booking.lunchSurgeAmount).toFixed(2)}
              <Text type="secondary" style={{ fontSize: 12 }}> · in the amount, paid to the heroes</Text>
            </Descriptions.Item>
          )}
          {booking.couponCode && (
            <Descriptions.Item label="Coupon">
              {booking.couponCode}
            </Descriptions.Item>
          )}
          <Descriptions.Item label="Source">
            <BookingSourceField booking={booking} canEdit={!!canEditSource} />
          </Descriptions.Item>
          <Descriptions.Item label="Telecaller">
            <BookingTelecallerField booking={booking} canEdit={!!canEditSource} />
          </Descriptions.Item>
          <Descriptions.Item label="Created">
            {dayjs(booking.createdAt).format("DD MMM YYYY, HH:mm")}
          </Descriptions.Item>
          <Descriptions.Item label="Last Updated">
            {dayjs(booking.updatedAt).format("DD MMM YYYY, HH:mm")}
          </Descriptions.Item>
        </Descriptions>
      </div>

      {/* Package Visit — only present when this booking was redeemed from a
          CustomerServicePackage (creationSource "PACKAGE_VISIT"). Shows which
          plan option/pricing tier the parent package was purchased under,
          since the booking's own BookingItem line is zero-priced for a
          redemption. See docs/reference/service-booking-architecture.md §6. */}
      {booking.customerServicePackage && (
        <div>
          <Title level={5} style={{ marginBottom: 12 }}>
            Package Visit
          </Title>
          <Descriptions size="small" column={{ xs: 1, sm: 1, md: 2 }} bordered>
            <Descriptions.Item label="Package" span="filled">
              {booking.customerServicePackage.packageName}
            </Descriptions.Item>
            {booking.customerServicePackage.serviceVariant && (
              <Descriptions.Item label="Plan Option" span="filled">
                {booking.customerServicePackage.serviceVariant.name}
              </Descriptions.Item>
            )}
            <Descriptions.Item label="Visits Used">
              {booking.customerServicePackage.usedVisits} / {booking.customerServicePackage.totalVisits}
            </Descriptions.Item>
            <Descriptions.Item label="Validity">
              {booking.customerServicePackage.validityDays} days
            </Descriptions.Item>
            <Descriptions.Item label="Package Status" span="filled">
              {booking.customerServicePackage.status}
            </Descriptions.Item>
          </Descriptions>
        </div>
      )}

      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            gap: 12,
            marginBottom: 12,
            flexWrap: "wrap",
          }}
        >
          <Title level={5} style={{ margin: 0 }}>
            Payment References
          </Title>
          <Space size={12} wrap>
            {/* What it comes to, what has come in, what is left. Read off the
                server's own sum rather than added up again here, so this can
                never disagree with the badge beside it. */}
            <Text type="secondary">
              Bill <Text strong>Rs {Number(booking.payableTotal).toFixed(2)}</Text>
            </Text>
            <Text type="secondary">
              Paid <Text strong>Rs {(booking.paidTotal ?? 0).toFixed(2)}</Text>
            </Text>
            {(booking.paidByAdvance ?? 0) > 0 && (
              <Tooltip title="Part of Paid: money the customer paid in advance, put on this booking. Cancelling the booking returns it to the advance.">
                <Tag color="cyan" style={{ marginInlineEnd: 0 }}>
                  Advance Rs {(booking.paidByAdvance ?? 0).toFixed(2)}
                </Tag>
              </Tooltip>
            )}
            {(booking.dueTotal ?? 0) > 0 && (
              <Text type="warning">
                Due <Text strong>Rs {(booking.dueTotal ?? 0).toFixed(2)}</Text>
              </Text>
            )}
            {/* Due, but not from the customer: the hero took it in cash and
                hands it over in Cash Collection, which marks it paid here. */}
            {booking.cashWithHero && (
              <Tooltip title="Settle it in Cash Collection; this booking then shows it as paid.">
                <Tag color="gold" style={{ marginInlineEnd: 0 }}>
                  Cash with hero{booking.cashWithHero.heroName ? ` (${booking.cashWithHero.heroName})` : ""}: collect via Cash Collection
                </Tag>
              </Tooltip>
            )}
            {onRecordPayment && (
              <Button size="small" type="primary" ghost onClick={onRecordPayment}>
                Record payment
              </Button>
            )}
          </Space>
        </div>
        {hasLivePayments ? (
          <DataTable maxHeight={PANEL_TABLE_HEIGHT}
            rowKey="id"
            dataSource={booking.payments}
            columns={paymentColumns}
            pagination={false}
            size="small"
            scroll={{ x: 980 }}
          />
        ) : legacyInvoices.length > 0 ? (
          <>
            <DataTable maxHeight={PANEL_TABLE_HEIGHT}
              rowKey="id"
              dataSource={legacyInvoices}
              columns={legacyInvoiceColumns}
              pagination={false}
              size="small"
              scroll={{ x: 980 }}
            />
            {billingNote && (
              <Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 6 }}>
                Billed to: {billingNote.billingName ?? booking.customerName}
                {billingNote.billingAddress ? `, ${billingNote.billingAddress}` : ""}
              </Text>
            )}
          </>
        ) : (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="No payment records yet"
          />
        )}
      </div>

      <div>
        <Title level={5} style={{ marginBottom: 12 }}>
          Working Team
        </Title>
        <Descriptions size="small" column={1} bordered>
          <Descriptions.Item label="Primary Hero">
            {booking.assignedHero
              ? `${booking.assignedHero.name ?? "Hero"} (${booking.assignedHero.phone})`
              : booking.resolvedAssignedHeroName ?? "Not assigned"}
          </Descriptions.Item>
          <Descriptions.Item
            label={`Team Members${(booking.requiredWorkerCount ?? 1) > 1 ? ` (job takes ${booking.requiredWorkerCount})` : ""}`}
          >
            {(() => {
              // Who worked it, apart from who was taken off. Listing everybody
              // together made a three-hero job read as four when the office had
              // swapped one member out.
              const members = booking.teamMembers ?? [];
              const working = members.filter((m) => m.status === "ACTIVE" || m.status === "COMPLETED");
              const off = members.filter((m) => m.status !== "ACTIVE" && m.status !== "COMPLETED");
              const label = (m: (typeof members)[number]) =>
                `${m.hero.name ?? m.hero.phone}${m.hero.hub?.name ? ` · ${m.hero.hub.name}` : ""}`;
              if (members.length === 0) return <Text type="secondary">No joined team members</Text>;
              return (
                <Space direction="vertical" size={4}>
                  {working.length > 0 ? (
                    <Space size={[8, 8]} wrap>
                      {working.map((member) => (
                        <Badge key={member.id} color={member.status === "ACTIVE" ? "green" : "blue"} text={label(member)} />
                      ))}
                    </Space>
                  ) : (
                    <Text type="secondary">No one on the team now</Text>
                  )}
                  {off.length > 0 && (
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      Taken off the team: {off.map((m) => <Text key={m.id} delete type="secondary">{label(m)}</Text>).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, ", ", el] : [el]), [])}
                    </Text>
                  )}
                </Space>
              );
            })()}
          </Descriptions.Item>
        </Descriptions>
      </div>

      {/* Items */}
      {serviceRows.length > 0 && (
        <div>
          <Title level={5} style={{ marginBottom: 12 }}>
            Services
          </Title>
          <DataTable maxHeight={PANEL_TABLE_HEIGHT}
            rowKey={(row: { id?: number; key?: string }) => row.id ?? row.key ?? ""}
            dataSource={serviceRows}
            columns={itemColumns}
            pagination={false}
            size="small"
            summary={() => (
              <Table.Summary fixed>
                <Table.Summary.Row>
                  <Table.Summary.Cell index={0} colSpan={3}>
                    <Text strong>Total</Text>
                  </Table.Summary.Cell>
                  <Table.Summary.Cell index={1}>
                    <Text strong>
                      ₹{Number(booking.payableTotal).toFixed(2)}
                    </Text>
                  </Table.Summary.Cell>
                </Table.Summary.Row>
              </Table.Summary>
            )}
          />
        </div>
      )}

      {/* Work Photos (before / after) */}
      {(booking.beforePhotoUrl || booking.afterPhotoUrl) && (
        <div>
          <Title level={5} style={{ marginBottom: 12 }}>
            Work Photos
          </Title>
          <Image.PreviewGroup>
            <div style={{ display: "flex", gap: 16 }}>
              <div style={{ flex: 1 }}>
                <Text
                  type="secondary"
                  style={{ fontSize: 12, display: "block", marginBottom: 6 }}
                >
                  Before
                </Text>
                {booking.beforePhotoUrl ? (
                  <Image
                    src={booking.beforePhotoUrl}
                    height={160}
                    width="100%"
                    style={{ objectFit: "cover", borderRadius: 8 }}
                    alt="Before"
                  />
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Not uploaded"
                  />
                )}
              </div>
              <div style={{ flex: 1 }}>
                <Text
                  type="secondary"
                  style={{ fontSize: 12, display: "block", marginBottom: 6 }}
                >
                  After
                </Text>
                {booking.afterPhotoUrl ? (
                  <Image
                    src={booking.afterPhotoUrl}
                    height={160}
                    width="100%"
                    style={{ objectFit: "cover", borderRadius: 8 }}
                    alt="After"
                  />
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="Not uploaded"
                  />
                )}
              </div>
            </div>
          </Image.PreviewGroup>
        </div>
      )}

      {/* Status History */}
      {combinedTimelineEntries.length > 0 && (
        <div>
          <Title level={5} style={{ marginBottom: 12 }}>
            Status History
          </Title>
          <Timeline
            items={combinedTimelineEntries.map((entry) => ({
              content:
                entry.kind === "status" ? (
                  <div>
                    <div>
                      {entry.entry.reasonCode && OFFER_OUTCOME_TAGS[entry.entry.reasonCode] ? (
                        <Tag color={OFFER_OUTCOME_TAGS[entry.entry.reasonCode].color}>
                          {OFFER_OUTCOME_TAGS[entry.entry.reasonCode].label}
                        </Tag>
                      ) : (
                        <>
                          {entry.entry.fromStatus && <Tag>{entry.entry.fromStatus}</Tag>}
                          {entry.entry.fromStatus && "→ "}
                          <Tag color="purple">{entry.entry.toStatus}</Tag>
                        </>
                      )}
                    </div>
                    {entry.entry.message && (
                      <Text type="secondary" style={{ fontSize: 12 }}>
                        {entry.entry.message}
                      </Text>
                    )}
                    <div style={{ fontSize: 11, color: "var(--jf-text-muted)", marginTop: 2 }}>
                      {dayjs(entry.entry.createdAt).format("DD MMM YYYY, HH:mm")}
                      {` · ${entry.entry.actorType} · ${entry.entry.source}`}
                      {entry.entry.reasonCode && ` · ${entry.entry.reasonCode}`}
                      {entry.entry.changedByUser && ` · ${entry.entry.changedByUser.name}`}
                      {entry.entry.changedByHero && ` · Hero: ${entry.entry.changedByHero.name}`}
                    </div>
                  </div>
                ) : (
                  <div>
                    <div>
                      <Tag>{entry.action ?? "—"}</Tag>
                    </div>
                    <div style={{ fontSize: 11, color: "var(--jf-text-muted)", marginTop: 2 }}>
                      {entry.timestamp.format("DD MMM YYYY, HH:mm")}
                      {entry.by && ` · ${entry.by}`}
                      {entry.msg && ` · ${entry.msg}`}
                    </div>
                  </div>
                ),
            }))}
          />
        </div>
      )}

      {/* Visit History — the smallest generic unification available today:
          renders for any booking with more than one source of recorded
          visits, regardless of where that data came from (currently always
          LegacyBookingVisit rows, since no live multi-visit/subscription
          data exists yet — see prompt14-changes.md Step 1b). Deliberately
          not gated on creationSource, so this stops being a "legacy-only"
          section the moment a live equivalent produces the same shape. */}
      {booking.legacyVisits && booking.legacyVisits.length > 0 && (
          <div>
            <Title level={5} style={{ marginBottom: 12 }}>
              Visit History
            </Title>
            <DataTable maxHeight={PANEL_TABLE_HEIGHT}
              size="small"
              rowKey="id"
              pagination={false}
              dataSource={booking.legacyVisits}
              columns={[
                {
                  title: "Visit Date",
                  dataIndex: "visitDate",
                  render: (v: string) => dayjs(v).format("DD MMM YYYY"),
                },
                {
                  title: "Status",
                  dataIndex: "status",
                  render: (status: string) => <Tag color="default">{status}</Tag>,
                },
                {
                  title: "Hero",
                  render: (_, visit) =>
                    visit.matchedHero ? (
                      <span>
                        {visit.matchedHero.name ?? visit.matchedHero.phone}
                      </span>
                    ) : (
                      <Text type="secondary">
                        {`Unresolved (legacy driver id: ${visit.legacyDriverId ?? "—"})`}
                      </Text>
                    ),
                },
                {
                  title: "Type",
                  render: (_, visit) => (
                    <Space size={4}>
                      {visit.transType && <Tag style={{ fontSize: 10 }}>{visit.transType}</Tag>}
                      {visit.suType && <Tag style={{ fontSize: 10 }}>{visit.suType}</Tag>}
                    </Space>
                  ),
                },
              ]}
            />
          </div>
        )}

    </div>
  );
}

/** Past these the pin no longer sends anyone anywhere. */
const PIN_LOCKED_STATUSES = ["COMPLETED", "CANCELLED", "REFUNDED", "LEGACY_ARCHIVED"];

/**
 * Types the pin in by hand: "25.614998, 85.095621" or a Google Maps link.
 *
 * For when the pin is wrong and the hero's own location cannot be used —
 * a phone running a fake-GPS app is refused by "Set pin to where the hero
 * is", and Google's guess for a lane like Machli Gali can be 200 m out. The
 * hero app re-reads the pin every few seconds, so "I've arrived" follows it.
 * Recorded in the booking's history with where the pin was before.
 */
function ManualPinButton({ booking }: { booking: Booking }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const pin = parsePin(text.trim());
  const mutation = useMutation({
    mutationFn: () => updateBooking(booking.id, {
      latitude: pin!.latitude,
      longitude: pin!.longitude,
      version: booking.version,
    }),
    onSuccess: () => {
      void message.success("Pin updated. The hero app picks it up in a few seconds.");
      setOpen(false);
      setText("");
      void queryClient.invalidateQueries({ queryKey: ["booking", booking.id] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Could not update the pin")),
  });
  return (
    <div style={{ marginTop: 6 }}>
      <Button size="small" onClick={() => setOpen(true)}>
        Enter pin manually
      </Button>
      <Modal
        title="Enter the correct pin"
        open={open}
        okText="Save pin"
        okButtonProps={{ disabled: !pin, loading: mutation.isPending }}
        onOk={() => mutation.mutate()}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Text type="secondary">
          Paste the coordinates of the customer&apos;s door, e.g. 25.614998, 85.095621, or a Google Maps link to it.
          The hero navigates to this pin and &quot;I&apos;ve arrived&quot; is checked against it.
        </Text>
        <Input
          style={{ marginTop: 12 }}
          autoFocus
          allowClear
          placeholder="25.614998, 85.095621"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPressEnter={() => pin && mutation.mutate()}
          status={text.trim() && !pin ? "error" : undefined}
        />
        {text.trim() && !pin && (
          <Text type="danger" style={{ display: "block", marginTop: 6 }}>
            Not a location. Use &quot;latitude, longitude&quot; or a Google Maps link with the coordinates in it.
          </Text>
        )}
        {pin && (
          <div style={{ marginTop: 6 }}>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${pin.latitude},${pin.longitude}`}
              target="_blank"
              rel="noreferrer"
            >
              Check {pin.latitude.toFixed(6)}, {pin.longitude.toFixed(6)} on Google Maps
            </a>
          </div>
        )}
      </Modal>
    </div>
  );
}

/**
 * The hero is at the right door and the app says they are 200 m away: the
 * customer's pin is wrong. One click moves it to where the hero is standing,
 * read on the server from their latest location, and the hero can then mark
 * arrived. Recorded in the booking's history with where the pin was before.
 */
function PinFromHeroButton({ bookingId }: { bookingId: number }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: () => setBookingPinFromHero(bookingId),
    onSuccess: () => {
      void message.success("Pin moved to where the hero is. They can mark arrived now.");
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Could not move the pin")),
  });
  return (
    <div style={{ marginTop: 6 }}>
      <Popconfirm
        title="Move the pin to where the hero is?"
        description="Only when the hero is at the right door. Their current location becomes this booking's pin."
        okText="Move pin"
        onConfirm={() => mutation.mutate()}
      >
        <Button size="small" loading={mutation.isPending}>
          Set pin to where the hero is
        </Button>
      </Popconfirm>
    </div>
  );
}

/**
 * Instant Car Cleaning (14), Daily Car Wash Plan (82) and Alternate Day Car
 * Wash Plan (83) — the services the backend lets the office mark arrived for
 * (officeMarkArrived in hero-bookings.service.ts). The server checks again.
 */
const OFFICE_ARRIVAL_SERVICE_IDS = [14, 82, 83];

function isCarWash(booking: Booking) {
  const serviceIds = [
    ...(booking.items ?? []).map((item) => item.serviceId ?? item.service?.id),
    booking.customerServicePackage?.serviceId,
  ];
  return serviceIds.some((id) => id != null && OFFICE_ARRIVAL_SERVICE_IDS.includes(id));
}

/**
 * A car is washed where it is parked, often well away from the customer's pin,
 * and a hero's GPS under a building can be hundreds of metres out. When the
 * hero is at the car and the app still says they are far away, the office
 * marks them arrived: same start code and arrival time as the hero's own, with
 * the reason kept in the booking's history.
 */
function MarkArrivedButton({ bookingId }: { bookingId: number }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: () => markBookingArrived(bookingId, reason.trim()),
    onSuccess: () => {
      void message.success("Hero marked arrived. Their app moves on to starting the job.");
      setOpen(false);
      setReason("");
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Could not mark the hero arrived")),
  });
  return (
    <div style={{ marginTop: 6 }}>
      <Button size="small" type="primary" ghost onClick={() => setOpen(true)}>
        Mark hero arrived
      </Button>
      <Modal
        title="Mark the hero arrived?"
        open={open}
        okText="Mark arrived"
        okButtonProps={{ disabled: !reason.trim(), loading: mutation.isPending }}
        onOk={() => mutation.mutate()}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Text type="secondary">
          Only when you have confirmed the hero is at the car, by calling the hero or the customer.
          The distance check is skipped and this is recorded against your name.
        </Text>
        <Input.TextArea
          style={{ marginTop: 12 }}
          rows={2}
          maxLength={300}
          placeholder="Why, e.g. Customer confirmed on call, car is in the basement"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}

/**
 * Why, when and by whom a cancelled booking was cancelled, at the top of the
 * booking rather than somewhere down its history.
 */
function CancellationNote({ booking }: { booking: Booking }) {
  if (booking.status !== "CANCELLED") return null;
  const entry = [...(booking.statusHistory ?? [])].reverse().find((row) => row.toStatus === "CANCELLED");
  const reason = entry?.reasonText ?? entry?.message;
  const who = entry?.changedByUser?.name
    ?? (entry?.actorType === "CUSTOMER" ? "the customer"
      : entry?.actorType === "HERO" ? (entry.changedByHero?.name ?? "the hero")
        : entry?.actorType === "SYSTEM" ? "the system" : "the office");
  return (
    <Alert
      type="error"
      showIcon
      message={`Cancelled${entry ? ` on ${dayjs(entry.createdAt).format("DD MMM YYYY, h:mm A")} by ${who}` : ""}`}
      description={reason ? <Text>Reason: {reason}</Text> : <Text type="secondary">No reason was recorded.</Text>}
    />
  );
}

function ReferenceText({ value }: { value?: string }) {
  if (!value) return <Text type="secondary">—</Text>;
  return (
    <Text
      copyable={{ text: value }}
      style={{
        display: "inline-block",
        maxWidth: 220,
        whiteSpace: "normal",
        overflowWrap: "anywhere",
        lineHeight: 1.35,
      }}
    >
      {value}
    </Text>
  );
}

/**
 * Where the hero is sent, as coordinates and a link to the map.
 *
 * The drawer showed only the address text, so nobody could tell whether a
 * booking carried a pin at all. It matters: the hero can only mark arrived
 * within the arrival radius of this point, and a booking without one leaves
 * them unable to start the job. Said plainly when it is missing.
 */
function LocationPin({ latitude, longitude }: { latitude?: string | number | null; longitude?: string | number | null }) {
  const lat = latitude == null || latitude === "" ? NaN : Number(latitude);
  const lng = longitude == null || longitude === "" ? NaN : Number(longitude);
  const pinned = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
  if (!pinned) {
    return (
      <Text type="danger">
        No location pin on this booking, so the hero will not be able to mark arrived.
      </Text>
    );
  }
  return (
    <span>
      <Text copyable={{ text: `${lat.toFixed(6)}, ${lng.toFixed(6)}` }}>
        {lat.toFixed(6)}, {lng.toFixed(6)}
      </Text>
      {" · "}
      <a href={`https://www.google.com/maps?q=${lat},${lng}`} target="_blank" rel="noopener noreferrer">
        Open in Google Maps
      </a>
    </span>
  );
}

/**
 * The telecaller this booking is credited to in Telecalling's Team report.
 * Whoever may correct the source may change it, at any status, or clear it;
 * the server keeps a trail of each change.
 */
function BookingTelecallerField({ booking, canEdit }: { booking: Booking; canEdit: boolean }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const telecallers = useQuery({
    queryKey: ["bookings", "telecallers"],
    queryFn: listBookingTelecallers,
    enabled: canEdit,
    staleTime: 300_000,
  });
  const mutation = useMutation({
    mutationFn: (id: number | null) => setBookingTelecaller(booking.id, id),
    onSuccess: () => {
      void message.success("Telecaller updated");
      void queryClient.invalidateQueries({ queryKey: ["booking", booking.id] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["telecalling", "report"] });
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Could not update the telecaller")),
  });
  if (!canEdit) return <Text>{booking.telecaller?.name ?? "—"}</Text>;
  // Someone no longer on a campaign stays visible as the current value.
  const options = (telecallers.data ?? []).map((t) => ({ value: t.id, label: t.name }));
  if (booking.telecaller && !options.some((o) => o.value === booking.telecaller!.id)) {
    options.unshift({ value: booking.telecaller.id, label: booking.telecaller.name });
  }
  return (
    <Select
      size="small"
      allowClear
      showSearch
      optionFilterProp="label"
      style={{ minWidth: 180 }}
      placeholder="None"
      value={booking.telecallerId ?? undefined}
      loading={telecallers.isLoading || mutation.isPending}
      disabled={mutation.isPending}
      options={options}
      onChange={(value?: number) => mutation.mutate(value ?? null)}
    />
  );
}

/**
 * Where this booking came from. Shown as a tag; the office (bookings.edit) can
 * correct it at any status, since the same customer can come back through
 * another door. The server keeps a trail of each change.
 */
function BookingSourceField({ booking, canEdit }: { booking: Booking; canEdit: boolean }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (source: LeadSource) => setBookingSource(booking.id, source),
    onSuccess: () => {
      void message.success("Source updated");
      void queryClient.invalidateQueries({ queryKey: ["booking", booking.id] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
    onError: (err: unknown) => void message.error(getApiErrorMessage(err, "Could not update the source")),
  });
  if (!canEdit) return <LeadSourceTag source={booking.bookingSource} />;
  return (
    <Select
      size="small"
      style={{ minWidth: 140 }}
      placeholder="Not set"
      value={isLeadSource(booking.bookingSource) ? booking.bookingSource : undefined}
      loading={mutation.isPending}
      disabled={mutation.isPending}
      options={OFFICE_SOURCE_OPTIONS}
      onChange={(value: LeadSource) => mutation.mutate(value)}
    />
  );
}
