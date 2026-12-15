"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Alert, Descriptions, Divider, Input, InputNumber, Modal, Space, Table, Tag, Typography } from "antd";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  listBillRevisions, reviseBookingBill,
  type BillRevision,
} from "../services/bookings-service";
import type { Booking } from "../types";

const { Text } = Typography;

const rupees = (value: number) =>
  `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Rewriting a bill after the job was quoted.
 *
 * Work grows on site: a ₹799 clean turns out to be three rooms and a balcony.
 * Until this existed the price froze the moment the hero finished, and there
 * was no way to say the job had come to something else.
 *
 * The office thinks in two different numbers depending on who is asking — "the
 * work was ₹1,600" and "the customer pays ₹1,600" are both things people say
 * and they are not the same figure once GST is on it. Both are editable here
 * and each keeps the other in step, so nobody has to do the arithmetic and
 * nobody can save a total they did not mean.
 */
export function ReviseBillModal({
  booking,
  open,
  onClose,
}: {
  booking: Booking | null;
  open: boolean;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();

  const current = useMemo(() => {
    const subtotal = Number(booking?.subtotal ?? 0);
    const taxTotal = Number(booking?.taxTotal ?? 0);
    const payableTotal = Number(booking?.payableTotal ?? 0);
    // The rate this booking was actually billed at, not a rate from settings —
    // an old booking must not be silently re-taxed at today's number.
    const taxRate = subtotal > 0 ? taxTotal / subtotal : 0;
    return { subtotal, taxTotal, payableTotal, taxRate };
  }, [booking]);

  // Starts where the booking already is, so the office edits a figure rather
  // than types one from nothing. Initialised once rather than reset in an
  // effect: the drawer unmounts this modal when it closes, so every opening is
  // already a fresh form.
  const [subtotal, setSubtotal] = useState<number | null>(
    () => Number(booking?.subtotal ?? 0) || null,
  );
  const [reason, setReason] = useState("");

  const { data: revisions = [] } = useQuery({
    queryKey: ["booking-bill-revisions", booking?.id],
    queryFn: () => listBillRevisions(booking!.id),
    enabled: open && Boolean(booking),
  });

  const nextSubtotal = subtotal ?? 0;
  const nextTax = round(nextSubtotal * current.taxRate);
  const nextPayable = round(nextSubtotal + nextTax);

  // paidByAdvance is money from the customer's advances, which finalPaid
  // (only what was collected on the job or online) does not include.
  const paidSoFar = round(
    Number(booking?.advancePaid ?? 0) + Number(booking?.finalPaid ?? 0) + Number(booking?.paidByAdvance ?? 0),
  );
  const outstanding = Math.max(0, round(nextPayable - paidSoFar));
  const difference = round(nextPayable - current.payableTotal);

  const save = useMutation({
    mutationFn: () =>
      reviseBookingBill(booking!.id, {
        subtotal: nextSubtotal,
        taxTotal: nextTax,
        payableTotal: nextPayable,
        reason: reason.trim(),
      }),
    onSuccess: (result) => {
      void message.success(
        result.outstanding > 0
          ? `Bill is now ${rupees(result.payableTotal)}. ${rupees(result.outstanding)} still to collect.`
          : `Bill is now ${rupees(result.payableTotal)}. Nothing left to collect.`,
        7,
      );
      if (result.commissionDelta > 0) {
        void message.info(
          `Hero commission topped up by ${rupees(result.commissionDelta)}.`,
          7,
        );
      }
      if (result.commissionNeedsAttention) {
        void message.warning(
          `The hero has been paid ${rupees(Math.abs(result.commissionDelta))} more commission than this bill now earns. ` +
            "It has not been taken back — raise a penalty if that is what you mean.",
          12,
        );
      }
      void qc.invalidateQueries({ queryKey: ["booking", booking?.id] });
      void qc.invalidateQueries({ queryKey: ["bookings"] });
      void qc.invalidateQueries({ queryKey: ["booking-bill-revisions", booking?.id] });
      onClose();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not revise the bill"), 8),
  });

  const changed = nextPayable !== current.payableTotal;
  const canSave = changed && nextSubtotal > 0 && reason.trim().length >= 3;

  return (
    <Modal
      title={booking ? `Revise bill · ${booking.bookingNo}` : "Revise bill"}
      open={open}
      onCancel={onClose}
      onOk={() => save.mutate()}
      okText="Save new bill"
      okButtonProps={{ disabled: !canSave }}
      confirmLoading={save.isPending}
      width={620}
      destroyOnHidden
    >
      {booking ? (
        <>
          <Descriptions size="small" column={2} style={{ marginBottom: 16 }}>
            <Descriptions.Item label="Bill now">{rupees(current.payableTotal)}</Descriptions.Item>
            <Descriptions.Item label="Already paid">{rupees(paidSoFar)}</Descriptions.Item>
          </Descriptions>

          <Space direction="vertical" size={12} style={{ width: "100%" }}>
            <div>
              <Text>Work amount, before tax</Text>
              <InputNumber
                value={subtotal}
                onChange={setSubtotal}
                min={0}
                style={{ width: "100%" }}
                prefix="₹"
                placeholder="What the job actually came to"
              />
            </div>
            <div>
              <Text>Total the customer pays</Text>
              <InputNumber
                value={nextPayable}
                // Typed the other way round: an office that thinks in the
                // final figure should not have to divide by 1.05 in its head.
                onChange={(value) =>
                  setSubtotal(value == null ? null : round(value / (1 + current.taxRate)))
                }
                min={0}
                style={{ width: "100%" }}
                prefix="₹"
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                {current.taxRate > 0
                  ? `Includes ${rupees(nextTax)} tax, at the ${(current.taxRate * 100).toFixed(2)}% this booking was billed at.`
                  : "This booking carries no tax, so nothing is added."}
              </Text>
            </div>
          </Space>

          {changed ? (
            <Alert
              style={{ marginTop: 16 }}
              type={difference > 0 ? "info" : "warning"}
              showIcon
              message={
                difference > 0
                  ? `Bill goes up by ${rupees(difference)}`
                  : `Bill comes down by ${rupees(Math.abs(difference))}`
              }
              description={
                <Space direction="vertical" size={2}>
                  <span>
                    {outstanding > 0
                      ? `The hero's scanner will ask for ${rupees(outstanding)}.`
                      : "Nothing left to collect — the customer has already paid this much or more."}
                  </span>
                  <span>
                    {difference > 0
                      ? "The hero's commission is topped up by the difference."
                      : "The hero's commission is not taken back automatically. You will be told what it comes to."}
                  </span>
                </Space>
              }
            />
          ) : null}

          <div style={{ marginTop: 16 }}>
            <Text>Why is it changing?</Text>
            <Input.TextArea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="Three rooms instead of one, balcony added on site…"
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              Kept with both figures and your name. A price that changes with nothing on the record
              is one nobody can explain to the customer later.
            </Text>
          </div>

          {revisions.length > 0 ? (
            <>
              <Divider style={{ marginTop: 20, marginBottom: 12 }}>Earlier revisions</Divider>
              <Table<BillRevision>
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={revisions}
                columns={[
                  {
                    title: "When",
                    dataIndex: "createdAt",
                    width: 110,
                    render: (at: string) => dayjs(at).format("DD MMM YYYY"),
                  },
                  {
                    title: "Change",
                    width: 170,
                    render: (_: unknown, row: BillRevision) => (
                      <Space size={4}>
                        <Text delete type="secondary">{rupees(Number(row.previousPayableTotal))}</Text>
                        <Text>→</Text>
                        <Text strong>{rupees(Number(row.newPayableTotal))}</Text>
                      </Space>
                    ),
                  },
                  {
                    title: "Reason / by",
                    render: (_: unknown, row: BillRevision) => (
                      <div>
                        <div style={{ fontSize: 12 }}>{row.reason}</div>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                          {row.createdBy?.name ?? "System"}
                          {" · "}
                          <Tag style={{ marginInlineEnd: 0 }}>{row.bookingStatus.replace(/_/g, " ")}</Tag>
                        </Text>
                      </div>
                    ),
                  },
                ]}
              />
            </>
          ) : null}
        </>
      ) : null}
    </Modal>
  );
}
