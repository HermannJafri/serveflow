"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Alert, App, DatePicker, Input, Modal, Space, Typography } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { changeCustomerPackageValidity } from "../services/customers-service";

const { Text } = Typography;

export interface ExtendablePackage {
  id: number;
  packageName: string;
  endDate: string;
  status: string;
  totalVisits: number;
  usedVisits: number;
}

/** Whether a package's expiry can be moved: not cancelled or unpaid, and visits left. */
export function canExtendPackage(pkg: ExtendablePackage): boolean {
  return (pkg.status === "ACTIVE" || pkg.status === "EXPIRED") && pkg.usedVisits < pkg.totalVisits;
}

/**
 * A super admin moving a package's expiry date — giving a customer more time
 * after visits could not be booked, say. The reason is required and kept with
 * the change. An expired package with visits left becomes active again.
 */
export function ExtendPackageModal({
  customerId,
  pkg,
  onClose,
}: {
  customerId: number;
  pkg: ExtendablePackage | null;
  onClose: () => void;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [date, setDate] = useState<Dayjs | null>(null);
  const [reason, setReason] = useState("");

  const close = () => {
    setDate(null);
    setReason("");
    onClose();
  };

  const save = useMutation({
    mutationFn: () => changeCustomerPackageValidity(customerId, pkg!.id, date!.format("YYYY-MM-DD"), reason.trim()),
    onSuccess: () => {
      void message.success(`Expiry moved to ${date!.format("D MMM YYYY")}`);
      void qc.invalidateQueries({ queryKey: ["customer-packages", customerId] });
      void qc.invalidateQueries({ queryKey: ["booking-package", pkg!.id] });
      void qc.invalidateQueries({ queryKey: ["booking-packages"] });
      close();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not change the expiry date")),
  });

  const current = pkg ? dayjs(pkg.endDate) : null;
  // Presets count from the later of the current expiry and today.
  const presetBase = current && current.isAfter(dayjs(), "day") ? current : dayjs();
  const left = pkg ? pkg.totalVisits - pkg.usedVisits : 0;

  return (
    <Modal
      open={pkg !== null}
      title="Change package expiry"
      onCancel={close}
      okText="Save new date"
      okButtonProps={{ disabled: !date || !reason.trim(), loading: save.isPending }}
      onOk={() => save.mutate()}
      destroyOnHidden
    >
      {pkg ? (
        <Space orientation="vertical" size={12} style={{ width: "100%" }}>
          <div>
            <Text strong>{pkg.packageName}</Text>
            <div>
              <Text type="secondary">
                Expires {current?.format("D MMM YYYY")} · {left} visit{left === 1 ? "" : "s"} left
              </Text>
            </div>
          </div>
          {pkg.status === "EXPIRED" ? (
            <Alert type="info" showIcon title="This package has expired. A new date brings it back to active." />
          ) : null}
          <div>
            <Text>New expiry date</Text>
            <DatePicker
              style={{ width: "100%", marginTop: 4 }}
              value={date}
              onChange={setDate}
              format="D MMM YYYY"
              disabledDate={(d) => d.isBefore(dayjs(), "day")}
              presets={current ? [
                { label: "+7 days", value: presetBase.add(7, "day") },
                { label: "+15 days", value: presetBase.add(15, "day") },
                { label: "+30 days", value: presetBase.add(30, "day") },
              ] : undefined}
            />
          </div>
          <div>
            <Text>Reason</Text>
            <Input.TextArea
              style={{ marginTop: 4 }}
              rows={2}
              maxLength={255}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Customer could not book — no slots were open"
            />
          </div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Only a super admin can do this. The old date, the new one and the reason are kept on the package.
          </Text>
        </Space>
      ) : null}
    </Modal>
  );
}
