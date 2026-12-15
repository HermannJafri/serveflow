"use client";

import { useState } from "react";
import { Button, Drawer, Descriptions, Tag, Typography, Empty, Skeleton, type TableProps } from "antd";
import { DataTable, PANEL_TABLE_HEIGHT } from "@/components/shared/data-table";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { getBookingPackage } from "../services/bookings-service";
import { BookingStatusBadge, PaymentStatusBadge } from "./booking-status-badge";
import { PackageStatusTag } from "./package-list";
import type { BookingPackageVisitRow } from "../types";
import { useAccess } from "@/features/access/hooks/use-access";
import { ExtendPackageModal, canExtendPackage } from "@/features/customers/components/extend-package-modal";

const LEDGER_TAG_COLOR: Record<string, string> = {
  RECEIPT: "green",
  CREDIT_NOTE: "blue",
  DEBIT_NOTE: "orange",
};

const { Title, Text } = Typography;

interface Props {
  packageId: number | null;
  onClose: () => void;
  onSelectVisit: (bookingId: number) => void;
}

export function PackageDetailDrawer({ packageId, onClose, onSelectVisit }: Props) {
  const { data: pkg, isLoading } = useQuery({
    queryKey: ["booking-package", packageId],
    queryFn: () => getBookingPackage(packageId!),
    enabled: packageId !== null,
  });
  // Moving the expiry date is a super admin's alone; the API checks it too.
  const { isSuperAdmin } = useAccess();
  const [extendOpen, setExtendOpen] = useState(false);

  const visitColumns: TableProps<BookingPackageVisitRow>["columns"] = [
    {
      title: "ID",
      key: "legacyWalletTrnId",
      width: 80,
      render: (_, r) => (
        <Text type="secondary">{r.legacyWalletTrnId ?? (r.rowKind === "VISIT" ? r.id : "—")}</Text>
      ),
    },
    {
      // The old task id, never more than six digits. Left unbounded it took
      // every spare pixel and pushed Date to the far edge of the table.
      title: "Notes",
      key: "notes",
      width: 90,
      render: (_, r) => r.legacyNotes ?? <Text type="secondary">—</Text>,
    },
    {
      title: "Date",
      key: "scheduled",
      width: 170,
      render: (_, r) => {
        if (r.rowKind === "VISIT" && r.scheduledDate) {
          return (
            <div>
              <div>{dayjs(r.scheduledDate).format("DD MMM YYYY")}</div>
              {r.scheduledFromTime && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {r.scheduledFromTime}
                </Text>
              )}
            </div>
          );
        }
        const fallbackDate = r.rowKind === "VISIT" ? r.legacyOccurredAt : r.occurredAt;
        return fallbackDate ? (
          dayjs(fallbackDate).format("DD MMM YYYY HH:mm")
        ) : (
          <Text type="secondary">—</Text>
        );
      },
    },
    {
      // On a visit this is the burn-rate debit that day; on a ledger row the
      // entry's own amount. One column so a subscription's spend reads down a
      // single line rather than alternating between two.
      title: "DR Amount",
      key: "drAmount",
      width: 110,
      align: "right" as const,
      render: (_, r) => {
        const amount = r.rowKind === "VISIT" ? r.legacyDrAmount : Number(r.amount);
        if (amount == null) return <Text type="secondary">—</Text>;
        const isCredit = r.rowKind === "LEDGER" ? r.action === "CR" : amount < 0;
        return (
          <Text type={isCredit ? "success" : "danger"}>
            {isCredit ? "+" : "−"}₹{Math.abs(amount).toFixed(2)}
          </Text>
        );
      },
    },
    {
      title: "Status",
      key: "status",
      width: 150,
      render: (_, r) =>
        r.rowKind === "VISIT" ? (
          <BookingStatusBadge status={r.status} legacyOriginalStatus={r.legacyOriginalStatus} />
        ) : (
          <Tag color={LEDGER_TAG_COLOR[r.trnType] ?? "default"}>{r.trnType}</Tag>
        ),
    },
    {
      title: "Payment",
      key: "payment",
      width: 130,
      // The ledger row's rupees moved to DR Amount; repeating them here just
      // made the row twice as wide as it needed to be.
      render: (_, r) =>
        r.rowKind === "VISIT" ? (
          <PaymentStatusBadge status={r.paymentStatus} />
        ) : (
          <Text type="secondary">{r.action}</Text>
        ),
    },
    {
      title: "Hero",
      key: "hero",
      render: (_, r) =>
        r.rowKind === "VISIT" ? (
          r.assignedHero?.name ?? r.legacyAssignedHeroName ?? <Text type="secondary">Unassigned</Text>
        ) : (
          r.heroName ?? <Text type="secondary">—</Text>
        ),
    },
  ];

  return (
    <Drawer
      rootClassName="booking-detail"
      title={pkg ? pkg.packageName : "Package"}
      open={packageId !== null}
      onClose={onClose}
      width={720}
      extra={
        pkg && isSuperAdmin && canExtendPackage(pkg) ? (
          <Button onClick={() => setExtendOpen(true)}>Extend expiry</Button>
        ) : null
      }
    >
      {isLoading && <Skeleton active />}
      {!isLoading && !pkg && <Empty description="Package not found" />}
      {pkg && (
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <Descriptions column={{ xs: 1, sm: 1, md: 2 }} size="small" bordered>
            <Descriptions.Item label="Customer">{pkg.customer.name}</Descriptions.Item>
            <Descriptions.Item label="Phone">{pkg.customer.phone}</Descriptions.Item>
            <Descriptions.Item label="Purchase Booking">{pkg.purchaseBooking.bookingNo}</Descriptions.Item>
            <Descriptions.Item label="Status">
              <PackageStatusTag status={pkg.status} />
            </Descriptions.Item>
            <Descriptions.Item label="Service">
              {pkg.service.name}
              {pkg.serviceVariant ? ` (${pkg.serviceVariant.name})` : ""}
            </Descriptions.Item>
            <Descriptions.Item label="City">{pkg.purchaseBooking.city?.name ?? "—"}</Descriptions.Item>
            <Descriptions.Item label="Hero">
              {pkg.purchaseBooking.assignedHero
                ? `${pkg.purchaseBooking.assignedHero.name ?? pkg.purchaseBooking.assignedHero.phone} (${pkg.purchaseBooking.assignedHero.phone})`
                : (pkg.purchaseBooking.legacyAssignedHeroName ?? "Not assigned")}
            </Descriptions.Item>
            <Descriptions.Item label="Visits">
              {pkg.usedVisits} / {pkg.totalVisits} used
            </Descriptions.Item>
            <Descriptions.Item label="Valid">
              {dayjs(pkg.startDate).format("DD MMM YYYY")} – {dayjs(pkg.endDate).format("DD MMM YYYY")}
            </Descriptions.Item>
            {pkg.status === "CANCELLED" && pkg.cancelledAt && (
              <Descriptions.Item label="Cancelled" span="filled">
                {dayjs(pkg.cancelledAt).format("DD MMM YYYY, hh:mm A")}
                {pkg.cancelledByType ? ` · by ${pkg.cancelledByType.toLowerCase()}` : ""}
              </Descriptions.Item>
            )}
          </Descriptions>

          <div>
            <Title level={5} style={{ marginBottom: 12 }}>
              Visits & Transactions ({pkg.visitBookings.length})
            </Title>
            {pkg.visitBookings.length === 0 ? (
              <Empty description="No visits or transactions on this package yet" />
            ) : (
              <DataTable maxHeight={PANEL_TABLE_HEIGHT}
                rowKey="key"
                size="small"
                dataSource={pkg.visitBookings}
                columns={visitColumns}
                pagination={false}
                onRow={(r) =>
                  r.rowKind === "VISIT"
                    ? { onClick: () => onSelectVisit(r.id), style: { cursor: "pointer" } }
                    : {}
                }
              />
            )}
          </div>
        </div>
      )}
      {pkg && isSuperAdmin ? (
        <ExtendPackageModal
          customerId={pkg.customer.id}
          pkg={extendOpen ? pkg : null}
          onClose={() => setExtendOpen(false)}
        />
      ) : null}
    </Drawer>
  );
}
