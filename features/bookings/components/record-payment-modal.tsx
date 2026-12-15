"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { App, Alert, Button, DatePicker, Descriptions, Form, InputNumber, Input, Modal, Select, Space, Typography } from "antd";
import { SafetyCertificateOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { lookupZohoPayment, recordBookingPayment, putAdvanceOnBooking } from "../services/bookings-service";
import type { ZohoPaymentLookup } from "../types";

const { Text } = Typography;
const { Option } = Select;

interface Props {
  bookingId: number;
  bookingNo: string;
  customerId?: number;
  /** What the booking is for. */
  payableTotal: number;
  /** Taken so far, as the server adds it up. */
  paidTotal: number;
  open: boolean;
  onClose: () => void;
}

const money = (value: number) => Math.round(value * 100) / 100;
const METHOD_LABEL: Record<string, string> = { UPI: "UPI", CARD: "Card", NET_BANKING: "Net banking", OTHER: "Other" };
const apiMessage = (err: unknown) => (err as { response?: { data?: { message?: string } } })?.response?.data?.message;

/**
 * Writing down money taken against a booking.
 *
 * One of these per instalment, which is how the bigger offline jobs are
 * actually paid: half on the day, the rest at the end of the month. Each row
 * carries its own date and method, and the booking's payment status follows
 * from their sum — so nobody types "part paid" anywhere, it simply is.
 *
 * The date defaults to today but is editable, because the office writes these
 * down after the fact and the day the money changed hands is the one that
 * belongs on the record, not the day somebody got round to entering it.
 *
 * Zoho Payments is not taken on the operator's word: the payment or payment
 * link ID is checked with Zoho first, the amount cannot pass what Zoho
 * received, and a Zoho payment already on a booking cannot be recorded again.
 * The server checks all of it again when the payment is saved.
 *
 * A Zoho payment that was an advance is already on record, as the advance's
 * receipt. What is left of it is offered here instead, to put on this booking.
 */
export function RecordPaymentModal({
  bookingId, bookingNo, customerId, payableTotal, paidTotal, open, onClose,
}: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const method = Form.useWatch("method", form);
  const isZoho = method === "ZOHO";
  const [zoho, setZoho] = useState<ZohoPaymentLookup | null>(null);
  const [zohoError, setZohoError] = useState<string | null>(null);

  const due = money(Math.max(0, payableTotal - paidTotal));
  const zohoUsable = !!zoho && zoho.succeeded && zoho.alreadyRecorded.length === 0;

  const lookup = useMutation({
    mutationFn: (id: string) => lookupZohoPayment(id),
    onSuccess: (found) => {
      setZoho(found);
      setZohoError(null);
      if (found.succeeded && found.alreadyRecorded.length === 0) {
        // What Zoho received, up to what is still owed.
        form.setFieldValue("amount", money(Math.min(due, found.amount)));
        if (found.paidAt) form.setFieldValue("paidAt", dayjs(found.paidAt));
        void form.validateFields(["amount"]).catch(() => undefined);
      }
    },
    onError: (err: unknown) => {
      setZoho(null);
      setZohoError(apiMessage(err) ?? "Could not reach Zoho.");
    },
  });

  // The checked payment was this customer's advance, with something left to use.
  const advance = zoho?.advance && zoho.advance.remaining > 0.005 ? zoho.advance : null;
  const advanceFits = !!advance && !!customerId && advance.customerId === customerId;
  const applyAdvance = useMutation({
    mutationFn: (advanceId: number) => putAdvanceOnBooking({ advanceId, bookingId }),
    onSuccess: (r) => {
      void message.success(
        `₹${r.applied.toFixed(2)} from the advance put on ${bookingNo}.`
          + (r.movedToWallet > 0 ? ` ₹${r.movedToWallet.toFixed(2)} left over went to the customer's wallet.` : "")
          + (r.due > 0 ? ` ₹${r.due.toFixed(2)} still due.` : " Nothing left to pay."),
      );
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      onClose();
    },
    onError: (err: unknown) => {
      void message.error(apiMessage(err) ?? "Could not use the advance");
    },
  });

  const mutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      recordBookingPayment({
        bookingId,
        customerId,
        amount: Number(values["amount"]),
        method: values["method"] as string,
        paidAt: values["paidAt"]
          ? dayjs(values["paidAt"] as string).toISOString()
          : new Date().toISOString(),
        reference: isZoho ? undefined : (values["reference"] as string) || undefined,
        notes: (values["notes"] as string) || undefined,
        // The ID as typed: the server asks Zoho again, payment first, then link.
        zohoId: isZoho ? String(values["zohoId"] ?? "").trim() : undefined,
      }),
    onSuccess: () => {
      void message.success(isZoho ? "Zoho payment recorded" : "Payment recorded");
      void queryClient.invalidateQueries({ queryKey: ["booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      onClose();
    },
    onError: (err: unknown) => {
      void message.error(apiMessage(err) ?? "Could not record this payment");
    },
  });

  const checkZoho = () => {
    const id = String(form.getFieldValue("zohoId") ?? "").trim();
    if (!id) {
      setZohoError("Enter the Zoho payment ID or payment link ID first.");
      return;
    }
    lookup.mutate(id);
  };

  return (
    <Modal
      title={`Record a payment · ${bookingNo}`}
      open={open}
      onCancel={onClose}
      okText={isZoho ? "Record Zoho payment" : "Record payment"}
      // Nothing owed, nothing to record. Leaving the button live on a settled
      // booking is how ₹300 landed on top of a ₹667.50 bill. A Zoho payment
      // also waits until Zoho has confirmed it.
      okButtonProps={{ loading: mutation.isPending, disabled: due <= 0 || (isZoho && !zohoUsable) }}
      onOk={() => form.submit()}
      destroyOnHidden
    >
      <Alert
        type={due > 0 ? "warning" : "success"}
        showIcon
        style={{ marginBottom: 16 }}
        title={
          <Text>
            Bill ₹{payableTotal.toFixed(2)} · paid ₹{paidTotal.toFixed(2)} ·{" "}
            <Text strong>{due > 0 ? `₹${due.toFixed(2)} still due` : "nothing due"}</Text>
          </Text>
        }
      />

      {/* Nothing owed, so nothing to fill in. The form used to stay on screen
          with a required amount field that went red the moment it was looked
          at — a booking settled in full, telling the operator off for not
          paying it again, beside a button that could not be pressed. */}
      {due <= 0 ? (
        <Text type="secondary">
          This booking is settled. There is no payment left to record against it.
        </Text>
      ) : (
      <Form
        form={form}
        layout="vertical"
        // Pre-filled with what is owed, which is what a single full payment is.
        // An instalment is the operator typing over it.
        initialValues={{ amount: due > 0 ? due : undefined, method: "CASH", paidAt: dayjs() }}
        onFinish={(values) => mutation.mutate(values)}
        onValuesChange={(changed) => {
          // A different ID, or leaving Zoho, means the check has to be done again.
          if ("zohoId" in changed || ("method" in changed && changed["method"] !== "ZOHO")) {
            setZoho(null);
            setZohoError(null);
          }
        }}
      >
        <Form.Item
          name="amount"
          label="Amount taken"
          rules={[
            { required: true, message: "Required" },
            {
              // Checked here and again on the server. A typed digit too many is
              // the likeliest mistake on this form, and a booking recorded as
              // paid ten times over is money the reports carry until somebody
              // happens to notice.
              validator: (_, value) => {
                const amount = Number(value);
                if (!(amount > 0)) {
                  return Promise.reject(new Error("Must be more than zero"));
                }
                if (due <= 0) {
                  return Promise.reject(
                    new Error("This booking is already paid in full. To take more, correct the bill first."),
                  );
                }
                if (amount > due + 0.005) {
                  return Promise.reject(
                    new Error(`Only ₹${due.toFixed(2)} is still due on this booking.`),
                  );
                }
                if (isZoho && zoho && amount > zoho.amount + 0.005) {
                  return Promise.reject(new Error(`Zoho received ₹${zoho.amount.toFixed(2)} on this payment.`));
                }
                return Promise.resolve();
              },
            },
          ]}
          extra={
            due > 0
              ? `Leave it as ₹${due.toFixed(2)} to settle in full, or type less for an instalment.`
              : undefined
          }
        >
          <InputNumber min={0} max={due > 0 ? due : 0} style={{ width: "100%" }} prefix="₹" />
        </Form.Item>

        <Form.Item name="method" label="How it was paid" rules={[{ required: true }]}>
          <Select>
            <Option value="CASH">Cash</Option>
            <Option value="UPI">UPI</Option>
            <Option value="CARD">Card</Option>
            <Option value="NET_BANKING">Bank transfer / net banking</Option>
            <Option value="ZOHO">Zoho Payments</Option>
            <Option value="OTHER">Other online</Option>
          </Select>
        </Form.Item>

        <Form.Item
          name="paidAt"
          label="When the money changed hands"
          rules={[{ required: true, message: "Required" }]}
          extra={
            isZoho
              ? "Filled from Zoho once checked; Zoho's own time is what is saved."
              : "Not when you are entering it — the date on the record is the date it was paid."
          }
        >
          <DatePicker
            showTime={{ format: "HH:mm" }}
            format="DD MMM YYYY HH:mm"
            style={{ width: "100%" }}
            disabledDate={(d) => d.isAfter(dayjs(), "day")}
          />
        </Form.Item>

        {isZoho ? (
          <Form.Item
            label="Zoho payment ID or payment link ID"
            required
            extra="From the Zoho Payments console: Payments → the payment, or Payment Links → the link."
          >
            <Space.Compact style={{ width: "100%" }}>
              <Form.Item name="zohoId" noStyle>
                <Input placeholder="e.g. 2883000000123456" onPressEnter={(e) => { e.preventDefault(); checkZoho(); }} />
              </Form.Item>
              <Button icon={<SafetyCertificateOutlined />} loading={lookup.isPending} onClick={checkZoho}>
                Check with Zoho
              </Button>
            </Space.Compact>
          </Form.Item>
        ) : (
          <Form.Item name="reference" label="Reference">
            <Input placeholder="UPI reference, receipt number — optional" />
          </Form.Item>
        )}
        <Form.Item name="notes" label="Note">
          <Input.TextArea rows={2} placeholder="e.g. First instalment, balance agreed for month end" />
        </Form.Item>

        {isZoho && zohoError ? <Alert type="error" showIcon title={zohoError} style={{ gridColumn: "1 / -1" }} /> : null}
        {isZoho && advance ? (
          <Alert
            style={{ gridColumn: "1 / -1" }}
            showIcon
            type={advanceFits ? "info" : "warning"}
            title={
              advanceFits
                ? `This was advance #${advance.id}, paid by this customer. ₹${advance.remaining.toFixed(2)} of it is still unused.`
                : customerId
                  ? `This was advance #${advance.id}, paid by a different customer from this booking's.`
                  : `This was advance #${advance.id}, but this booking has no customer account to match it to.`
            }
            description={
              advanceFits ? (
                <Space orientation="vertical" size={8}>
                  <Text type="secondary">
                    Put it on {bookingNo} instead of recording it again.
                    {advance.remaining > due + 0.005
                      ? ` The booking takes ₹${due.toFixed(2)}; the other ₹${money(advance.remaining - due).toFixed(2)} stays the customer's, for later.`
                      : ""}
                  </Text>
                  <Button type="primary" loading={applyAdvance.isPending} onClick={() => applyAdvance.mutate(advance.id)}>
                    Use ₹{Math.min(advance.remaining, due).toFixed(2)} of the advance on {bookingNo}
                  </Button>
                </Space>
              ) : (
                <Text type="secondary">An advance can only go on a booking of the customer who paid it.</Text>
              )
            }
          />
        ) : isZoho && zoho ? (
          <Alert
            style={{ gridColumn: "1 / -1" }}
            showIcon
            type={zohoUsable ? "success" : "error"}
            title={
              zoho.alreadyRecorded.length > 0
                ? `Already recorded on ${zoho.alreadyRecorded.map((r) => r.bookingNo ?? `payment #${r.paymentId}`).join(", ")}: it cannot be recorded twice.`
                : zoho.succeeded
                  ? "Zoho confirms this payment."
                  : `Zoho says this payment is ${zoho.status || "not complete"}; only a paid one can be recorded.`
            }
            description={
              <Descriptions size="small" column={2} style={{ marginTop: 4 }}>
                <Descriptions.Item label="Paid">₹{zoho.amount.toFixed(2)} {zoho.currency !== "INR" ? zoho.currency : ""}</Descriptions.Item>
                <Descriptions.Item label="Method">
                  {METHOD_LABEL[zoho.method] ?? zoho.method}
                  {zoho.methodType && METHOD_LABEL[zoho.method] === undefined ? ` (${zoho.methodType})` : ""}
                </Descriptions.Item>
                <Descriptions.Item label="Payment ID">{zoho.paymentId}</Descriptions.Item>
                {zoho.paymentLinkId ? <Descriptions.Item label="Link">{zoho.paymentLinkId}</Descriptions.Item> : null}
                {zoho.paidAt ? <Descriptions.Item label="When">{dayjs(zoho.paidAt).format("D MMM YYYY, h:mm a")}</Descriptions.Item> : null}
              </Descriptions>
            }
          />
        ) : null}
      </Form>
      )}
    </Modal>
  );
}
