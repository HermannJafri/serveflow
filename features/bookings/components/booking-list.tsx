"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  DatePicker,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import { BOOKING_COPY_KEY } from "../utils/booking-clipboard";
import { FilterOutlined, CopyOutlined, EyeOutlined, FileExcelOutlined, FilePdfOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import apiClient from "@/services/api/client";
import { listActiveHubs } from "@/features/master/services/master-service";
import { listActiveCategories } from "@/features/catalog/services/catalog-service";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MobileResults } from "./mobile-results";
import { downloadBookingInvoicePdf, downloadBookingListExcel, exportErrorMessage, listBookings } from "../services/bookings-service";
import { useAccess } from "@/features/access/hooks/use-access";
import { BookingStatusBadge, PaymentStatusBadge, STATUS_LABEL } from "./booking-status-badge";
import type { BookingListItem, BookingStatus } from "../types";
import { LEAD_SOURCE_OPTIONS, type LeadSource } from "@/features/customers/lib/lead-source";
import { LeadSourceTag } from "@/features/customers/components/lead-source-tag";
import { formatTime12h } from "@/lib/utils/format-time";

const { Text } = Typography;
const { Option } = Select;
const { RangePicker } = DatePicker;

// Only offered on the "All" tab (statusFilter prop undefined) -- Assigned and
// In Progress still have their own dedicated tabs, everything else (including
// Pending/Completed/Cancelled, whose tabs were removed) is reachable here.
// A single option can cover both a live BookingStatus and its old-Jiffit
// equivalent at once (e.g. "In Progress" = live IN_PROGRESS rows + imported
// PENDING_QUOTE/RUNNING rows) so old and new bookings show up together under
// one plain-language status, with no "legacy" terminology exposed in the UI.
interface StatusFilterOption {
  value: string;
  label: string;
  statuses?: BookingStatus[];
  legacyStatuses?: string[];
}
// Trimmed to the old admin's own seven, 2026-09-16, plus On Hold and Pending
// Payment, which that trim dropped although the rest of the app carries them
// (badge, Booking Map filter, detail drawer) — a status not on this list is
// still shown when nothing is picked; it just cannot be filtered to on its
// own from here.
// Named exactly as the Status column's badge names them (STATUS_LABEL), so
// the word on a row is the word to pick here.
const STATUS_FILTER_OPTIONS: StatusFilterOption[] = [
  { value: "PENDING", label: STATUS_LABEL.PENDING_ASSIGNMENT, statuses: ["PENDING_ASSIGNMENT"], legacyStatuses: ["NEW_BOOKING"] },
  // Placed in the customer app to be paid online, and not paid yet: no hero is
  // sent until the payment lands. Left off the list before, so a customer
  // stuck at the payment step could not be found from here.
  { value: "PENDING_PAYMENT", label: STATUS_LABEL.PENDING_PAYMENT, statuses: ["PENDING_PAYMENT"] },
  { value: "ASSIGNED", label: STATUS_LABEL.ASSIGNED, statuses: ["ASSIGNED"] },
  { value: "ACCEPTED", label: STATUS_LABEL.ACCEPTED, statuses: ["ACCEPTED"] },
  { value: "ON_THE_WAY", label: STATUS_LABEL.ON_THE_WAY, statuses: ["ON_THE_WAY"] },
  { value: "ARRIVED", label: STATUS_LABEL.ARRIVED, statuses: ["ARRIVED"] },
  { value: "IN_PROGRESS", label: STATUS_LABEL.IN_PROGRESS, statuses: ["IN_PROGRESS"], legacyStatuses: ["PENDING_QUOTE", "RUNNING"] },
  // Waiting rather than moving: nobody has started and the job is parked. Sits
  // beside Cancelled because both are states the list stops progressing in.
  // Imported HOLD rows come along for the ride, the same way New Bookings and
  // Working carry their own legacy equivalents.
  { value: "ON_HOLD", label: STATUS_LABEL.ON_HOLD, statuses: ["ON_HOLD"], legacyStatuses: ["HOLD"] },
  { value: "CANCELLED", label: STATUS_LABEL.CANCELLED, statuses: ["CANCELLED"] },
  // Home's four groups (stats/home.service.ts bucketOf), so a row clicked on a
  // Home card opens the same bookings it counted, old-system ones included.
  { value: "COMPLETED", label: STATUS_LABEL.COMPLETED, statuses: ["COMPLETED"], legacyStatuses: ["WORK_DONE"] },
  {
    value: "PROCESSING_ANY",
    label: "Processing (any)",
    statuses: ["ASSIGNED", "ACCEPTED", "ON_THE_WAY", "ARRIVED", "IN_PROGRESS"],
    legacyStatuses: ["RUNNING"],
  },
  {
    value: "PENDING_ANY",
    label: "Pending (any)",
    statuses: ["PENDING_ASSIGNMENT", "ON_HOLD", "PENDING_PAYMENT"],
    legacyStatuses: ["NEW_BOOKING", "PENDING_QUOTE", "HOLD"],
  },
  { value: "CANCELLED_ANY", label: "Cancelled or refunded", statuses: ["CANCELLED", "REFUNDED"] },
];

/**
 * What a link into the All tab asks for — Home's cards open it this way:
 * ?status=<option>&from=&to=&basis=BOOKED|JOB&kind=SINGLE|PACKAGE|ALL, and
 * region=home with stateId/hubId for Home's own region rule. Read once, when
 * the list opens; the filters are the user's to change after that.
 */
function linkedFilters(params: URLSearchParams) {
  const day = (key: string) => {
    const value = params.get(key);
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? dayjs(value) : null;
  };
  const id = (key: string) => {
    const value = Number(params.get(key));
    return Number.isInteger(value) && value > 0 ? value : undefined;
  };
  const from = day("from");
  const to = day("to") ?? from;
  const kind = params.get("kind");
  const region = params.get("region") === "home" && (id("stateId") || id("hubId"))
    ? { stateId: id("stateId"), hubId: id("hubId") }
    : undefined;
  return {
    status: STATUS_FILTER_OPTIONS.some((o) => o.value === params.get("status")) ? params.get("status")! : undefined,
    range: from && to ? ([from, to] as [dayjs.Dayjs, dayjs.Dayjs]) : null,
    basis: params.get("basis") === "BOOKED" ? ("BOOKED" as const) : ("JOB" as const),
    kind: (kind === "SINGLE" || kind === "PACKAGE" ? kind : "ALL") as "ALL" | "SINGLE" | "PACKAGE",
    region,
  };
}

interface City {
  id: number;
  name: string;
}

/**
 * What was actually booked, by name.
 *
 * This used to climb to the top-level service group, so a booking for
 * "Water Tank Cleaning - 1000L" read as "Water Tank Cleaning" and two
 * different jobs in the same group were indistinguishable in the list. The
 * group is a filing category; the service is the work.
 *
 * Deduplicated because a booking often repeats one service across rooms, and
 * a list cell that says the same thing three times tells you nothing.
 * Imported bookings carry no items at all — they fall back to the category,
 * which is the only thing the old system recorded.
 */
function serviceLabel(booking: BookingListItem) {
  // What was ordered first, the service it draws on second. A package purchase
  // records the pack's name on the item, and reading only the service turned
  // every size of every pack into the same word.
  const names = new Set(
    (booking.items ?? [])
      .map((item) => item.name?.trim() || item.service?.name)
      .filter((name): name is string => Boolean(name)),
  );
  return names.size
    ? [...names].join(", ")
    : (booking.serviceCategory?.name ?? null);
}

function renderHero(r: BookingListItem) {
  const helpers = r.teamMembers ?? [];
  if (r.assignedHero) {
    return (
      <div>
        <Text style={{ fontSize: 12 }}>
          {r.assignedHero.name ?? r.assignedHero.phone}
        </Text>
        {helpers.length > 0 && (
          <div>
            <Text type="secondary" style={{ fontSize: 11 }}>
              +{helpers.length} teammate{helpers.length > 1 ? "s" : ""}
            </Text>
          </div>
        )}
      </div>
    );
  }
  // No live assignment -- fall back to the historical (Task L) legacy
  // reference, same read-only resolution the detail drawer already
  // uses. Never a source of truth for dispatch, display only.
  const legacyName = r.legacyAssignedHero?.name ?? r.legacyAssignedHero?.phone ?? r.legacyAssignedHeroName;
  if (legacyName) {
    return (
      <Text style={{ fontSize: 12, fontStyle: "italic", opacity: 0.85 }}>
        {legacyName} <Text type="secondary" style={{ fontSize: 10 }}>(legacy)</Text>
      </Text>
    );
  }
  return (
    <Text type="secondary" style={{ fontSize: 12 }}>
      Unassigned
    </Text>
  );
}

function renderWorkDay(r: BookingListItem) {
  const pkg = r.purchasedPackages?.[0];
  if (!pkg) return <Text type="secondary">—</Text>;
  return pkg.isAlternate ? (
    <Tag color="purple">{pkg.alternateOption ?? "ALT"}</Tag>
  ) : (
    <Tag color="orange" title="Regular daily">REG</Tag>
  );
}

function renderBalance(r: BookingListItem) {
  const balance = r.purchasedPackages?.[0]?.legacyWalletBalance;
  if (balance == null) return <Text type="secondary">—</Text>;
  const value = Number(balance);
  // The old list flagged a subscription running dry below ₹200.
  return <Tag color={value < 200 ? "red" : "green"}>₹{Math.round(value)}</Tag>;
}

function renderScheduled(r: BookingListItem) {
  // scheduledFromTime — the booking's own snapshot field — over
  // timeSlot, which a legacy or hand-scheduled booking often has
  // no relation for even though it has a real time. Start time
  // only, matching the old admin's own Job Date column.
  const from = r.scheduledFromTime ?? r.timeSlot?.fromTime;
  return r.scheduledDate ? (
    <div>
      <div>{dayjs(r.scheduledDate).format("DD MMM YYYY")}</div>
      {from && (
        <Text type="secondary" style={{ fontSize: 12 }}>
          {formatTime12h(from)}
        </Text>
      )}
    </div>
  ) : (
    <Text type="secondary">—</Text>
  );
}

function renderPayment(r: BookingListItem) {
  const method = r.paymentMethod ?? r.legacyPaymentMethod;
  return (
    <Space direction="vertical" size={0}>
      <PaymentStatusBadge status={r.paymentStatus} />
      {method ? (
        <Text type="secondary" style={{ fontSize: 11 }}>
          {method === "MIXED" ? "Cash + online" : method}
        </Text>
      ) : null}
    </Space>
  );
}

interface Props {
  statusFilter?: BookingStatus;
  onSelect: (id: number) => void;
}

export function BookingList({ statusFilter, onSelect }: Props) {
  const { message } = App.useApp();
  const searchParams = useSearchParams();
  // Only the All tab takes its filters from a link; the status tabs are fixed.
  const [linked] = useState(() => (statusFilter === undefined ? linkedFilters(searchParams) : null));
  const [homeRegion, setHomeRegion] = useState(linked?.region);
  const mobile = useMediaQuery("(max-width: 767px)");
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState("");
  const [cityId, setCityId] = useState<number | undefined>();
  const [hubId, setHubId] = useState<number | undefined>();
  const [serviceCategoryId, setServiceGroupId] = useState<number | undefined>();
  // The old admin's three sidebar entries: every booking, single jobs only, or
  // subscription purchases only. 'SINGLE' stays the default so the status tabs
  // keep listing exactly what they always have.
  /**
   * Everything, unless somebody narrows it.
   *
   * This defaulted to single jobs, which left a tab labelled "All" quietly
   * hiding every package purchase and subscription visit on it — a booking the
   * customer had just made was nowhere on the screen that claims to show them
   * all, and nothing said which filter had eaten it.
   *
   * The Type column appears by itself when the list can hold more than one
   * kind, so the rows say which they are, and Single jobs is still a click
   * away for anyone who wants the old view.
   */
  const [bookingKind, setBookingKind] = useState<"ALL" | "SINGLE" | "PACKAGE">(linked?.kind ?? "ALL");
  const [workDays, setWorkDays] = useState<"MWF" | "TTS" | "REG" | undefined>();
  // "Completed, payment pending" is the one that matters to dispatch: a hero
  // with such a job, however old, is never offered new work.
  const [payment, setPayment] = useState<"PAID" | "UNPAID" | "COMPLETED_UNPAID" | undefined>();
  const [bookingSource, setBookingSource] = useState<LeadSource | undefined>();
  const [lowBalanceFirst, setLowBalanceFirst] = useState(false);
  // A value from STATUS_FILTER_OPTIONS, only used on the "All" tab.
  const [statusValue, setStatusValue] = useState<string | undefined>(linked?.status);
  // Which date column the All tab is ordered by, and which way.
  //
  // The All tab opens newest booking first, by when it was taken: the office
  // reads it to see what has just come in. Clicking the Scheduled header
  // orders it by the job's own day instead; the other tabs keep the server's
  // order until a header is clicked.
  const defaultSortKey: "CREATED" | null = statusFilter === undefined ? "CREATED" : null;
  const [sortKey, setSortKey] = useState<"CREATED" | "SCHEDULED" | null>(defaultSortKey);
  const [sortDir, setSortDir] = useState<"descend" | "ascend">("descend");
  const allTabOrder = sortKey ? `${sortKey}_${sortDir === "descend" ? "DESC" : "ASC"}` : null;
  // The All tab and the Payment Issues tab both mix rows with unrelated
  // scheduled dates, so both get the same header-click sort. Every other
  // tab is one status already sorted the useful way by the server.
  const sortableTab = statusFilter === undefined || statusFilter === "PENDING_PAYMENT";
  // No date to begin with, on every tab: the All tab shows every booking,
  // newest first, rather than only today's. Pick a range to narrow it.
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(linked?.range ?? null);
  const [dateTouched, setDateTouched] = useState(false);
  const effectiveDateRange = !dateTouched && search.trim() ? null : dateRange;
  // Whether the range above is read as the day the work is scheduled for or the
  // day the booking was taken. Job date is the list's own column, so it stays
  // the default.
  const [dateBasis, setDateBasis] = useState<"JOB" | "BOOKED">(linked?.basis ?? "JOB");
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const dateFrom = effectiveDateRange?.[0]?.format("YYYY-MM-DD");
  const dateTo = effectiveDateRange?.[1]?.format("YYYY-MM-DD");
  const selectedStatusOption = STATUS_FILTER_OPTIONS.find((o) => o.value === statusValue);
  const effectiveStatus = statusFilter ? [statusFilter] : selectedStatusOption?.statuses;
  const effectiveLegacyOriginalStatus = statusFilter ? undefined : selectedStatusOption?.legacyStatuses?.join(",");

  const copyBooking = (r: BookingListItem) => {
    localStorage.setItem(BOOKING_COPY_KEY, JSON.stringify(r));
    void message.success(`Copied booking ${r.bookingNo}`);
  };

  const downloadInvoice = async (booking: BookingListItem) => {
    setDownloadingInvoiceId(booking.id);
    try {
      await downloadBookingInvoicePdf(booking.id);
    } catch {
      void message.error("Could not download invoice");
    } finally {
      setDownloadingInvoiceId(null);
    }
  };

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-active"],
    queryFn: () =>
      apiClient
        .get<{ data: City[] }>("/geography/cities", { params: { active: "true" } })
        .then((r) => r.data.data),
  });

  // Hubs narrow to the picked city so the list stays relevant; service groups
  // are global.
  const { data: hubs = [] } = useQuery({
    queryKey: ["hubs-for-bookings", cityId, "active"],
    queryFn: () => listActiveHubs(cityId),
  });
  const { data: serviceCategories = [] } = useQuery({
    queryKey: ["catalog-categories", "active"],
    queryFn: listActiveCategories,
  });

  // The list's filters as the API takes them. The Excel download sends the
  // same set (without paging or order), so the file holds exactly the
  // bookings counted under the table.
  const filterParams = {
    status: effectiveStatus?.join(","),
    legacyOriginalStatus: effectiveLegacyOriginalStatus,
    search: search || undefined,
    cityId,
    // Home's state and hub stand in for the hub picker until cleared.
    ...(homeRegion ? { region: "home", stateId: homeRegion.stateId, hubId: homeRegion.hubId } : { hubId }),
    serviceCategoryId,
    payment,
    bookingSource,
    dateFrom,
    dateTo,
    ...(dateFrom && dateBasis === "BOOKED" ? { dateBasis } : {}),
    bookingKind,
    // Subscription-only; sending it on a single-job list would filter
    // everything out.
    ...(bookingKind === "PACKAGE" && workDays ? { workDays } : {}),
  };

  const { isSuperAdmin, can } = useAccess();
  const canExport = isSuperAdmin || can("bookings.export");
  const [exporting, setExporting] = useState(false);
  const exportExcel = async () => {
    setExporting(true);
    try {
      await downloadBookingListExcel(filterParams);
    } catch (err) {
      void message.error(await exportErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const { data, isLoading, isError } = useQuery({
    queryKey: [
      "bookings",
      { effectiveStatus, effectiveLegacyOriginalStatus, search, cityId, hubId, serviceCategoryId, payment, bookingSource, dateFrom, dateTo, dateBasis, page, bookingKind, workDays, lowBalanceFirst, allTabOrder, homeRegion },
    ],
    queryFn: () =>
      listBookings({
        ...filterParams,
        page,
        limit: 20,
        ...(bookingKind === "PACKAGE" && lowBalanceFirst
          ? { orderBy: "LOW_BAL" }
          // Nothing until a column header is clicked.
          //
          // Sending an order on every read meant the server's own was never
          // used, and the server's is the one that knows what a day's work
          // looks like: today and earlier, newest first, with the far-future
          // dates moved to the end so they cannot bury it. Sent literally —
          // scheduled descending — the list opened on November instead.
          //
          // A header click is still taken literally. That is what a header
          // click is for.
          : sortableTab && allTabOrder
            ? { orderBy: allTabOrder }
            : {}),
      }),
    refetchInterval: 15_000,
    refetchIntervalInBackground: false,
  });

  const extraFilters = [
    bookingKind !== "ALL", workDays, lowBalanceFirst, hubId, serviceCategoryId, payment, bookingSource,
    sortKey !== defaultSortKey || sortDir !== "descend",
  ].filter(Boolean).length;

  const columns: TableProps<BookingListItem>["columns"] = [
    {
      title: "Booking #",
      dataIndex: "bookingNo",
      key: "bookingNo",
      render: (no: string) => <Text strong>{no}</Text>,
    },
    // Only worth a column when the list can actually hold both kinds; the
    // single-job tabs would otherwise repeat "ST" down every row.
    ...(bookingKind !== "SINGLE"
      ? [
          {
            title: "Type",
            key: "kind",
            width: 70,
            render: (_: unknown, r: BookingListItem) => (
              <Tag color={r.isPackagePurchase ? "magenta" : "blue"}>{r.isPackagePurchase ? "SU" : "ST"}</Tag>
            ),
          },
        ]
      : []),
    {
      title: "Customer",
      key: "customer",
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 500 }}>{r.customerName}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {r.customerPhone}
          </Text>
        </div>
      ),
    },
    {
      // Name on top, city below it — the old admin's own layout.
      title: "Service",
      key: "service",
      render: (_, r) => (
        <div>
          <div>{serviceLabel(r) ?? <Text type="secondary">—</Text>}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.city?.name ?? "—"}</Text>
        </div>
      ),
    },
    {
      title: "Assigned",
      key: "hero",
      render: (_, r) => renderHero(r),
    },
    // A subscription has no single job date — it has a cadence and a prepaid
    // balance — so the old list swapped this column for those two.
    ...(bookingKind === "PACKAGE"
      ? [
          {
            title: "Work Day",
            key: "workDay",
            width: 100,
            render: (_: unknown, r: BookingListItem) => renderWorkDay(r),
          },
          {
            title: "Bal.",
            key: "balance",
            width: 110,
            render: (_: unknown, r: BookingListItem) => renderBalance(r),
          },
        ]
      : [
          {
            title: "Scheduled",
            key: "scheduled",
            // Sorted on the server, over the whole list — not just this page.
            sorter: sortableTab,
            sortOrder: sortableTab && sortKey === "SCHEDULED" ? sortDir : null,
            render: (_: unknown, r: BookingListItem) => renderScheduled(r),
          },
        ]),
    {
      title: "Status",
      key: "status",
      render: (_, r) => (
        <BookingStatusBadge status={r.status} legacyOriginalStatus={r.legacyOriginalStatus} />
      ),
    },
    {
      // When the booking was made — the old admin's own column, and what the
      // All tab now sorts by (newest first).
      title: "Created",
      key: "created",
      sorter: sortableTab,
      sortOrder: sortableTab && sortKey === "CREATED" ? sortDir : null,
      render: (_, r) => (
        <div>
          <div>{dayjs(r.createdAt).format("DD MMM YYYY")}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(r.createdAt).format("h:mm A")}</Text>
        </div>
      ),
    },
    {
      title: "Source",
      key: "bookingSource",
      render: (_, r) => <LeadSourceTag source={r.bookingSource} />,
    },
    {
      title: "Payment",
      key: "payment",
      // How it was paid, under whether it was paid. An old booking carries
      // its method only in legacyPaymentMethod, which is why the list read
      // blank for everything before the new system.
      render: (_, r) => renderPayment(r),
    },
    {
      title: "Amount",
      dataIndex: "payableTotal",
      key: "amount",
      align: "right",
      render: (v: string) => `₹${Number(v).toFixed(0)}`,
    },
    {
      title: "",
      key: "action",
      width: statusFilter === "PENDING_ASSIGNMENT" ? 126 : 84,
      render: (_, r) => (
        <Space size={4} onClick={(e) => e.stopPropagation()}>
          {statusFilter === "PENDING_ASSIGNMENT" && (
            <Tooltip title="Copy booking for re-use">
              <Button
                type="text"
                icon={<CopyOutlined />}
                onClick={() => copyBooking(r)}
              />
            </Tooltip>
          )}
          <Tooltip title="View details">
            <Button
              type="text"
              icon={<EyeOutlined />}
              onClick={() => onSelect(r.id)}
            />
          </Tooltip>
          <Tooltip title="Download invoice PDF">
            <Button
              type="text"
              icon={<FilePdfOutlined />}
              loading={downloadingInvoiceId === r.id}
              onClick={() => void downloadInvoice(r)}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div>
      {statusFilter === "PENDING_PAYMENT" && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Booked online, payment never completed"
          description="These bookings are on hold until the customer pays — no hero can be assigned to any of them, by hand or automatically. Open one to help the customer retry the payment link, switch them to Cash on Service, or cancel it."
        />
      )}
      <div className="booking-filters">
        <Input
          placeholder="Search bookings"
          aria-label="Search bookings"
          prefix={<SearchOutlined />}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          style={{ width: 280 }}
          allowClear
        />
        {statusFilter === undefined && (
          <Select
            aria-label="Booking status"
            placeholder="All statuses"
            value={statusValue}
            onChange={(v) => {
              setStatusValue(v);
              setPage(1);
            }}
            style={{ width: 220 }}
            allowClear
          >
            {STATUS_FILTER_OPTIONS.map((o) => (
              <Option key={o.value} value={o.value}>
                {o.label}
              </Option>
            ))}
          </Select>
        )}
        <Select
          aria-label="City"
          className={statusFilter ? "booking-full" : undefined}
          placeholder="All cities"
          value={cityId}
          onChange={(v) => {
            setCityId(v);
            // The hub list is city-scoped, so a hub picked under the previous
            // city would silently match nothing.
            setHubId(undefined);
            setPage(1);
          }}
          style={{ width: 180 }}
          allowClear
          showSearch={{ optionFilterProp: "children" }}
        >
          {cities.map((c) => (
            <Option key={c.id} value={c.id}>
              {c.name}
            </Option>
          ))}
        </Select>
        {homeRegion ? (
          <Tooltip title="The state and hub picked on Home. Close to use the city and hub filters instead.">
            <Tag
              className="booking-full"
              closable
              onClose={() => {
                setHomeRegion(undefined);
                setPage(1);
              }}
              style={{ display: "inline-flex", alignItems: "center", height: 32, margin: 0 }}
            >
              State / hub from Home
            </Tag>
          </Tooltip>
        ) : null}
        <RangePicker
          classNames={{ popup: { root: "jf-desk-popup jf-home-calendar" } }}
          value={effectiveDateRange}
          onChange={(dates) => {
            setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs] | null);
            setDateTouched(true);
            setPage(1);
          }}
          format="DD MMM YYYY"
          placeholder={["From date", "To date"]}
          allowClear
        />
        {/* What the range above means. Job date answers "who is working these
            days"; Booked on answers "what came in these days", which is what
            Home and the sales reports count by. */}
        <Select
          aria-label="Date basis"
          value={dateBasis}
          onChange={(v) => {
            setDateBasis(v);
            setPage(1);
          }}
          style={{ width: 150 }}
          disabled={!effectiveDateRange}
          options={[
            { value: "JOB", label: "Job date" },
            { value: "BOOKED", label: "Booked on" },
          ]}
        />
        {mobile && (
          <Button
            icon={<FilterOutlined />}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Hide" : "More"} filters{extraFilters ? ` (${extraFilters})` : ""}
          </Button>
        )}
        {(!mobile || expanded) && (
          <>
            <Select
              value={bookingKind}
              onChange={(v) => {
                setBookingKind(v);
                // Both extras only exist for subscriptions.
                setWorkDays(undefined);
                setLowBalanceFirst(false);
                setPage(1);
              }}
              style={{ width: 150 }}
              options={[
                { value: "SINGLE", label: "Single jobs" },
                { value: "PACKAGE", label: "Subscriptions" },
                { value: "ALL", label: "All bookings" },
              ]}
            />
            {bookingKind === "PACKAGE" && (
              <>
                <Select
                  placeholder="Work Days"
                  value={workDays}
                  onChange={(v) => {
                    setWorkDays(v);
                    setPage(1);
                  }}
                  style={{ width: 150 }}
                  allowClear
                  options={[
                    { value: "MWF", label: "MWF" },
                    { value: "TTS", label: "TTS" },
                    { value: "REG", label: "Regular daily" },
                  ]}
                />
                <Select
                  value={lowBalanceFirst ? "LOW_BAL" : "NEWEST"}
                  onChange={(v) => {
                    setLowBalanceFirst(v === "LOW_BAL");
                    setPage(1);
                  }}
                  style={{ width: 170 }}
                  options={[
                    { value: "NEWEST", label: "Latest activity first" },
                    { value: "LOW_BAL", label: "Lowest balance first" },
                  ]}
                />
              </>
            )}
            <Select
              placeholder="All hubs"
              value={hubId}
              onChange={(v) => {
                setHubId(v);
                setPage(1);
              }}
              style={{ width: 180 }}
              allowClear
              showSearch={{ optionFilterProp: "children" }}
            >
              {hubs.map((h) => (
                <Option key={h.id} value={h.id}>
                  {h.name}
                </Option>
              ))}
            </Select>
            <Select
              placeholder="All services"
              value={serviceCategoryId}
              onChange={(v) => {
                setServiceGroupId(v);
                setPage(1);
              }}
              style={{ width: 200 }}
              allowClear
              showSearch={{ optionFilterProp: "children" }}
            >
              {serviceCategories.map((c) => (
                <Option key={c.id} value={c.id}>
                  {c.name}
                </Option>
              ))}
            </Select>
            <Select
              placeholder="Payment"
              value={payment}
              onChange={(v) => {
                setPayment(v);
                setPage(1);
              }}
              style={{ width: 260 }}
              allowClear
              options={[
                { value: "PAID", label: "Paid" },
                { value: "UNPAID", label: "Unpaid (any)" },
                { value: "COMPLETED_UNPAID", label: "Completed, payment pending (blocks hero)" },
              ]}
            />
            <Select
              className="booking-full"
              placeholder="Source"
              value={bookingSource}
              onChange={(v) => {
                setBookingSource(v);
                setPage(1);
              }}
              style={{ width: 150 }}
              allowClear
              options={LEAD_SOURCE_OPTIONS}
            />
            {mobile && sortableTab && (
              <Select
                className="booking-sort"
                aria-label="Sort bookings"
                value={allTabOrder ?? "DEFAULT"}
                onChange={(value) => {
                  setSortKey(value === "DEFAULT" ? defaultSortKey : value.startsWith("CREATED") ? "CREATED" : "SCHEDULED");
                  setSortDir(value.endsWith("_ASC") ? "ascend" : "descend");
                  setPage(1);
                }}
                options={[
                  ...(!defaultSortKey ? [{ value: "DEFAULT", label: "Default order" }] : []),
                  { value: "CREATED_DESC", label: "Newest bookings first" },
                  { value: "CREATED_ASC", label: "Oldest bookings first" },
                  { value: "SCHEDULED_ASC", label: "Earliest job first" },
                  { value: "SCHEDULED_DESC", label: "Latest job first" },
                ]}
              />
            )}
            {canExport && (
              <Tooltip title="Every booking these filters match, with customer phone numbers and addresses">
                <Button
                  icon={<FileExcelOutlined />}
                  loading={exporting}
                  disabled={!data?.total}
                  onClick={() => void exportExcel()}
                >
                  Download Excel{data?.total ? ` (${data.total})` : ""}
                </Button>
              </Tooltip>
            )}
          </>
        )}
      </div>

      {mobile ? (
        <MobileResults
          label="bookings"
          loading={isLoading}
          error={isError}
          total={data?.total}
          page={page}
          onPage={setPage}
        >
          {data?.bookings.map((r) => (
            <article className="booking-record" key={r.id} onClick={() => onSelect(r.id)}>
              <header>
                <strong>{r.bookingNo}</strong>
                <BookingStatusBadge status={r.status} legacyOriginalStatus={r.legacyOriginalStatus} />
              </header>
              <h3>{serviceLabel(r) ?? "—"}</h3>
              <p>{r.customerName} · {r.customerPhone}</p>
              <p>{r.city?.name}</p>
              <dl>
                {bookingKind === "PACKAGE" ? (
                  <>
                    <dt>Work day</dt><dd>{renderWorkDay(r)}</dd>
                    <dt>Balance</dt><dd>{renderBalance(r)}</dd>
                  </>
                ) : (
                  <><dt>Scheduled</dt><dd>{renderScheduled(r)}</dd></>
                )}
                <dt>Hero</dt><dd>{renderHero(r)}</dd>
                <dt>Payment</dt><dd>{renderPayment(r)}</dd>
              </dl>
              <details onClick={(event) => event.stopPropagation()}>
                <summary>Booking info</summary>
                <dl>
                  <dt>Created</dt><dd>{dayjs(r.createdAt).format("DD MMM YYYY, h:mm A")}</dd>
                  <dt>Source</dt><dd><LeadSourceTag source={r.bookingSource} /></dd>
                  <dt>Type</dt><dd>{r.isPackagePurchase ? "SU · Subscription" : "ST · Single job"}</dd>
                </dl>
              </details>
              <footer>
                <strong>₹{Number(r.payableTotal).toFixed(0)}</strong>
                <Space size={4} onClick={(event) => event.stopPropagation()}>
                  {statusFilter === "PENDING_ASSIGNMENT" && (
                    <Button aria-label="Copy booking" icon={<CopyOutlined />} onClick={() => copyBooking(r)} />
                  )}
                  <Button
                    aria-label="Download invoice PDF"
                    icon={<FilePdfOutlined />}
                    loading={downloadingInvoiceId === r.id}
                    onClick={() => void downloadInvoice(r)}
                  />
                  <Button onClick={() => onSelect(r.id)}>View details</Button>
                </Space>
              </footer>
            </article>
          ))}
        </MobileResults>
      ) : (
        <Table
          rowKey="id"
          dataSource={data?.bookings ?? []}
          columns={columns}
          loading={isLoading}
          size="small"
          scroll={{ x: "max-content", y: "calc(100vh - 370px)" }}
          pagination={{
            total: data?.total,
            current: page,
            pageSize: 20,
            onChange: setPage,
            showTotal: (t) => `${t} bookings`,
            showSizeChanger: false,
          }}
          onChange={(_pagination, _filters, sorter, extra) => {
            // Only a sort click may touch the page. antd fires this same handler
            // for paging, and on the sortable tabs a column is always sorted, so
            // the sorter guard below let a page click through to setPage(1) —
            // which raced the pagination's own setPage(n) and pinned the list to
            // page 1. Nothing past page 1 was reachable there.
            if (extra.action !== "sort") return;
            const active = Array.isArray(sorter) ? sorter[0] : sorter;
            const key = active?.columnKey;
            if (key !== "created" && key !== "scheduled") return;
            // antd's third click clears the order, which puts the list back on
            // its default: newest booking first on All, the server's own elsewhere.
            if (!active.order) {
              setSortKey(defaultSortKey);
              setSortDir("descend");
            } else {
              setSortKey(key === "created" ? "CREATED" : "SCHEDULED");
              setSortDir(active.order);
            }
            setPage(1);
          }}
          onRow={(r) => ({
            onClick: () => onSelect(r.id),
            style: { cursor: "pointer" },
          })}
        />
      )}
    </div>
  );
}
