"use client";

import { useState } from "react";
import { DataTable, PANEL_TABLE_HEIGHT } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge, Button, Descriptions, Drawer, Popconfirm, Space, Spin, Tag, Tooltip, Typography, message,
  type TableProps,
} from "antd";
import {
  CopyOutlined, EditOutlined, EnvironmentOutlined, PlusOutlined, DeleteOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import {
  getCustomer, toggleCustomer, deleteCustomer, removeCustomerAddress, getLegacyAddresses,
  getLegacyWalletTransactions, getCustomerPackages, cancelCustomerPackage,
} from "../services/customers-service";
import { useAccess } from "@/features/access/hooks/use-access";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { WalletActivityRail } from "./wallet-activity-rail";
import type { Customer, CustomerAddress } from "../types";
import { CustomerFormDrawer } from "./customer-form-drawer";
import { AddressFormModal } from "./address-form-modal";
import { APP_LOCATION_LABEL } from "./customer-list";
import { LeadSourceTag } from "./lead-source-tag";
import { ExtendPackageModal, canExtendPackage, type ExtendablePackage } from "./extend-package-modal";

const { Text, Title } = Typography;

interface Props {
  customerId: number | null;
  onClose: () => void;
}

export function CustomerDetailDrawer({ customerId, onClose }: Props) {
  const [editOpen, setEditOpen] = useState(false);
  const [addAddressOpen, setAddAddressOpen] = useState(false);
  const [editAddress, setEditAddress] = useState<CustomerAddress | undefined>();
  const qc = useQueryClient();

  const { data: customer, isLoading } = useQuery<Customer>({
    queryKey: ["customer", customerId],
    queryFn: () => getCustomer(customerId!),
    enabled: !!customerId,
  });

  const { data: legacyAddresses } = useQuery({
    queryKey: ["customer-legacy-addresses", customerId],
    queryFn: () => getLegacyAddresses(customerId!),
    enabled: !!customerId,
  });

  const { data: legacyWallet } = useQuery({
    queryKey: ["customer-legacy-wallet", customerId],
    queryFn: () => getLegacyWalletTransactions(customerId!),
    enabled: !!customerId,
  });

  const { data: packages } = useQuery({
    queryKey: ["customer-packages", customerId],
    queryFn: () => getCustomerPackages(customerId!),
    enabled: !!customerId,
  });

  // Taking a package away, or moving its expiry, is super admin only; the API checks it too.
  const { isSuperAdmin } = useAccess();
  const [extending, setExtending] = useState<ExtendablePackage | null>(null);
  const cancelPackage = useMutation({
    mutationFn: (packageId: number) => cancelCustomerPackage(customerId!, packageId),
    onSuccess: () => {
      message.success("Package cancelled. The customer will no longer see it.");
      qc.invalidateQueries({ queryKey: ["customer-packages", customerId] });
      qc.invalidateQueries({ queryKey: ["customers"] });
    },
    onError: (err) => message.error(getApiErrorMessage(err, "Could not cancel the package")),
  });

  const { mutate: toggle, isPending: toggling } = useMutation({
    mutationFn: () => toggleCustomer(customerId!),
    onSuccess: (updated) => {
      message.success(updated.isActive ? "Customer activated" : "Customer deactivated");
      qc.invalidateQueries({ queryKey: ["customer", customerId] });
      qc.invalidateQueries({ queryKey: ["customers"] });
    },
  });

  const { mutate: softDelete, isPending: deleting } = useMutation({
    mutationFn: () => deleteCustomer(customerId!),
    onSuccess: () => {
      message.success("Customer deleted");
      qc.invalidateQueries({ queryKey: ["customers"] });
      onClose();
    },
  });

  const { mutate: removeAddr } = useMutation({
    mutationFn: (addressId: number) => removeCustomerAddress(customerId!, addressId),
    onSuccess: () => {
      message.success("Address removed");
      qc.invalidateQueries({ queryKey: ["customer", customerId] });
    },
  });

  const addressColumns: TableProps<CustomerAddress>["columns"] = [
    {
      title: "Label / Address",
      key: "address",
      render: (_, a) => (
        <Space align="start">
          <EnvironmentOutlined style={{ color: "var(--jf-primary-text)", marginTop: 3 }} />
          <div>
            <Space size={4}>
              <Text strong>{a.label || "Home"}</Text>
              {a.isDefault && <Tag color="purple" style={{ margin: 0 }}>Default</Tag>}
              {!a.isActive && <Tag color="default" style={{ margin: 0 }}>Removed</Tag>}
            </Space>
            <div>{a.addressLine1}</div>
            {a.addressLine2 && <div><Text type="secondary">{a.addressLine2}</Text></div>}
          </div>
        </Space>
      ),
    },
    {
      title: "City · State · PIN",
      key: "location",
      render: (_, a) => (
        <div>
          <div style={{ fontWeight: 500 }}>{a.city.name}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {a.city.state?.name ?? "—"}
          </Text>
          <div>
            <Tag style={{ marginTop: 4 }}>{a.pincode}</Tag>
          </div>
        </div>
      ),
    },
    {
      title: "GPS Coordinates",
      key: "coords",
      render: (_, a) => {
        const coords = `${parseFloat(a.latitude).toFixed(6)}, ${parseFloat(a.longitude).toFixed(6)}`;
        return (
          <Space size={4}>
            <Text style={{ fontSize: 12, fontFamily: "monospace" }}>{coords}</Text>
            <Tooltip title="Copy coordinates">
              <Button
                type="text"
                size="small"
                icon={<CopyOutlined />}
                onClick={() => {
                  navigator.clipboard.writeText(coords);
                  message.success("Coordinates copied");
                }}
              />
            </Tooltip>
            <Tooltip title="Open in Google Maps">
              <Button
                type="text"
                size="small"
                icon={<EnvironmentOutlined />}
                href={`https://www.google.com/maps/search/?api=1&query=${parseFloat(a.latitude)},${parseFloat(a.longitude)}`}
                target="_blank"
                rel="noreferrer"
              />
            </Tooltip>
          </Space>
        );
      },
    },
    {
      title: "Added",
      key: "createdAt",
      render: (_, a) => (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {a.createdAt ? dayjs(a.createdAt).format("DD MMM YYYY") : "—"}
        </Text>
      ),
    },
    {
      title: "",
      key: "actions",
      width: 72,
      render: (_, a) =>
        a.isActive ? (
          <Space size={4}>
            <Button
              type="text"
              size="small"
              icon={<EditOutlined />}
              onClick={() => { setEditAddress(a); setAddAddressOpen(true); }}
            />
            <Popconfirm
              title="Remove this address?"
              onConfirm={() => removeAddr(a.id)}
              okText="Remove"
              okButtonProps={{ danger: true }}
            >
              <Button type="text" size="small" danger icon={<DeleteOutlined />} />
            </Popconfirm>
          </Space>
        ) : null,
    },
  ];

  return (
    <>
      <Drawer
        title={
          customer ? (
            <Space>
              <Badge status={customer.isActive ? "success" : "error"} />
              <span>{customer.name || customer.phone}</span>
              {customer.isActive && customer.legacyBookingChannel === "STAFF_ASSISTED" && (
                <Tag color="warning" style={{ margin: 0 }}>Staff-booked (legacy)</Tag>
              )}
            </Space>
          ) : "Customer Details"
        }
        open={!!customerId}
        onClose={onClose}
        styles={{ wrapper: { width: "1040px" } }}
        destroyOnClose
        extra={
          customer && (
            <Space>
              <Button icon={<EditOutlined />} onClick={() => setEditOpen(true)}>
                Edit
              </Button>
              <Button
                loading={toggling}
                onClick={() => toggle()}
              >
                {customer.isActive ? "Deactivate" : "Activate"}
              </Button>
              <Popconfirm
                title="Delete this customer?"
                description="This is a soft delete — data is preserved for analytics."
                onConfirm={() => softDelete()}
                okText="Delete"
                okButtonProps={{ danger: true }}
              >
                <Button danger loading={deleting}>Delete</Button>
              </Popconfirm>
            </Space>
          )
        }
      >
        {isLoading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 48 }}>
            <Spin />
          </div>
        ) : customer ? (
          // Two columns: the record on the left, the money on the right. The
          // wallet is what an operator is asked about mid-call, so it stays in
          // view rather than sitting below several tables of history.
          <div style={{ display: "flex", gap: 20, alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 24, flex: 1, minWidth: 0 }}>
            <Descriptions
              title="Personal Info"
              bordered
              size="small"
              column={{ xs: 1, sm: 2 }}
            >
              <Descriptions.Item label="Phone">
                {customer.deletedPhone ? (
                  <Space size={6}>
                    <span>{customer.deletedPhone}</span>
                    <Tag color="default">closed by customer</Tag>
                  </Space>
                ) : (
                  customer.phone
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Alt Phone">
                {customer.alternatePhone || <Text type="secondary">—</Text>}
              </Descriptions.Item>
              <Descriptions.Item label="Email">
                {customer.email || customer.deletedEmail || (
                  <Text type="secondary">—</Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Gender">
                {customer.gender ? (
                  customer.gender.charAt(0) + customer.gender.slice(1).toLowerCase()
                ) : (
                  <Text type="secondary">—</Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Date of Birth">
                {customer.dateOfBirth
                  ? dayjs(customer.dateOfBirth).format("DD MMM YYYY")
                  : <Text type="secondary">—</Text>}
              </Descriptions.Item>
              <Descriptions.Item label="Source">
                <LeadSourceTag source={customer.signupSource} />
              </Descriptions.Item>
              <Descriptions.Item label="WhatsApp">
                {customer.whatsappOptIn ? (
                  <Tag color="green">Opted In</Tag>
                ) : (
                  <Tag color="default">Opted Out</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Referral Code">
                {customer.referralCode ? (
                  <Tag>{customer.referralCode}</Tag>
                ) : (
                  <Text type="secondary">—</Text>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Referred By">
                {customer.referredByPhone || <Text type="secondary">—</Text>}
              </Descriptions.Item>
              <Descriptions.Item label="Total Bookings">
                {customer._count.bookings}
              </Descriptions.Item>
              <Descriptions.Item label="Created At">
                {dayjs(customer.createdAt).format("DD MMM YYYY, hh:mm A")}
              </Descriptions.Item>
              <Descriptions.Item label="Last Updated" span={2}>
                {dayjs(customer.updatedAt).format("DD MMM YYYY, hh:mm A")}
              </Descriptions.Item>
              {/* Where the app last placed them. For a customer with no saved
                  address this is the only clue to where they are. */}
              <Descriptions.Item label="Location from app" span={2}>
                {customer.lastLocationLat && customer.lastLocationLng ? (
                  <div>
                    <div>{customer.lastLocationAddress || `${customer.lastLocationLat}, ${customer.lastLocationLng}`}</div>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                      {APP_LOCATION_LABEL[customer.lastLocationSource ?? "APP"] ?? "From the app"}
                      {customer.lastLocationAt ? ` · ${dayjs(customer.lastLocationAt).format("DD MMM YYYY, hh:mm A")}` : ""}
                      {" · "}
                      <a
                        href={`https://www.google.com/maps?q=${customer.lastLocationLat},${customer.lastLocationLng}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open in Google Maps
                      </a>
                    </Text>
                  </div>
                ) : (
                  <Text type="secondary">Not reported yet. It appears once the customer opens the app with location on.</Text>
                )}
              </Descriptions.Item>
              {customer.notes && (
                <Descriptions.Item label="Notes" span={2}>
                  <Text type="secondary">{customer.notes}</Text>
                </Descriptions.Item>
              )}
            </Descriptions>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <Title level={5} style={{ margin: 0 }}>
                  Addresses ({customer.addresses.filter((a) => a.isActive).length})
                </Title>
                <Button
                  size="small"
                  icon={<PlusOutlined />}
                  onClick={() => { setEditAddress(undefined); setAddAddressOpen(true); }}
                >
                  Add Address
                </Button>
              </div>
              <DataTable maxHeight={PANEL_TABLE_HEIGHT}
                rowKey="id"
                dataSource={customer.addresses}
                columns={addressColumns}
                size="small"
                pagination={false}
              />
            </div>

            {packages && packages.length > 0 && (
              <div>
                <Title level={5} style={{ margin: "0 0 8px" }}>
                  Packages ({packages.length})
                  {(() => {
                    const active = packages.filter((p) => p.status === "ACTIVE");
                    if (active.length === 0) return null;
                    const left = active.reduce((sum, p) => sum + Math.max(p.totalVisits - p.usedVisits, 0), 0);
                    return (
                      <Tag color="green" style={{ marginLeft: 8, fontWeight: 500 }}>
                        {active.length} active · {left} visits left
                      </Tag>
                    );
                  })()}
                </Title>
                <DataTable maxHeight={PANEL_TABLE_HEIGHT}
                  rowKey="id"
                  dataSource={packages}
                  size="small"
                  pagination={false}
                  columns={[
                    {
                      title: "Package",
                      key: "packageName",
                      render: (_, p) => (
                        <Space direction="vertical" size={0}>
                          <Text strong>{p.packageName}</Text>
                          {p.legacyConvertedAt && (
                            <Text type="secondary" style={{ fontSize: 11 }}>
                              Funded from the legacy balance
                            </Text>
                          )}
                        </Space>
                      ),
                    },
                    {
                      // Remaining is the number anyone actually asks about; used
                      // stays visible underneath because on a carried-over
                      // subscription it is years of delivered history, not noise.
                      title: "Visits",
                      key: "visits",
                      render: (_, p) => (
                        <Space direction="vertical" size={0}>
                          <Text strong>{Math.max(p.totalVisits - p.usedVisits, 0)} left</Text>
                          <Text type="secondary" style={{ fontSize: 11 }}>
                            {p.usedVisits} / {p.totalVisits} used
                          </Text>
                        </Space>
                      ),
                    },
                    {
                      title: "Schedule",
                      key: "schedule",
                      render: (_, p) => {
                        if (!p.defaultHero && !p.isAlternate) return <Text type="secondary">—</Text>;
                        return (
                          <Space direction="vertical" size={0}>
                            <Tag color="purple" style={{ margin: 0 }}>
                              {p.isAlternate ? (p.alternateOption ?? "ALT") : "REG"}
                            </Tag>
                            {p.defaultHero && (
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                {p.defaultHero.name}
                              </Text>
                            )}
                          </Space>
                        );
                      },
                    },
                    {
                      title: "Valid",
                      key: "valid",
                      render: (_, p) => {
                        const last = p.validityChanges?.[0];
                        return (
                          <Space orientation="vertical" size={0}>
                            <Text style={{ fontSize: 12 }}>
                              {dayjs(p.startDate).format("DD MMM YYYY")} – {dayjs(p.endDate).format("DD MMM YYYY")}
                            </Text>
                            {/* Who moved the date, from what, and why — every change on hover. */}
                            {last ? (
                              <Tooltip
                                title={p.validityChanges!.map((c) => (
                                  <div key={c.id} style={{ marginBottom: 4 }}>
                                    {dayjs(c.previousEndDate).format("D MMM")} → {dayjs(c.newEndDate).format("D MMM YYYY")} by {c.changedBy},{" "}
                                    {dayjs(c.createdAt).format("D MMM, h:mm A")} — {c.reason}
                                  </div>
                                ))}
                              >
                                <Text type="secondary" style={{ fontSize: 11, cursor: "help" }}>
                                  Extended by {last.changedBy} · was {dayjs(last.previousEndDate).format("D MMM")}
                                  {p.validityChanges!.length > 1 ? ` (+${p.validityChanges!.length - 1} more)` : ""}
                                </Text>
                              </Tooltip>
                            ) : null}
                          </Space>
                        );
                      },
                    },
                    {
                      title: "Status",
                      key: "status",
                      render: (_, p) => {
                        const color =
                          p.status === "ACTIVE" ? "green"
                          : p.status === "CANCELLED" ? "red"
                          : p.status === "COMPLETED" ? "blue"
                          : p.status === "EXPIRED" ? "default"
                          : "orange";
                        return (
                          <Space direction="vertical" size={0}>
                            <Tag color={color} style={{ margin: 0 }}>{p.status}</Tag>
                            {p.status === "CANCELLED" && p.cancelledAt && (
                              <Text type="secondary" style={{ fontSize: 11 }}>
                                {dayjs(p.cancelledAt).format("DD MMM YYYY, hh:mm A")}
                                {p.cancelledByType ? ` · by ${p.cancelledByType.toLowerCase()}` : ""}
                              </Text>
                            )}
                          </Space>
                        );
                      },
                    },
                    ...(isSuperAdmin
                      ? [{
                          title: "",
                          key: "extend",
                          width: 80,
                          render: (_: unknown, p: (typeof packages)[number]) =>
                            canExtendPackage(p) ? (
                              <Button size="small" onClick={() => setExtending(p)}>
                                Extend
                              </Button>
                            ) : null,
                        }, {
                          title: "",
                          key: "cancel",
                          width: 90,
                          render: (_: unknown, p: (typeof packages)[number]) =>
                            p.status === "ACTIVE" ? (
                              <Popconfirm
                                title="Cancel this package?"
                                description={
                                  <span style={{ display: "block", maxWidth: 260 }}>
                                    The customer will no longer see it or book visits from it.
                                    Visits already booked stay. No refund is made automatically.
                                  </span>
                                }
                                okText="Cancel package"
                                okButtonProps={{ danger: true }}
                                cancelText="Keep"
                                onConfirm={() => cancelPackage.mutate(p.id)}
                              >
                                <Button
                                  size="small"
                                  danger
                                  loading={cancelPackage.isPending && cancelPackage.variables === p.id}
                                >
                                  Cancel
                                </Button>
                              </Popconfirm>
                            ) : null,
                        }]
                      : []),
                  ]}
                />
              </div>
            )}

            {legacyAddresses && legacyAddresses.length > 0 && (
              <div>
                <Title level={5} style={{ margin: "0 0 4px", color: "var(--jf-text-secondary)" }}>
                  Legacy Addresses (unverified) ({legacyAddresses.length})
                </Title>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Imported as-is from the old system. Read-only — never validated, never used for
                  booking or dispatch.
                </Text>
                <DataTable maxHeight={PANEL_TABLE_HEIGHT}
                  rowKey="id"
                  dataSource={legacyAddresses}
                  size="small"
                  pagination={false}
                  style={{ marginTop: 8, opacity: 0.85 }}
                  columns={[
                    {
                      title: "Address",
                      key: "address",
                      render: (_, a) => (
                        <div>
                          {a.rawAddType && (
                            <Tag color="default" style={{ marginBottom: 4 }}>{a.rawAddType}</Tag>
                          )}
                          <div>{a.rawAddressText}</div>
                        </div>
                      ),
                    },
                    {
                      title: "City / Pincode",
                      key: "location",
                      render: (_, a) => (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {[a.rawCity, a.rawPincode].filter(Boolean).join(" · ") || "—"}
                        </Text>
                      ),
                    },
                    {
                      title: "Imported",
                      key: "importedAt",
                      render: (_, a) => (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {dayjs(a.importedAt).format("DD MMM YYYY")}
                        </Text>
                      ),
                    },
                  ]}
                />
              </div>
            )}

            {legacyWallet && legacyWallet.length > 0 && (
              <div>
                <Title level={5} style={{ margin: "0 0 4px", color: "var(--jf-text-secondary)" }}>
                  Legacy Wallet History ({legacyWallet.length})
                </Title>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Historical ledger from the old system. Read-only — never spendable, never counted
                  toward the current wallet balance.
                </Text>
                <DataTable maxHeight={PANEL_TABLE_HEIGHT}
                  rowKey="id"
                  dataSource={legacyWallet}
                  size="small"
                  pagination={{ pageSize: 10 }}
                  style={{ marginTop: 8, opacity: 0.85 }}
                  columns={[
                    {
                      title: "Type",
                      key: "trnType",
                      render: (_, t) => (
                        <Space size={4}>
                          <Tag color="default">{t.trnType}</Tag>
                          <Tag color={t.action === "CR" ? "green" : "red"}>{t.action}</Tag>
                          {t.wasSoftDeleted && <Tag color="orange">Deleted in source</Tag>}
                        </Space>
                      ),
                    },
                    {
                      title: "Amount",
                      key: "amount",
                      render: (_, t) => `₹${Number(t.amount).toFixed(2)}`,
                    },
                    {
                      title: "Via",
                      key: "attributedHero",
                      render: (_, t) => (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t.attributedHero?.name ?? (t.attributedHero?.phone || "—")}
                        </Text>
                      ),
                    },
                    {
                      title: "Date",
                      key: "occurredAt",
                      render: (_, t) => (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {dayjs(t.occurredAt).format("DD MMM YYYY, hh:mm A")}
                        </Text>
                      ),
                    },
                    {
                      title: "Note",
                      key: "description",
                      render: (_, t) => (
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {t.description || (t.legacyTaskId ? `Task #${t.legacyTaskId}` : "—")}
                        </Text>
                      ),
                    },
                  ]}
                />
              </div>
            )}
          </div>

            <WalletActivityRail customerId={customer.id} />
          </div>
        ) : null}
      </Drawer>

      {customer && (
        <CustomerFormDrawer
          customer={customer}
          open={editOpen}
          onClose={() => setEditOpen(false)}
        />
      )}

      {customerId && (
        <AddressFormModal
          customerId={customerId}
          address={editAddress}
          open={addAddressOpen}
          onClose={() => { setAddAddressOpen(false); setEditAddress(undefined); }}
        />
      )}

      {customerId && isSuperAdmin ? (
        <ExtendPackageModal customerId={customerId} pkg={extending} onClose={() => setExtending(null)} />
      ) : null}
    </>
  );
}
