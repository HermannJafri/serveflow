"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Alert, Button, DatePicker, Drawer, Form, Grid, Input, InputNumber, Select, Space,
  Tag, Tooltip, Typography,
} from "antd";
import {
  CheckCircleFilled, CheckCircleOutlined, CheckOutlined, DeleteOutlined, PlusOutlined,
  SearchOutlined, SnippetsOutlined, TeamOutlined, UserOutlined,
} from "@ant-design/icons";
import { loadBookingFromClipboard } from "../utils/booking-clipboard";
import dayjs from "dayjs";
import apiClient from "@/services/api/client";
import { createBooking, listBookingTelecallers } from "../services/bookings-service";
import { listCustomers, getCustomer } from "@/features/customers/services/customers-service";
import { getCustomerWallet } from "@/features/customers/services/wallet-service";
import { getUsableAdvances } from "@/features/advances/services/advances-service";
import { AdvancePicker } from "./advance-picker";
import type { CreateBookingPayload } from "../types";
import { OFFICE_SOURCE_OPTIONS, type LeadSource } from "@/features/customers/lib/lead-source";
import type { CustomerListItem } from "@/features/customers/types";
import { ServiceSlotGrid, type ServiceSlot } from "./service-slot-grid";
import { PinnedLocationField } from "./pinned-location-field";
import { normalisePhone } from "@/lib/utils/phone";

const { Text } = Typography;
const { Option } = Select;

interface Props {
  open: boolean;
  onClose: () => void;
}

interface TimeSlotOpt { id: number; name: string; fromTime: string; toTime: string }
interface ServiceOpt {
  id: number;
  name: string;
  categoryId: number;
  price?: string | number | null;
  /** How many heroes the job takes. Most services here need more than one. */
  workerCount?: number | null;
  /** Priced and timed per job — the office states both on the booking. */
  allowsCustomQuote?: boolean;
  /** NONE, PERCENTAGE or FIXED, with the value the catalogue carries. */
  taxMode?: string | null;
  taxValue?: string | number | null;
}

/** A service variant. One carrying more than a single visit is a package. */
interface VariantOpt {
  id: number;
  name: string;
  isActive?: boolean;
  totalVisits?: number | null;
  visitsPerMonth?: number | null;
  validityDays?: number | null;
  /** What the package costs. Decimal over the wire, so a string is normal. */
  singlePrice?: number | string | null;
  mrp?: number | string | null;
}

/**
 * What one line costs, by the same rule the server prices a booking with.
 *
 * See authoritative-pricing.service.ts: a variant is worth its singlePrice,
 * then its mrp; a bare service is worth Service.price. Undefined when the
 * catalogue has no price to give, which leaves whatever is in the field rather
 * than writing a zero into it.
 */
const priceFor = (service?: ServiceOpt, variant?: VariantOpt): number | undefined => {
  const raw = variant ? (variant.singlePrice ?? variant.mrp) : service?.price;
  const value = Number(raw ?? NaN);
  return Number.isFinite(value) && value > 0 ? value : undefined;
};

/** How many visits this variant is worth — the same sum the server makes. */
const variantVisits = (v: VariantOpt) => v.totalVisits ?? v.visitsPerMonth ?? 1;

/** Only variants worth more than one visit become a package the customer can draw from. */
const isPackageVariant = (v: VariantOpt) =>
  v.isActive !== false && (variantVisits(v) > 1 || (v.validityDays ?? 0) > 1);

const money = (value: number) => Math.round(value * 100) / 100;

/**
 * Tax on one line, worked out exactly as the server does it
 * (payments/authoritative-pricing.service.ts): a percentage of the line, or a
 * fixed amount per unit. Written here so the office sees the figure the
 * booking will carry rather than a second opinion about it.
 */
function lineTax(service: ServiceOpt | undefined, unitPrice: number, quantity: number): number {
  if (!service) return 0;
  const value = Number(service.taxValue ?? 0);
  if (!Number.isFinite(value) || value <= 0) return 0;
  const total = unitPrice * quantity;
  if (service.taxMode === "PERCENTAGE") return money((total * value) / 100);
  if (service.taxMode === "FIXED") return money(value * quantity);
  return 0;
}

interface AddressLike {
  addressLine1: string;
  addressLine2?: string | null;
  city: { name: string };
  pincode?: string | null;
}

/**
 * One line for an address.
 *
 * Pincode is skipped when it is empty rather than printed as a dangling
 * "Patna - ": most addresses carried over from the old system never had one,
 * and inventing a separator for a value that does not exist reads like data
 * loss.
 */
function formatAddress(a: AddressLike): string {
  const parts = [a.addressLine1, a.addressLine2, a.city.name].filter(Boolean);
  const line = parts.join(", ");
  return a.pincode ? `${line} - ${a.pincode}` : line;
}

export function CreateBookingDrawer({ open, onClose }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const telecallers = useQuery({
    queryKey: ["bookings", "telecallers"],
    queryFn: listBookingTelecallers,
    enabled: open,
    staleTime: 300_000,
  });
  const [form] = Form.useForm();

  const [selectedCustomerId, setSelectedCustomerId] = useState<number | undefined>();
  const [customerSearch, setCustomerSearch] = useState("");
  const [hasPasted, setHasPasted] = useState(false);

  const pasteBooking = () => {
    const copied = loadBookingFromClipboard();
    if (!copied) {
      void message.warning("No copied booking found. Copy a booking from the Pending tab first.");
      return;
    }
    // Fill manual fields (no customer ID — user can search separately)
    form.setFieldsValue({
      customerName: copied.customerName,
      customerPhone: copied.customerPhone,
      scheduledDate: copied.scheduledDate ? dayjs(copied.scheduledDate) : undefined,
      timeSlotId: copied.timeSlot?.id,
    });
    setHasPasted(true);
    void message.success(`Pasted from booking ${copied.bookingNo}`);
  };

  // ── Customer search dropdown ──
  // Nothing is listed until somebody types.
  //
  // This used to run the moment the drawer opened, with no search term, which
  // asked the API for "any twenty customers" and got the twenty most recent —
  // and the most recent are almost always people who verified an OTP in the app
  // yesterday and have not filled in a name yet. So the first thing an operator
  // saw was a wall of "Unnamed", none of which they were looking for, out of
  // twenty-eight thousand. Two characters is where the answer starts being
  // worth showing.
  const customerQuery = customerSearch.trim();
  const canSearchCustomers = customerQuery.length >= 2;
  const { data: customerResult, isFetching: searchingCustomers } = useQuery({
    queryKey: ["customer-search", customerQuery],
    queryFn: () => listCustomers({ search: customerQuery, limit: 20, isActive: true }),
    enabled: open && canSearchCustomers,
  });
  const customerOptions = customerResult?.customers ?? [];

  // ── Selected customer detail (for addresses + auto-fill) ──
  const { data: selectedCustomer } = useQuery({
    queryKey: ["customer", selectedCustomerId],
    queryFn: () => getCustomer(selectedCustomerId!),
    enabled: !!selectedCustomerId,
  });

  // ── Reference data ──
  const { data: slots = [] } = useQuery<TimeSlotOpt[]>({
    queryKey: ["time-slots"],
    queryFn: () => apiClient.get<{ data: TimeSlotOpt[] }>("/catalog/slots").then((r) => r.data.data),
  });

  const { data: services = [] } = useQuery<ServiceOpt[]>({
    // A booking is taken for services and cities that are on.
    queryKey: ["all-services", "active"],
    queryFn: () =>
      apiClient
        .get<{ data: { services: ServiceOpt[] } }>("/catalog/services", {
          params: { limit: 500, active: "true" },
        })
        .then((r) => r.data.data.services),
    enabled: open,
  });

  // Slot availability depends on where and when, and on what is being booked —
  // so the picker has to re-ask whenever any of the three changes.
  const watchedCityId = Form.useWatch<number | undefined>("cityId", form);

  // The picker offers only what the chosen city's hubs sell (Services → Hub
  // Catalog): a service switched off there has no slots, so it is not offered.
  // `services` stays the full list for prices and tax of lines already picked.
  const { data: cityServices } = useQuery<ServiceOpt[]>({
    queryKey: ["all-services", "active", "city", watchedCityId],
    queryFn: () =>
      apiClient
        .get<{ data: { services: ServiceOpt[] } }>("/catalog/services", {
          params: { limit: 500, active: "true", cityId: watchedCityId },
        })
        .then((r) => r.data.data.services),
    enabled: open && watchedCityId != null,
  });
  const watchedDate = Form.useWatch("scheduledDate", form);
  const watchedItems = Form.useWatch<
    { serviceId?: number; unitPrice?: number; quantity?: number }[] | undefined
  >("items", form);
  // A line already holding a service the city does not sell keeps showing its
  // name (rather than a bare id), so the mismatch is visible and can be changed.
  const pickableServices = (() => {
    if (watchedCityId == null || !cityServices) return services;
    const picked = new Set((watchedItems ?? []).map((it) => it?.serviceId).filter((id): id is number => id != null));
    const offered = new Set(cityServices.map((s) => s.id));
    return [...cityServices, ...services.filter((s) => picked.has(s.id) && !offered.has(s.id))];
  })();
  const watchedLongitude = Form.useWatch<number | undefined>("longitude", form);
  const watchedLatitude = Form.useWatch<number | undefined>("latitude", form);
  // Read back into the summary beside the form.
  const watchedName = Form.useWatch<string | undefined>("customerName", form);
  const watchedPhone = Form.useWatch<string | undefined>("customerPhone", form);
  const watchedAddress = Form.useWatch<string | undefined>("serviceAddress", form);
  const watchedPincode = Form.useWatch<string | undefined>("servicePincode", form);
  const screens = Grid.useBreakpoint();
  // Slots are asked for per service. The first line decides which — a booking
  // with several is worked as one visit, and its first service is the one the
  // slot has to fit.
  const firstChosenLine = (watchedItems ?? []).find((item) => item?.serviceId != null);
  const firstChosenServiceId = firstChosenLine?.serviceId;
  const firstChosenQuantity = Number((firstChosenLine as { quantity?: number } | undefined)?.quantity ?? 1) || 1;
  // Every other line, so the slots offered are as long as the whole visit —
  // one team does the lines one after another (serviceId:variantId:quantity).
  const otherChosenLines = (watchedItems ?? [])
    .filter((item) => item?.serviceId != null && item !== firstChosenLine)
    .map((item) => {
      const line = item as { serviceId: number; serviceVariantId?: number; quantity?: number };
      return `${line.serviceId}:${line.serviceVariantId ?? 0}:${Number(line.quantity ?? 1) || 1}`;
    })
    .join(",");
  // The chosen slot itself, not an id: these carry their own hours and have no
  // catalogue row behind them.
  const [pickedSlot, setPickedSlot] = useState<ServiceSlot | undefined>();
  // Shown once a save is tried without one. Every dashboard booking needs its
  // time: without it there is nothing to dispatch on, no hero can be assigned
  // ("no time slot"), and the day's capacity does not know it is taken.
  const [slotMissing, setSlotMissing] = useState(false);
  // Only a slot the grid offers: a time typed by hand skipped the day's
  // capacity, so a booking could land where no team was free.
  const hasTime = pickedSlot != null;

  // What this customer already has with us.
  //
  // Old-Jiffit subscription balances were carried into these wallets: the
  // customer paid for service and is owed service, not cash. Whoever is on the
  // phone has to be able to spend it for them — otherwise the money sits there
  // and the customer is told to use an app they may not have.
  /**
   * The package options behind each chosen service.
   *
   * A package is a service variant carrying more than one visit. Selling one
   * used to be the app's job only — the office could book the service but not
   * put the customer on the package behind it, which is now the commonest
   * thing it has to do.
   */
  const chosenServiceIds = useMemo(
    () => [...new Set((watchedItems ?? []).map((i) => i?.serviceId).filter((x): x is number => !!x))],
    [watchedItems],
  );
  const { data: variantsByService } = useQuery({
    queryKey: ["service-variants", chosenServiceIds.join(",")],
    queryFn: async () => {
      const entries = await Promise.all(
        chosenServiceIds.map(async (id) => {
          const r = await apiClient.get<{ data: VariantOpt[] }>("/catalog/variants", {
            params: { serviceId: id },
          });
          return [id, r.data.data ?? []] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<number, VariantOpt[]>;
    },
    enabled: open && chosenServiceIds.length > 0,
  });

  const [walletAmount, setWalletAmount] = useState<number | null>(null);
  const { data: wallet } = useQuery({
    queryKey: ["customer-wallet", selectedCustomerId],
    queryFn: () => getCustomerWallet(selectedCustomerId!),
    enabled: open && !!selectedCustomerId,
  });
  const walletBalance = wallet?.balance ?? 0;

  // Paid advances of this customer with money left, oldest first. Only the
  // ones ticked are sent; a booking with none ticked goes through as before.
  const [advanceIds, setAdvanceIds] = useState<number[]>([]);
  const { data: usable } = useQuery({
    queryKey: ["usable-advances", selectedCustomerId],
    queryFn: () => getUsableAdvances(selectedCustomerId!),
    enabled: open && !!selectedCustomerId,
  });
  // Ticked for the office by default: a customer who paid ₹200 or ₹500 in
  // advance was being charged the whole bill because nobody remembered to
  // tick it. Once per customer, so an advance unticked on purpose stays off.
  const advancesTickedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!open || selectedCustomerId == null || !usable) return;
    if (advancesTickedFor.current === selectedCustomerId) return;
    advancesTickedFor.current = selectedCustomerId;
    setAdvanceIds(usable.advances.map((a) => a.id));
  }, [open, selectedCustomerId, usable]);

  /**
   * What the booking will actually cost, shown while it is being built.
   *
   * The form sent the subtotal as the payable total and no tax at all, so an
   * office booking was recorded — and billed — without the GST the catalogue
   * puts on the service. Nothing on the screen said so either: two services
   * added up to two line prices and no total anywhere.
   */
  const totals = useMemo(() => {
    const lines = watchedItems ?? [];
    let subtotal = 0;
    let taxTotal = 0;
    for (const line of lines) {
      const unitPrice = Number(line?.unitPrice ?? 0) || 0;
      const quantity = Number(line?.quantity ?? 1) || 1;
      subtotal += unitPrice * quantity;
      taxTotal += lineTax(services.find((s) => s.id === line?.serviceId), unitPrice, quantity);
    }
    return { subtotal: money(subtotal), taxTotal: money(taxTotal), payable: money(subtotal + taxTotal) };
  }, [watchedItems, services]);
  // Quoted work is timed and priced here rather than by the catalogue, so the
  // slot grid has nothing to offer for it — availability is worked out from a
  // duration this service does not have. The office types the window instead,
  // and the hours it types are what decide how much of the hero's day the job
  // actually takes.
  const isQuotedWork = (watchedItems ?? []).some((item) => {
    const picked = services.find((s) => s.id === item?.serviceId);
    return Boolean(picked?.allowsCustomQuote);
  });
  // The lunch-hour surge on the slot picked from the grid. Never on hours typed
  // by hand or on quoted work, which have no slot. The server adds it to the
  // bill; it is shown here so the office quotes the same figure.
  const lunchSurge = !isQuotedWork ? money(pickedSlot?.lunchSurgeAmount ?? 0) : 0;
  const payableWithSurge = money(totals.payable + lunchSurge);
  const watchedFromTime = Form.useWatch<string | undefined>("scheduledFromTime", form);
  const watchedHours = Form.useWatch<number | undefined>("durationHours", form);
  // Shown back rather than asked for, so nobody has to do the arithmetic and
  // nobody can disagree with it: the same sum the server uses for the slot.
  const quotedEndTime =
    watchedFromTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(watchedFromTime) && watchedHours
      ? dayjs(`2000-01-01T${watchedFromTime}`)
          .add(Math.round(Number(watchedHours) * 60), "minute")
          .format("HH:mm")
      : null;
  // Every city, not just the ones this customer has an address in — a booking
  // taken for a new customer, or for a relative in another city, had no city to
  // pick at all before.
  const { data: cities = [] } = useQuery<{ id: number; name: string }[]>({
    queryKey: ["cities-all", "active"],
    queryFn: () =>
      apiClient
        .get<{ data: { id: number; name: string }[] }>("/geography/cities", { params: { active: "true" } })
        .then((r) => r.data.data),
    enabled: open,
  });

  // ── When a customer is picked, auto-fill basic fields ──
  useEffect(() => {
    if (!selectedCustomer) return;
    form.setFieldsValue({
      customerName: selectedCustomer.name ?? "",
      customerPhone: selectedCustomer.phone,
      customerAltPhone: selectedCustomer.alternatePhone,
      customerEmail: selectedCustomer.email,
    });
    // Pre-select and apply default address if any
    const defaultAddr = selectedCustomer.addresses.find((a) => a.isDefault && a.isActive)
      ?? selectedCustomer.addresses.find((a) => a.isActive);
    if (defaultAddr) {
      form.setFieldsValue({ customerAddressId: defaultAddr.id });
      // Directly set address fields to ensure they are populated
      form.setFieldsValue({
        serviceAddress: formatAddress(defaultAddr),
        // The saved address already knows its pincode; making the operator
        // retype it is how the two end up disagreeing.
        servicePincode: defaultAddr.pincode ?? undefined,
        cityId: defaultAddr.city.id,
        latitude: Number(defaultAddr.latitude),
        longitude: Number(defaultAddr.longitude),
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCustomer]);

  const applyAddress = (addressId: number | undefined) => {
    if (!addressId || !selectedCustomer) return;
    const addr = selectedCustomer.addresses.find((a) => a.id === addressId);
    if (!addr) return;
    form.setFieldsValue({
      serviceAddress: formatAddress(addr),
      servicePincode: addr.pincode ?? undefined,
      cityId: addr.city.id,
      latitude: Number(addr.latitude),
      longitude: Number(addr.longitude),
    });
  };

  const activeAddresses = useMemo(
    () => (selectedCustomer?.addresses ?? []).filter((a) => a.isActive),
    [selectedCustomer],
  );

  const resetAfterClose = (visible: boolean) => {
    if (!visible) {
      form.resetFields();
      setSelectedCustomerId(undefined);
      setCustomerSearch("");
      setHasPasted(false);
      // The slot lives outside the form, so resetFields does not clear it.
      // Left behind, the next booking would open with a time chosen for
      // somebody else's job, on another day, for another service.
      setPickedSlot(undefined);
      setSlotMissing(false);
      setWalletAmount(null);
      setAdvanceIds([]);
      advancesTickedFor.current = null;
    }
  };

  // ── Mutation ──
  const createMutation = useMutation({
    mutationFn: (values: CreateBookingPayload) => createBooking(values),
    onSuccess: () => {
      void message.success("Booking created");
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["booking-stats"] });
      onClose();
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      void message.error(msg ?? "Failed to create booking");
    },
  });

  const onFinish = (raw: Record<string, unknown>) => {
    if (!isQuotedWork && !hasTime) {
      setSlotMissing(true);
      void message.error("Pick a time slot for this booking");
      return;
    }
    const items =
      (raw["items"] as Array<{ serviceId?: number; serviceVariantId?: number; name: string; unitPrice: number; quantity: number }> | undefined) ?? [];
    const subtotal = items.reduce((acc, it) => acc + (it.unitPrice ?? 0) * (it.quantity ?? 1), 0);
    // The server only recomputes tax for an online payment; for an office
    // booking it records what it is sent, and it was being sent none.
    const taxTotal = items.reduce(
      (acc, it) => acc + lineTax(services.find((s) => s.id === it.serviceId), it.unitPrice ?? 0, it.quantity ?? 1),
      0,
    );

    const firstServiceId = items.find((it) => it.serviceId)?.serviceId;
    const submittedCategoryId = firstServiceId
      ? services.find((s) => s.id === firstServiceId)?.categoryId
      : undefined;

    // The slot's own hours are what matter: the backend builds slotStartAt
    // from them, and scheduled dispatch is driven entirely by that timestamp.
    // These slots come from the customer endpoint and have no catalogue row,
    // so timeSlotId is only sent when one happens to match the same hours.
    const matchingCatalogueSlot = pickedSlot
      ? slots.find((slot) => slot.fromTime === pickedSlot.time && slot.toTime === pickedSlot.endTime)
      : undefined;

    const payload: CreateBookingPayload = {
      idempotencyKey: crypto.randomUUID(),
      customerId: selectedCustomerId,
      customerAddressId: raw["customerAddressId"] as number | undefined,
      cityId: raw["cityId"] as number,
      serviceCategoryId: submittedCategoryId,
      timeSlotId: matchingCatalogueSlot?.id,
      customerName: raw["customerName"] as string,
      customerPhone: raw["customerPhone"] as string,
      customerAltPhone: raw["customerAltPhone"] as string | undefined,
      customerEmail: raw["customerEmail"] as string | undefined,
      bookingSource: (raw["bookingSource"] as LeadSource | undefined) || undefined,
      telecallerId: (raw["telecallerId"] as number | undefined) || undefined,
      serviceAddress: raw["serviceAddress"] as string,
      servicePincode: raw["servicePincode"] as string | undefined,
      latitude: raw["latitude"] as number | undefined,
      longitude: raw["longitude"] as number | undefined,
      scheduledDate: raw["scheduledDate"]
        ? dayjs(raw["scheduledDate"] as string).format("YYYY-MM-DD")
        : undefined,
      // Quoted work carries the window the office typed; everything else
      // carries the slot it picked.
      scheduledFromTime: isQuotedWork
        ? (raw["scheduledFromTime"] as string)
        : pickedSlot?.time,
      scheduledToTime: isQuotedWork
        ? (quotedEndTime ?? undefined)
        : pickedSlot?.endTime,
      // Only sent for quoted work. For a catalogue service the server works it
      // out, and stating it here would let the form overrule the catalogue.
      serviceDurationMinutes: isQuotedWork && watchedHours
        ? Math.round(Number(watchedHours) * 60)
        : undefined,
      customerNotes: raw["customerNotes"] as string | undefined,
      adminNotes: raw["adminNotes"] as string | undefined,
      items: items.map((it) => ({
        serviceId: it.serviceId,
        // Set only when the office chose a package; the server turns it into
        // the CustomerServicePackage the customer draws visits from.
        serviceVariantId: it.serviceVariantId,
        name: it.name,
        quantity: it.quantity ?? 1,
        unitPrice: it.unitPrice,
        totalAmount: (it.unitPrice ?? 0) * (it.quantity ?? 1),
      })),
      subtotal: money(subtotal),
      taxTotal: money(taxTotal),
      payableTotal: money(subtotal + taxTotal),
      // Added to the bill by the server, on top of payableTotal.
      ...(lunchSurge > 0 ? { lunchSurgeAmount: lunchSurge } : {}),
      // How the time was chosen, and what the grid said then — so the
      // dispatch report can tell a slot that was free from one typed in.
      slotChoice: isQuotedWork
        ? { source: "QUOTED" }
        : {
            source: "GRID",
            ...(pickedSlot?.heroesAvailable != null ? { heroesAvailable: pickedSlot.heroesAvailable } : {}),
            ...(pickedSlot?.heroPool != null ? { heroPool: pickedSlot.heroPool } : {}),
            ...(pickedSlot?.heroesNeeded != null ? { heroesNeeded: pickedSlot.heroesNeeded } : {}),
          },
      // The server quotes this against the real balance and refuses what it
      // cannot allow, so sending it is asking rather than deciding.
      ...(walletAmount && walletAmount > 0 ? { walletAmount: money(walletAmount) } : {}),
      // Only for a customer picked from the list: an advance is that
      // customer's money, and the server checks it is.
      ...(selectedCustomerId && advanceIds.length > 0 ? { advanceIds } : {}),
    };
    createMutation.mutate(payload);
  };

  /** The least a line may be priced at: its package's price, else the service's. None for quoted work. */
  const catalogueFloor = (serviceId?: number, variantId?: number): number | undefined => {
    const svc = services.find((s) => s.id === serviceId);
    if (!svc || svc.allowsCustomQuote) return undefined;
    const variant = variantId ? (variantsByService?.[svc.id] ?? []).find((v) => v.id === variantId) : undefined;
    return priceFor(svc, variant);
  };

  // When picking a service in the items list, auto-fill name + price
  const handleServicePick = (rowName: number, serviceId: number) => {
    const svc = services.find((s) => s.id === serviceId);
    if (!svc) return;
    const items = (form.getFieldValue("items") ?? []) as Array<Record<string, unknown>>;
    if (items[rowName]) {
      items[rowName]["serviceId"] = svc.id;
      // Quoted work keeps whatever the office types — "Cleaning the mall", not
      // "Custom / Quoted work", which is the catalogue's filing name and tells
      // the customer and the hero nothing about the job.
      items[rowName]["name"] = svc.allowsCustomQuote ? "" : svc.name;
      items[rowName]["unitPrice"] = priceFor(svc) ?? 0;
      // A service change abandons whatever package was on the old one.
      items[rowName]["serviceVariantId"] = undefined;
      if (!items[rowName]["quantity"]) items[rowName]["quantity"] = 1;
      form.setFieldsValue({ items });
    }
  };

  /**
   * Applies a package choice, and the price that comes with it.
   *
   * The price was left for the office to type, and a three-visit pack went out
   * at the one-visit price because nothing on screen said it had not changed.
   * The catalogue already knows what the package costs, so it fills itself in
   * — still editable, because an office booking is allowed to be a negotiated
   * one. Clearing the package puts the single-visit price back.
   *
   * Writes the variant id by hand: passing onChange to a Form.Item child
   * replaces the one the form injects, so the field would otherwise never be
   * recorded.
   */
  const handleVariantPick = (rowName: number, variantId?: number) => {
    const items = (form.getFieldValue("items") ?? []) as Array<Record<string, unknown>>;
    const row = items[rowName];
    if (!row) return;
    row["serviceVariantId"] = variantId;

    const serviceId = Number(row["serviceId"]);
    const svc = services.find((x) => x.id === serviceId);
    const variant = variantId
      ? (variantsByService?.[serviceId] ?? []).find((v) => v.id === variantId)
      : undefined;
    const price = priceFor(svc, variant);
    if (price !== undefined) row["unitPrice"] = price;

    form.setFieldsValue({ items });
  };

  const narrow = screens.lg === false;
  const customerDone = Boolean(watchedName?.trim() && /^[6-9]\d{9}$/.test(watchedPhone ?? ""));
  const locationDone = Boolean(watchedAddress?.trim() && /^\d{6}$/.test(watchedPincode ?? "") && watchedLatitude != null && watchedCityId);
  const chosenLines = (watchedItems ?? []).filter((line) => line?.serviceId != null);
  const servicesDone = chosenLines.length > 0;
  const timeDone = Boolean(watchedDate) && (isQuotedWork ? Boolean(watchedFromTime && quotedEndTime) : hasTime);
  const cityName = cities.find((c) => c.id === watchedCityId)?.name;
  const timeLabel = isQuotedWork
    ? (watchedFromTime && quotedEndTime ? `${watchedFromTime} – ${quotedEndTime}` : null)
    : pickedSlot
      ? `${pickedSlot.time} – ${pickedSlot.endTime}`
      : null;
  const steps = [
    { label: "Customer", done: customerDone },
    { label: "Service location", done: locationDone },
    { label: "Services", done: servicesDone },
    { label: "Date & time", done: timeDone },
  ];

  return (
    <Drawer
      rootClassName="nb-drawer"
      title={
        <div className="nb-title">
          <span className="nb-title-main">New booking</span>
          <span className="nb-title-sub">Customer, place, services and time — the summary on the right keeps the total.</span>
        </div>
      }
      open={open}
      onClose={onClose}
      afterOpenChange={resetAfterClose}
      forceRender
      styles={{ wrapper: { width: narrow ? "100%" : "1080px" } }}
      extra={
        <Button
          icon={<SnippetsOutlined />}
          onClick={pasteBooking}
          type={hasPasted ? "primary" : "default"}
        >
          {hasPasted ? "Pasted" : "Paste copied booking"}
        </Button>
      }
      footer={
        <div className="nb-footer">
          <span className="nb-footer-total">
            {totals.subtotal > 0 ? <>Total payable<strong>₹ {payableWithSurge.toFixed(2)}</strong></> : `${steps.filter((s) => s.done).length} of ${steps.length} steps done`}
          </span>
          <Space>
            <Button onClick={onClose}>Cancel</Button>
            <Button type="primary" loading={createMutation.isPending} onClick={() => form.submit()}>
              Create booking
            </Button>
          </Space>
        </div>
      }
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        // Some fields (a line's price) show no message of their own; say what stopped the save.
        onFinishFailed={({ errorFields }) => void message.error(errorFields[0]?.errors[0] ?? "Check the form")}
        requiredMark="optional"
      >
        <div className={`nb-layout${narrow ? " is-narrow" : ""}`}>
          <div className="nb-steps">
            {/* ── 1. Customer ─────────────────────────────────────────── */}
            <section className={`nb-section${customerDone ? " is-done" : ""}`}>
              <div className="nb-section-head">
                <div className="nb-section-heading">
                  <span className="nb-step-no">{customerDone ? <CheckOutlined /> : 1}</span>
                  <div>
                    <div className="nb-section-title">Customer</div>
                    <div className="nb-section-hint">Pick an existing customer, or type a new one&apos;s details</div>
                  </div>
                </div>
              </div>
              <div className="nb-section-body">
                <Form.Item
                  label="Find customer"
                  help="Leave empty for a new customer: an account is opened for the phone number when the booking is saved."
                  style={{ marginBottom: 20 }}
                >
                  <Select
                    showSearch
                    allowClear
                    size="large"
                    placeholder="Search by name or phone"
                    value={selectedCustomerId}
                    onChange={(v: number | undefined) => {
                      setSelectedCustomerId(v);
                      // Advances belong to one customer; a choice made for another
                      // must not ride along.
                      setAdvanceIds([]);
                      // Nor may their saved address or wallet money, once the
                      // customer is cleared.
                      if (v == null) {
                        form.setFieldValue("customerAddressId", undefined);
                        setWalletAmount(null);
                      }
                    }}
                    onSearch={(v) => setCustomerSearch(v)}
                    filterOption={false}
                    loading={searchingCustomers}
                    notFoundContent={
                      !canSearchCustomers
                        ? "Type a name or phone number to search"
                        : searchingCustomers
                          ? "Searching..."
                          : "No matching customers"
                    }
                    suffixIcon={<SearchOutlined />}
                  >
                    {customerOptions.map((c: CustomerListItem) => (
                      <Option key={c.id} value={c.id} label={c.name ?? c.phone}>
                        <Space>
                          {/* Somebody who signed in and never filled in a profile is
                              known by their number. Leading with "Unnamed" put the one
                              thing that identifies them in second place. */}
                          <span style={{ fontWeight: 500 }}>{c.name ?? c.phone}</span>
                          {c.name ? (
                            <Text type="secondary">{c.phone}</Text>
                          ) : (
                            <Text type="secondary">no name on the account yet</Text>
                          )}
                          {c.addresses[0]?.city?.name && (
                            <Tag style={{ marginLeft: 4 }}>{c.addresses[0].city.name}</Tag>
                          )}
                        </Space>
                      </Option>
                    ))}
                  </Select>
                </Form.Item>

                {selectedCustomer && (
                  <div className="nb-customer-chip">
                    <UserOutlined />
                    <Text strong>{selectedCustomer.name ?? selectedCustomer.phone}</Text>
                    <Text type="secondary">{selectedCustomer.phone}</Text>
                    <Text type="secondary" style={{ marginLeft: "auto", fontSize: 12 }}>Details filled from the account</Text>
                  </div>
                )}

                <div className="nb-grid-2">
                  <Form.Item name="customerName" label="Name" rules={[{ required: true }]}>
                    <Input placeholder="Full name" disabled={!!selectedCustomer} />
                  </Form.Item>
                  <Form.Item
                    name="customerPhone"
                    label="Phone"
                    // Not maxLength: the browser clips the pasted text before any of it
                    // is cleaned up, so "98765 43210" arrived as "98765 4321" and the
                    // last digit was lost without a sound. normalise strips the spaces,
                    // the +91 and the leading 0 first, then keeps the ten digits.
                    normalize={normalisePhone}
                    rules={[
                      { required: true, message: "Required" },
                      { pattern: /^[6-9]\d{9}$/, message: "Enter valid 10-digit Indian mobile" },
                    ]}
                  >
                    <Input placeholder="0000000001" prefix="+91" disabled={!!selectedCustomer} />
                  </Form.Item>
                  <Form.Item name="customerAltPhone" label="Alternate phone" normalize={normalisePhone}>
                    <Input placeholder="0000000001" prefix="+91" disabled={!!selectedCustomer} />
                  </Form.Item>
                  <Form.Item name="customerEmail" label="Email">
                    <Input placeholder="email@example.com" disabled={!!selectedCustomer} />
                  </Form.Item>
                  <Form.Item
                    name="bookingSource"
                    label="Source"
                    extra="Where this booking came from. Left empty, it follows the customer (their Instagram or WhatsApp source, else Dashboard)."
                  >
                    <Select allowClear placeholder="Automatic" options={OFFICE_SOURCE_OPTIONS} />
                  </Form.Item>
                  <Form.Item
                    name="telecallerId"
                    label="Telecaller"
                    extra="Whose sale this is, when you are taking it down for a telecaller. It counts for them in Telecalling → Team report once completed and paid."
                  >
                    <Select
                      allowClear
                      showSearch
                      optionFilterProp="label"
                      placeholder="None"
                      loading={telecallers.isLoading}
                      options={(telecallers.data ?? []).map((t) => ({ value: t.id, label: t.name }))}
                    />
                  </Form.Item>
                </div>
              </div>
            </section>

            {/* ── 2. Service location ─────────────────────────────────── */}
            <section className={`nb-section${locationDone ? " is-done" : ""}`}>
              <div className="nb-section-head">
                <div className="nb-section-heading">
                  <span className="nb-step-no">{locationDone ? <CheckOutlined /> : 2}</span>
                  <div>
                    <div className="nb-section-title">Service location</div>
                    <div className="nb-section-hint">Where the hero goes — the map pin is what arrival is checked against</div>
                  </div>
                </div>
              </div>
              <div className="nb-section-body">
                {selectedCustomer && activeAddresses.length === 0 && (
                  <Alert
                    type="warning"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="This customer has no saved address. Add one from their profile or type the address below."
                  />
                )}

                {selectedCustomer && activeAddresses.length > 0 && (
                  <Form.Item name="customerAddressId" label="Saved address">
                    <Select placeholder="Select a saved address" onChange={(v) => applyAddress(v as number)}>
                      {activeAddresses.map((a) => (
                        <Option key={a.id} value={a.id}>
                          <Space>
                            {a.isDefault && <Tag color="purple">Default</Tag>}
                            <span>{a.label || "Home"} — {formatAddress(a)}</span>
                          </Space>
                        </Option>
                      ))}
                    </Select>
                  </Form.Item>
                )}

                <Form.Item
                  name="serviceAddress"
                  label="Address"
                  rules={[{ required: true, message: "Address is required" }]}
                >
                  <Input.TextArea rows={2} placeholder="House / flat, street, landmark" />
                </Form.Item>

                <div className="nb-grid-2">
                  {/* Required, and on its own line rather than buried in the address
                      text. It is what decides whether a hub can reach the address at
                      all, and a pincode typed into free text cannot be checked. */}
                  <Form.Item
                    name="servicePincode"
                    label="Pincode"
                    rules={[
                      { required: true, message: "Pincode is required" },
                      { pattern: /^\d{6}$/, message: "Six digits" },
                    ]}
                  >
                    <Input
                      maxLength={6}
                      inputMode="numeric"
                      placeholder="6 digits"
                      onChange={(event) => {
                        const digits = event.target.value.replace(/\D/g, "").slice(0, 6);
                        form.setFieldValue("servicePincode", digits);
                      }}
                    />
                  </Form.Item>
                  <Form.Item name="cityId" label="City" rules={[{ required: true, message: "Required" }]}>
                    <Select placeholder="Select city" showSearch optionFilterProp="children">
                      {cities.map((c) => (
                        <Option key={c.id} value={c.id}>{c.name}</Option>
                      ))}
                    </Select>
                  </Form.Item>
                </div>

                <div style={{ display: "none" }}>
                  <Form.Item name="longitude"><InputNumber /></Form.Item>
                </div>

                {/* Dispatch offers a job to the nearest hero, so a booking with no
                    coordinates cannot be offered by distance at all. It is also what
                    the hero's arrival is checked against: the start OTP is only made
                    once they are within 50 m of this pin, so it is required. A saved
                    address fills it in; anything else has to be pinned here. */}
                <Form.Item
                  name="latitude"
                  label="Customer location (coordinates)"
                  extra="Only enter the customer's location coordinates. An existing customer's saved coordinates fill in by themselves; for a new customer, ask them to share their location."
                  rules={[
                    {
                      required: true,
                      message: "Enter the customer's location coordinates and press Find — the hero can only start once they are within 50 m of it.",
                    },
                  ]}
                >
                  <PinnedLocationField
                    longitude={watchedLongitude}
                    onPicked={({ longitude, address }) => {
                      form.setFieldsValue({ longitude });
                      // Only offer Google's wording when the office has not written
                      // its own — the caller's landmark beats a formatted address.
                      if (address && !form.getFieldValue("serviceAddress")) {
                        form.setFieldsValue({ serviceAddress: address });
                      }
                    }}
                  />
                </Form.Item>
              </div>
            </section>

            {/* ── 3. Services ─────────────────────────────────────────── */}
            <section className={`nb-section${servicesDone ? " is-done" : ""}`}>
              <div className="nb-section-head">
                <div className="nb-section-heading">
                  <span className="nb-step-no">{servicesDone ? <CheckOutlined /> : 3}</span>
                  <div>
                    <div className="nb-section-title">Services</div>
                    <div className="nb-section-hint">What is being done, how many and at what price</div>
                  </div>
                </div>
              </div>
              <div className="nb-section-body">
                <Form.List name="items">
                  {(fields, { add, remove }) => (
                    <>
                      {fields.length > 0 && (
                        <div className="nb-line-labels">
                          <span>Service</span>
                          <span>Qty</span>
                          <span>Unit price</span>
                          <span />
                        </div>
                      )}
                      {fields.map(({ key, name }) => (
                        <div key={key} className="nb-line">
                          <div className="nb-line-main">
                            <Form.Item name={[name, "serviceId"]} noStyle>
                              <Select
                                placeholder="Select service"
                                onChange={(v: number) => handleServicePick(name, v)}
                                showSearch
                                optionFilterProp="children"
                              >
                                {pickableServices.map((s) => (
                                  <Option key={s.id} value={s.id}>
                                    {s.name}
                                    {(s.workerCount ?? 1) > 1 ? ` · ${s.workerCount} heroes` : ""}
                                  </Option>
                                ))}
                              </Select>
                            </Form.Item>
                            <Form.Item name={[name, "quantity"]} noStyle initialValue={1}>
                              <InputNumber min={1} placeholder="Qty" style={{ width: "100%" }} />
                            </Form.Item>
                            <Form.Item
                              name={[name, "unitPrice"]}
                              noStyle
                              rules={[
                                { required: true, message: "Price" },
                                ({ getFieldValue }) => ({
                                  // The catalogue's price, or the package's, is the floor:
                                  // the office may charge more, never less (the server holds
                                  // to the same rule).
                                  validator(_, value?: number) {
                                    const floor = catalogueFloor(
                                      getFieldValue(["items", name, "serviceId"]) as number | undefined,
                                      getFieldValue(["items", name, "serviceVariantId"]) as number | undefined,
                                    );
                                    if (floor == null || value == null || Number(value) >= floor) return Promise.resolve();
                                    return Promise.reject(new Error(`Not below ₹${floor} — you can charge more, not less`));
                                  },
                                }),
                              ]}
                            >
                              <InputNumber min={0} prefix="₹" placeholder="Price" style={{ width: "100%" }} />
                            </Form.Item>
                            <Tooltip title="Remove this service">
                              <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(name)} aria-label="Remove service" />
                            </Tooltip>
                          </div>
                          {/* Hidden for a catalogue service, where the name is the
                              service's own. Quoted work has no name until somebody
                              writes down what the job is, so it asks. */}
                          <Form.Item
                            noStyle
                            shouldUpdate={(prev, next) =>
                              prev.items?.[name]?.serviceId !== next.items?.[name]?.serviceId
                            }
                          >
                            {({ getFieldValue }) => {
                              const picked = services.find(
                                (s) => s.id === getFieldValue(["items", name, "serviceId"]),
                              );
                              return picked?.allowsCustomQuote ? (
                                <div className="nb-line-extra">
                                  <Form.Item
                                    name={[name, "name"]}
                                    noStyle
                                    rules={[{ required: true, message: "Say what the job is" }]}
                                  >
                                    <Input placeholder="What the job is — e.g. Cleaning the mall, ground floor" />
                                  </Form.Item>
                                </div>
                              ) : (
                                <Form.Item name={[name, "name"]} noStyle hidden>
                                  <Input />
                                </Form.Item>
                              );
                            }}
                          </Form.Item>
                          {/* One hero cannot do a 4 BHK deep clean. Saying so here,
                              while the booking is being taken, is the only moment
                              anyone can still plan for it — by the time it is
                              assigned the shortfall is someone else's surprise. */}
                          <Form.Item
                            noStyle
                            shouldUpdate={(prev, next) =>
                              prev.items?.[name]?.serviceId !== next.items?.[name]?.serviceId
                            }
                          >
                            {({ getFieldValue }) => {
                              const picked = services.find(
                                (s) => s.id === getFieldValue(["items", name, "serviceId"]),
                              );
                              const packages = (variantsByService?.[getFieldValue(["items", name, "serviceId"])] ?? [])
                                .filter(isPackageVariant);
                              const needed = picked?.workerCount ?? 1;
                              // Shown on every line, not only the ones that take a
                              // team. Hiding it for a one-hero service meant a booking
                              // with two services told you about one of them and said
                              // nothing about the other, which reads as missing
                              // information rather than as "this one needs one".
                              if (!picked) return null;
                              return (
                                <div className="nb-line-extra">
                                  {packages.length > 0 && (
                                    <div style={{ marginBottom: 8 }}>
                                      <Form.Item name={[name, "serviceVariantId"]} noStyle>
                                        <Select
                                          allowClear
                                          style={{ width: "100%", maxWidth: 460 }}
                                          placeholder="Single visit — or choose a package"
                                          options={packages.map((v) => ({
                                            value: v.id,
                                            label: `${v.name} · ${variantVisits(v)} visits${v.validityDays ? ` · ${v.validityDays} days` : ""}`,
                                          }))}
                                          onChange={(value?: number) => handleVariantPick(name, value)}
                                        />
                                      </Form.Item>
                                      <Text type="secondary" style={{ display: "block", fontSize: 11.5, marginTop: 4 }}>
                                        A package puts the customer on it and fills in its price; leave empty for a
                                        one-off visit. Change the price if you are charging something else.
                                      </Text>
                                    </div>
                                  )}
                                  <Tag
                                    color={needed > 1 ? "blue" : "default"}
                                    icon={<TeamOutlined />}
                                    style={{ marginInlineEnd: 6 }}
                                  >
                                    Needs {needed} hero{needed === 1 ? "" : "es"}
                                  </Tag>
                                  {needed > 1 && (
                                    <Text type="secondary" style={{ fontSize: 12 }}>
                                      Assign one, then add {needed - 1} more to the team from the booking.
                                    </Text>
                                  )}
                                </div>
                              );
                            }}
                          </Form.Item>
                        </div>
                      ))}
                      <Button
                        className="nb-add-line"
                        type="dashed"
                        onClick={() => add({ quantity: 1 })}
                        icon={<PlusOutlined />}
                        block
                      >
                        {fields.length === 0 ? "Add a service" : "Add another service"}
                      </Button>
                    </>
                  )}
                </Form.List>
              </div>
            </section>

            {/* ── 4. Date & time ──────────────────────────────────────── */}
            {/* After the services on purpose: these are the times a customer
                would be offered for THIS service, so there is nothing to ask for
                until one is chosen. Same endpoint, same rules and the same
                grouping as the app, so the office never offers a slot the app
                would refuse. */}
            <section className={`nb-section${timeDone ? " is-done" : ""}`}>
              <div className="nb-section-head">
                <div className="nb-section-heading">
                  <span className="nb-step-no">{timeDone ? <CheckOutlined /> : 4}</span>
                  <div>
                    <div className="nb-section-title">Date & time</div>
                    <div className="nb-section-hint">The same slots the customer app would offer for these services</div>
                  </div>
                </div>
              </div>
              <div className="nb-section-body">
                <Form.Item
                  name="scheduledDate"
                  label="Date"
                  rules={[{ required: true, message: "Pick the date" }]}
                  style={{ maxWidth: 280 }}
                >
                  <DatePicker style={{ width: "100%" }} format="ddd, DD MMM YYYY" disabledDate={(d) => d.isBefore(dayjs(), "day")} />
                </Form.Item>

                {isQuotedWork ? (
                  <>
                    <Alert
                      type="info"
                      showIcon
                      style={{ marginBottom: 12 }}
                      message="Quoted work — type the window"
                      description="There are no standard slots for a job like this. The hours you enter are what the booking blocks out, so the rest of that hero's day is offered correctly to everyone else."
                    />
                    <div className="nb-grid-3">
                      <Form.Item
                        name="scheduledFromTime"
                        label="Start time"
                        rules={[
                          { required: true, message: "Required" },
                          { pattern: /^([01]\d|2[0-3]):[0-5]\d$/, message: "HH:MM" },
                        ]}
                      >
                        <Input placeholder="09:00" />
                      </Form.Item>
                      <Form.Item
                        name="durationHours"
                        label="Hours"
                        rules={[{ required: true, message: "Required" }]}
                        extra="Quarter-hours are fine"
                      >
                        <InputNumber min={0.25} max={12} step={0.5} style={{ width: "100%" }} placeholder="4" />
                      </Form.Item>
                      <Form.Item label="Ends at">
                        <Input disabled value={quotedEndTime ?? "—"} />
                      </Form.Item>
                    </div>
                  </>
                ) : (
                  <div style={{ marginBottom: 12 }}>
                    <ServiceSlotGrid
                      cityId={watchedCityId}
                      date={watchedDate ? dayjs(watchedDate).format("YYYY-MM-DD") : undefined}
                      serviceId={firstChosenServiceId}
                      quantity={firstChosenQuantity}
                      extraItems={otherChosenLines}
                      latitude={watchedLatitude}
                      longitude={watchedLongitude}
                      value={pickedSlot}
                      onChange={(slot) => { setPickedSlot(slot); setSlotMissing(false); }}
                    />
                  </div>
                )}
                {!isQuotedWork && slotMissing && !hasTime && (
                  <Alert
                    type="error"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="A time is required. Pick a slot."
                  />
                )}
              </div>
            </section>

            {/* ── 5. Notes ────────────────────────────────────────────── */}
            <section className="nb-section">
              <div className="nb-section-head">
                <div className="nb-section-heading">
                  <span className="nb-step-no">5</span>
                  <div>
                    <div className="nb-section-title">Notes</div>
                    <div className="nb-section-hint">Optional</div>
                  </div>
                </div>
              </div>
              <div className="nb-section-body">
                <div className="nb-grid-2">
                  <Form.Item name="customerNotes" label="From the customer">
                    <Input.TextArea rows={3} placeholder="Special instructions the hero should see" />
                  </Form.Item>
                  <Form.Item name="adminNotes" label="Internal">
                    <Input.TextArea rows={3} placeholder="Office only — not shown to the customer" />
                  </Form.Item>
                </div>
              </div>
            </section>
          </div>

          {/* ── Summary ─────────────────────────────────────────────────── */}
          <aside className="nb-summary" aria-label="Booking summary">
            <div className="nb-summary-head">Booking summary</div>

            <div className="nb-summary-block">
              <ul className="nb-checklist">
                {steps.map((step) => (
                  <li key={step.label} className={step.done ? "is-done" : undefined}>
                    {step.done ? <CheckCircleFilled /> : <CheckCircleOutlined />}
                    {step.label}
                  </li>
                ))}
              </ul>
            </div>

            <div className="nb-summary-block">
              <div className="nb-summary-label">Customer</div>
              {watchedName || watchedPhone ? (
                <div className="nb-summary-value">
                  {watchedName || "—"}
                  {watchedPhone ? <Text type="secondary"> · {watchedPhone}</Text> : null}
                </div>
              ) : (
                <div className="nb-summary-empty">Not chosen yet</div>
              )}
            </div>

            <div className="nb-summary-block">
              <div className="nb-summary-label">Where & when</div>
              {watchedAddress ? (
                <div className="nb-summary-value">{watchedAddress}{cityName ? `, ${cityName}` : ""}</div>
              ) : (
                <div className="nb-summary-empty">No address yet</div>
              )}
              <div className="nb-summary-value" style={{ marginTop: 6 }}>
                {watchedDate ? dayjs(watchedDate).format("ddd, DD MMM") : <span className="nb-summary-empty">No date</span>}
                {timeLabel ? <Text type="secondary"> · {timeLabel}</Text> : null}
              </div>
            </div>

            <div className="nb-summary-block">
              <div className="nb-summary-label">Services</div>
              {chosenLines.length === 0 ? (
                <div className="nb-summary-empty">None added</div>
              ) : (
                chosenLines.map((line, index) => {
                  const service = services.find((s) => s.id === line?.serviceId);
                  const quantity = Number(line?.quantity ?? 1) || 1;
                  const amount = (Number(line?.unitPrice ?? 0) || 0) * quantity;
                  return (
                    <div key={`${line?.serviceId}-${index}`} className="nb-money-row">
                      <span>{service?.name ?? "Service"}{quantity > 1 ? ` × ${quantity}` : ""}</span>
                      <span>₹ {amount.toFixed(2)}</span>
                    </div>
                  );
                })
              )}
            </div>

            {totals.subtotal > 0 && (
              <div className="nb-summary-block">
                <div className="nb-money-row"><span>Subtotal</span><span>₹ {totals.subtotal.toFixed(2)}</span></div>
                <div className="nb-money-row"><span>GST</span><span>₹ {totals.taxTotal.toFixed(2)}</span></div>
                {lunchSurge > 0 && (
                  <div className="nb-money-row"><span>Lunch-hour surge (to the heroes)</span><span>₹ {lunchSurge.toFixed(2)}</span></div>
                )}
                <div className="nb-money-total"><span>Total payable</span><strong>₹ {payableWithSurge.toFixed(2)}</strong></div>

                {selectedCustomerId != null && walletBalance > 0 && (
                  <div style={{ borderTop: "1px dashed var(--jf-border)", marginTop: 10, paddingTop: 10 }}>
                    <Text type="secondary" style={{ fontSize: 12.5 }}>
                      Wallet · ₹ {walletBalance.toFixed(2)} available
                    </Text>
                    <Space size={6} style={{ display: "flex", marginTop: 6 }}>
                      <InputNumber
                        size="small"
                        min={0}
                        max={Math.min(walletBalance, payableWithSurge)}
                        step={1}
                        value={walletAmount ?? undefined}
                        onChange={(v) => setWalletAmount(v == null ? null : Number(v))}
                        placeholder="0"
                        style={{ width: 120 }}
                        prefix="₹"
                      />
                      <Button
                        size="small"
                        onClick={() => setWalletAmount(money(Math.min(walletBalance, payableWithSurge)))}
                      >
                        Use all
                      </Button>
                    </Space>
                    {(walletAmount ?? 0) > 0 && (
                      <div className="nb-money-row" style={{ marginTop: 6, fontWeight: 600 }}>
                        {/* With advances ticked the final figure is theirs, below. */}
                        <span>{advanceIds.length > 0 ? "After wallet" : "To collect"}</span>
                        <span>₹ {Math.max(0, money(payableWithSurge - (walletAmount ?? 0))).toFixed(2)}</span>
                      </div>
                    )}
                    <Text type="secondary" style={{ fontSize: 11, display: "block", marginTop: 4 }}>
                      Old subscription balances were carried here. The server checks how much may
                      actually be used.
                    </Text>
                  </div>
                )}

                {selectedCustomerId != null && usable && usable.advances.length > 0 && (
                  <AdvancePicker
                    advances={usable.advances}
                    walletEnabled={usable.walletEnabled}
                    chosen={advanceIds}
                    onChange={setAdvanceIds}
                    due={Math.max(0, money(payableWithSurge - (walletAmount ?? 0)))}
                  />
                )}
              </div>
            )}
          </aside>
        </div>
      </Form>
    </Drawer>
  );
}
