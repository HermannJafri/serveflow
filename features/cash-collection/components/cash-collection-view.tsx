"use client";

import { useEffect, useMemo, useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App, Avatar, Button, DatePicker, Empty, Input, Modal, Popconfirm, Skeleton, Table, Tabs, Tag, Tooltip, Typography,
  type TableProps,
} from "antd";
import { EnvironmentOutlined, SearchOutlined, UserOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { useAllowedTabs } from "@/features/access/hooks/use-access";
import { useAuthStore } from "@/stores/auth-store";
import { getApiErrorMessage } from "@/lib/utils/errors";
import {
  getCashPending, getDailySummary, getHeroCashBookings, listCashStates, settleHeroCash,
  type CashPendingHero, type DailyRow, type DayBooking, type HeroCashBooking,
} from "../services/cash-service";

const { Text } = Typography;

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** "Today", "1 day", "5 days" — how long the oldest cash has been with the hero. */
function heldFor(at: string | null) {
  if (!at) return { text: "—", days: 0 };
  const days = dayjs().startOf("day").diff(dayjs(at).startOf("day"), "day");
  return { text: days <= 0 ? "Today" : `${days} day${days === 1 ? "" : "s"}`, days };
}

/** Typing settles for a moment before it filters. */
function useDebounced(value: string, ms = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

/**
 * Cash the heroes hold, and every day's cash and online takings — by state.
 *
 * The state chips sit above both tabs and carry each state's cash out, so a
 * state's manager opens straight onto theirs; the search narrows to a hero,
 * a booking or a customer.
 */
export function CashCollectionView() {
  const [stateId, setStateId] = useState<number | undefined>();
  const [search, setSearch] = useState("");
  const query = useDebounced(search.trim().toLowerCase());

  const states = useQuery({ queryKey: ["cash-states"], queryFn: listCashStates, staleTime: 300_000 });
  // Every state's total, whatever is picked, for the chips.
  const allPending = useQuery({ queryKey: ["cash-pending", "all"], queryFn: () => getCashPending() });

  const totals = new Map((allPending.data?.states ?? []).map((s) => [s.id, s]));
  const chipStates = (states.data ?? []).filter((s) => totals.has(s.id) || (states.data ?? []).length <= 6);

  const tabs = useAllowedTabs("/cash-collection", [
    { key: "pending", label: "Cash with heroes", children: <CashPendingTab stateId={stateId} query={query} /> },
    { key: "summary", label: "Daily summary", children: <DailySummaryTab stateId={stateId} query={query} /> },
  ]);

  return (
    <div className="cc-page">
      <div className="cc-head">
        <div>
          <h1>Cash Collection</h1>
          <p>Cash each hero is holding until it is handed over, and each day&apos;s cash and online takings.</p>
        </div>
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search hero, phone, booking or customer"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="cc-search"
        />
      </div>

      {(states.data ?? []).length > 1 && (
        <div className="cc-states">
          <button
            type="button"
            className={`cc-state${stateId == null ? " is-active" : ""}`}
            onClick={() => setStateId(undefined)}
          >
            <span className="cc-state-name">All states</span>
            <span className="cc-state-total">{inr(allPending.data?.totalPending ?? 0)}</span>
            <span className="cc-state-sub">{allPending.data?.heroes.length ?? 0} heroes holding cash</span>
          </button>
          {chipStates.map((s) => {
            const t = totals.get(s.id);
            return (
              <button
                key={s.id}
                type="button"
                className={`cc-state${stateId === s.id ? " is-active" : ""}`}
                onClick={() => setStateId(s.id)}
              >
                <span className="cc-state-name"><EnvironmentOutlined /> {s.name}</span>
                <span className="cc-state-total">{inr(t?.total ?? 0)}</span>
                <span className="cc-state-sub">
                  {t ? `${t.heroesCount} hero${t.heroesCount === 1 ? "" : "es"} · ${t.bookingsCount} booking${t.bookingsCount === 1 ? "" : "s"}` : "Nothing pending"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {tabs.length > 0 ? <Tabs items={tabs} /> : <Empty description="No cash collection tabs allowed" />}
    </div>
  );
}

// ── Cash with heroes ───────────────────────────────────────────────────────────

function CashPendingTab({ stateId, query }: { stateId?: number; query: string }) {
  const { data, isLoading } = useQuery({ queryKey: ["cash-pending", stateId ?? "all"], queryFn: () => getCashPending(stateId) });
  const [detailHero, setDetailHero] = useState<CashPendingHero | null>(null);
  // Settling is an admin or super admin call (the server holds to the same);
  // everyone else with Cash Collection sees what each hero holds.
  const role = useAuthStore((state) => state.user?.role);
  const canSettle = role === "ADMIN" || role === "SUPER_ADMIN";

  const heroes = useMemo(() => {
    const all = data?.heroes ?? [];
    if (!query) return all;
    const digits = query.replace(/\D/g, "");
    return all.filter((h) =>
      (h.name ?? "").toLowerCase().includes(query)
      || (digits.length >= 3 && (h.phone ?? "").includes(digits))
      || h.cities.some((c) => c.toLowerCase().includes(query)));
  }, [data, query]);

  const shown = heroes.reduce((s, h) => s + h.totalOwed, 0);
  const oldest = heroes.reduce((max, h) => Math.max(max, heldFor(h.oldestAt).days), 0);

  const columns: TableProps<CashPendingHero>["columns"] = [
    {
      title: "Hero",
      render: (_, h) => (
        <div className="cc-hero">
          <Avatar icon={<UserOutlined />} src={h.profilePhotoUrl ?? undefined} />
          <div style={{ minWidth: 0 }}>
            <Text strong>{h.name ?? "—"}</Text>
            <div><Text type="secondary" style={{ fontSize: 12 }}>{h.phone ?? ""}</Text></div>
          </div>
        </div>
      ),
    },
    {
      title: "Where",
      responsive: ["md"],
      render: (_, h) => (
        <div>
          <div>{h.cities.join(", ") || "—"}</div>
          {h.state && <Text type="secondary" style={{ fontSize: 12 }}>{h.state.name}</Text>}
        </div>
      ),
    },
    {
      title: "Bookings",
      dataIndex: "bookingsCount",
      align: "center",
      width: 100,
      render: (n: number) => <Tag bordered={false}>{n}</Tag>,
    },
    {
      title: "Held for",
      width: 120,
      sorter: (a, b) => heldFor(a.oldestAt).days - heldFor(b.oldestAt).days,
      render: (_, h) => {
        const held = heldFor(h.oldestAt);
        return (
          <Tooltip title={h.oldestAt ? `Oldest cash taken ${dayjs(h.oldestAt).format("D MMM, h:mm A")}` : undefined}>
            <Tag bordered={false} color={held.days >= 3 ? "red" : held.days >= 1 ? "gold" : "green"}>{held.text}</Tag>
          </Tooltip>
        );
      },
    },
    {
      title: "Cash held",
      dataIndex: "totalOwed",
      align: "right",
      width: 140,
      defaultSortOrder: "descend",
      sorter: (a, b) => a.totalOwed - b.totalOwed,
      render: (v: number) => <span className="cc-amount">{inr(v)}</span>,
    },
    {
      title: "",
      align: "right",
      width: 150,
      render: (_, h) => (
        <Button type={canSettle ? "primary" : "default"} onClick={() => setDetailHero(h)}>
          {canSettle ? "Review & settle" : "View bookings"}
        </Button>
      ),
    },
  ];

  return (
    <>
      <div className="cc-tiles">
        <Tile label="Cash with heroes" value={inr(shown)} tone="warning" />
        <Tile label="Heroes holding cash" value={String(heroes.length)} />
        <Tile label="Bookings unsettled" value={String(heroes.reduce((s, h) => s + h.bookingsCount, 0))} />
        <Tile label="Oldest unsettled" value={heroes.length ? (oldest === 0 ? "Today" : `${oldest} day${oldest === 1 ? "" : "s"}`) : "—"} tone={oldest >= 3 ? "danger" : undefined} />
      </div>

      {isLoading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <DataTable
          rowKey="heroId"
          dataSource={heroes}
          columns={columns}
          pagination={heroes.length > 25 ? { pageSize: 25, showSizeChanger: false } : false}
          onRow={(h) => ({ onClick: () => setDetailHero(h), style: { cursor: "pointer" } })}
          locale={{ emptyText: <Empty description={query ? "No hero matches the search" : "No cash pending — every rupee is in 🎉"} /> }}
        />
      )}

      {detailHero && (
        <SettleModal hero={detailHero} stateId={stateId} canSettle={canSettle} onClose={() => setDetailHero(null)} />
      )}
    </>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: "warning" | "success" | "danger" }) {
  return (
    <div className={`cc-tile${tone ? ` cc-tile-${tone}` : ""}`}>
      <div className="cc-tile-value">{value}</div>
      <div className="cc-tile-label">{label}</div>
    </div>
  );
}

/**
 * One hero's unsettled cash, booking by booking. Every booking starts ticked;
 * untick what has not come in, and only the ticked ones are marked received.
 */
function SettleModal({ hero, stateId, canSettle, onClose }: {
  hero: CashPendingHero; stateId?: number; canSettle: boolean; onClose: () => void;
}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [picked, setPicked] = useState<number[] | null>(null);

  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ["hero-cash-bookings", hero.heroId, stateId ?? "all"],
    queryFn: () => getHeroCashBookings(hero.heroId, stateId),
  });
  const selected = picked ?? bookings.map((b) => b.id);
  const selectedTotal = bookings.filter((b) => selected.includes(b.id)).reduce((s, b) => s + b.owed, 0);

  const settleMut = useMutation({
    mutationFn: () => settleHeroCash(hero.heroId, selected),
    onSuccess: (r) => {
      void message.success(`${r.settledCount} booking${r.settledCount === 1 ? "" : "s"} marked received`);
      void qc.invalidateQueries({ queryKey: ["cash-pending"] });
      void qc.invalidateQueries({ queryKey: ["cash-summary"] });
      void qc.invalidateQueries({ queryKey: ["hero-cash-bookings"] });
      onClose();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not settle the cash")),
  });

  const columns: TableProps<HeroCashBooking>["columns"] = [
    {
      title: "Booking",
      render: (_, b) => (
        <div>
          <Text strong style={{ fontSize: 13 }}>{b.bookingNo}</Text>
          <div><Text type="secondary" style={{ fontSize: 12 }}>{b.customerName}</Text></div>
        </div>
      ),
    },
    {
      title: "Service",
      responsive: ["md"],
      render: (_, b) => (
        <div>
          <div>{b.serviceCategory?.name ?? "—"}</div>
          {b.city?.name && <Text type="secondary" style={{ fontSize: 12 }}>{b.city.name}</Text>}
        </div>
      ),
    },
    {
      title: "Completed",
      dataIndex: "completedAt",
      render: (d: string | null) => {
        if (!d) return "—";
        const held = heldFor(d);
        return (
          <div>
            <div>{dayjs(d).format("D MMM, h:mm A")}</div>
            <Text type={held.days >= 3 ? "danger" : "secondary"} style={{ fontSize: 12 }}>{held.days > 0 ? `${held.text} ago` : "Today"}</Text>
          </div>
        );
      },
    },
    {
      title: "Cash held",
      dataIndex: "owed",
      align: "right",
      // The bill less anything already paid on it (an advance). The two only
      // differ when part of the job was paid before the hero arrived.
      render: (v: number, b) => (
        <span>
          <Text strong>{inr(v)}</Text>
          {Number(b.payableTotal) - v > 0.005 && (
            <Text type="secondary" style={{ fontSize: 11, display: "block" }}>
              Bill {inr(Number(b.payableTotal))} · {inr(Number(b.payableTotal) - v)} paid before
            </Text>
          )}
        </span>
      ),
    },
  ];

  return (
    <Modal
      open
      onCancel={onClose}
      width={820}
      destroyOnHidden
      title={
        <div className="cc-hero">
          <Avatar icon={<UserOutlined />} src={hero.profilePhotoUrl ?? undefined} />
          <div>
            <div>{hero.name ?? hero.phone ?? "Hero"}</div>
            <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
              {hero.phone}{hero.state ? ` · ${hero.state.name}` : ""}
            </Text>
          </div>
        </div>
      }
      footer={
        <div className="cc-modal-foot">
          <Text type="secondary">
            {canSettle ? `${selected.length} of ${bookings.length} selected` : "Only an admin or super admin can mark cash received."}
          </Text>
          <div style={{ display: "flex", gap: 8 }}>
            <Button onClick={onClose}>Close</Button>
            {canSettle && (
              <Popconfirm
                title="Cash received?"
                description={`Mark ${inr(selectedTotal)} as handed over by ${hero.name ?? "this hero"}.`}
                okText="Yes, received"
                onConfirm={() => settleMut.mutate()}
                disabled={selected.length === 0}
              >
                <Button type="primary" disabled={selected.length === 0} loading={settleMut.isPending}>
                  Mark {inr(selectedTotal)} received
                </Button>
              </Popconfirm>
            )}
          </div>
        </div>
      }
    >
      <DataTable
        rowKey="id"
        size="small"
        loading={isLoading}
        dataSource={bookings}
        columns={columns}
        pagination={false}
        rowSelection={canSettle ? { selectedRowKeys: selected, onChange: (keys) => setPicked(keys as number[]) } : undefined}
      />
    </Modal>
  );
}

// ── Daily summary ─────────────────────────────────────────────────────────────

function DailySummaryTab({ stateId, query }: { stateId?: number; query: string }) {
  const [range, setRange] = useState<[Dayjs, Dayjs]>(() => [dayjs().subtract(29, "day").startOf("day"), dayjs().endOf("day")]);
  const { data, isLoading } = useQuery({
    queryKey: ["cash-summary", stateId ?? "all", range[0].valueOf(), range[1].valueOf()],
    queryFn: () => getDailySummary({
      from: range[0].startOf("day").toISOString(),
      to: range[1].add(1, "day").startOf("day").toISOString(),
      stateId,
    }),
  });

  // With a search, each day keeps only its matching bookings and its totals follow them.
  const days = useMemo(() => {
    const all = data?.days ?? [];
    if (!query) return all;
    return all
      .map((day) => {
        const bookings = day.bookings.filter((b) =>
          b.bookingNo.toLowerCase().includes(query)
          || (b.customer ?? "").toLowerCase().includes(query)
          || (b.hero ?? "").toLowerCase().includes(query)
          || (b.city ?? "").toLowerCase().includes(query));
        const cash = bookings.filter((b) => b.method === "CASH");
        const online = bookings.filter((b) => b.method === "ONLINE");
        const advance = bookings.filter((b) => b.method === "ADVANCE");
        return {
          ...day,
          bookings,
          cash: cash.reduce((s, b) => s + b.amount, 0),
          online: online.reduce((s, b) => s + b.amount, 0),
          advance: advance.reduce((s, b) => s + b.amount, 0),
          cashCount: cash.length,
          onlineCount: online.length,
          advanceCount: advance.length,
        };
      })
      .filter((day) => day.bookings.length > 0);
  }, [data, query]);

  const cashTotal = days.reduce((s, d) => s + d.cash, 0);
  const onlineTotal = days.reduce((s, d) => s + d.online, 0);
  const advanceTotal = days.reduce((s, d) => s + (d.advance ?? 0), 0);

  const columns: TableProps<DailyRow>["columns"] = [
    { title: "Date", dataIndex: "date", render: (d: string) => <Text strong>{dayjs(d).format("ddd, D MMM YYYY")}</Text> },
    {
      title: "Cash",
      dataIndex: "cash",
      align: "right",
      render: (v: number, r) => (
        <span><span className="cc-cash">{inr(v)}</span> <Text type="secondary" style={{ fontSize: 11 }}>({r.cashCount})</Text></span>
      ),
    },
    {
      title: "Online",
      dataIndex: "online",
      align: "right",
      render: (v: number, r) => (
        <span><span className="cc-online">{inr(v)}</span> <Text type="secondary" style={{ fontSize: 11 }}>({r.onlineCount})</Text></span>
      ),
    },
    {
      title: "Advance",
      align: "right",
      render: (_, r) => (
        <span>{inr(r.advance ?? 0)} <Text type="secondary" style={{ fontSize: 11 }}>({r.advanceCount ?? 0})</Text></span>
      ),
    },
    // The day's full sales: what was taken on the jobs plus the advance already on them.
    { title: "Total", align: "right", render: (_, r) => <Text strong>{inr(r.cash + r.online + (r.advance ?? 0))}</Text> },
  ];

  return (
    <>
      <div className="cc-summary-bar">
        <DatePicker.RangePicker
          value={range}
          allowClear={false}
          format="D MMM YYYY"
          disabledDate={(d) => d.isAfter(dayjs(), "day")}
          onChange={(v) => { if (v?.[0] && v[1]) setRange([v[0], v[1]]); }}
          presets={[
            { label: "Today", value: [dayjs().startOf("day"), dayjs().endOf("day")] },
            { label: "Last 7 days", value: [dayjs().subtract(6, "day").startOf("day"), dayjs().endOf("day")] },
            { label: "This month", value: [dayjs().startOf("month"), dayjs().endOf("day")] },
            { label: "Last month", value: [dayjs().subtract(1, "month").startOf("month"), dayjs().subtract(1, "month").endOf("month")] },
          ]}
        />
      </div>

      <div className="cc-tiles cc-tiles-5">
        <Tile label="Cash" value={inr(cashTotal)} tone="warning" />
        <Tile label="Online" value={inr(onlineTotal)} tone="success" />
        <Tile label="Advance" value={inr(advanceTotal)} />
        <Tile label="Total sales" value={inr(cashTotal + onlineTotal + advanceTotal)} />
        <Tile label="Days" value={String(days.length)} />
      </div>

      {isLoading ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : (
        <DataTable
          rowKey="date"
          dataSource={days}
          columns={columns}
          pagination={{ pageSize: 31, hideOnSinglePage: true }}
          locale={{ emptyText: <Empty description={query ? "Nothing matches the search" : "No completed payments in these dates"} /> }}
          // A day's total is only checkable against what a hero handed over if
          // you can see which jobs it is made of. Opening the row shows them.
          expandable={{
            rowExpandable: (row) => row.bookings.length > 0,
            expandedRowRender: (row) => (
              <Table<DayBooking>
                // A job paid partly in cash, online or from an advance is listed under each.
                rowKey={(b) => `${b.id}-${b.method}`}
                size="small"
                pagination={false}
                dataSource={row.bookings}
                columns={[
                  { title: "Booking", dataIndex: "bookingNo", render: (no: string) => <Text strong style={{ fontSize: 12 }}>{no}</Text> },
                  { title: "Customer", dataIndex: "customer", render: (v: string | null) => v || "—" },
                  { title: "Hero", dataIndex: "hero", render: (v: string | null) => v || <Text type="secondary">Unassigned</Text> },
                  {
                    title: "Where",
                    responsive: ["lg" as const],
                    render: (_, b) => [b.city, b.state].filter(Boolean).join(", ") || "—",
                  },
                  {
                    title: "Completed",
                    dataIndex: "at",
                    responsive: ["md" as const],
                    render: (at: string | null) => (at ? dayjs(at).format("h:mm A") : "—"),
                  },
                  {
                    title: "Paid by",
                    dataIndex: "method",
                    render: (m: DayBooking["method"]) => (
                      <Tag bordered={false} color={m === "CASH" ? "orange" : m === "ADVANCE" ? "purple" : "green"}>
                        {m === "CASH" ? "Cash" : m === "ADVANCE" ? "Advance" : "Online"}
                      </Tag>
                    ),
                  },
                  { title: "Amount", dataIndex: "amount", align: "right" as const, render: (v: number) => <Text strong>{inr(v)}</Text> },
                ]}
              />
            ),
          }}
        />
      )}
    </>
  );
}
