"use client";
import { useState } from "react";
import { useAccess } from "@/features/access/hooks/use-access";
import { useRouter } from "next/navigation";
import { downloadCsv, toCsv } from "@/lib/utils/csv";
import type { Sheet, ReportLine } from "@/services/demo/reports";
import { css, dayLabel, Heading, Metrics, Grid, size, Search, ErrorText, rupees } from "../operations/common";
import { useDesk } from "./common";
import styles from "./reports.module.css";
function readable(value: string) {
  if (/^(UPI|IOS|POS|WEB|API)$/.test(value)) return value === "IOS" ? "iOS" : value;
  return /^[A-Z_]+$/.test(value)
    ? value
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/^./, (c) => c.toUpperCase())
    : value;
}
const reports = {
  overview: [
    "Reports overview",
    "Booked",
    "Paid",
    "Booking totals by day, hub and status, including cancelled visits.",
  ],
  bookings: ["Bookings", "Booked", "Paid", "Bookings by creation date, including cancelled visits."],
  sales: [
    "Revenue",
    "Billed",
    "Paid",
    "Invoiced revenue by completion date. Payments include later receipts.",
  ],
  payments: ["Payments", "Received", "Settled", "Receipts by payment date, including partial payments."],
  customers: [
    "Customers",
    "Lifetime billed",
    "Visits",
    "Customers by signup date. Visits and billing cover completed jobs.",
  ],
  heroes: [
    "Hero performance",
    "Value share",
    "Visits",
    "Completed service value split across participating Heroes.",
  ],
  attendance: ["Employee attendance", "Attendance days", "Check-ins", "Employee attendance by work date."],
  expenses: [
    "Expenses",
    "Claimed",
    "Paid",
    "All claims by expense date, including rejected and cancelled claims.",
  ],
  invoices: ["Invoices", "Billed", "Paid", "Invoices by completion date and current payment status."],
  collections: [
    "Cash collection",
    "Cash",
    "Settled",
    "Hero-held cash receipts by payment date, at their current stage.",
  ],
  packages: [
    "Packages",
    "Plan value",
    "Visits used",
    "Recorded purchases by start date. Plan value excludes payment activity.",
  ],
  offers: [
    "Offer redemptions",
    "Saved",
    "Net booked",
    "Discounts applied at booking. Use the Offers page to check usage limits.",
  ],
  services: [
    "Service performance",
    "Booked",
    "Paid",
    "Service mix by booking date, including cancelled visits.",
  ],
  users: [
    "User signups",
    "Lifetime billed",
    "Visits",
    "Registration sources and completed bookings by customer.",
  ],
  tasks: [
    "Service visits",
    "Booked",
    "Paid",
    "Local bookings by scheduled date. Imported legacy tasks are unavailable.",
  ],
  margin: [
    "Billing less approved expenses",
    "Difference",
    "Receipts",
    "Billed value less approved claims by date. Other costs and statutory adjustments are unavailable.",
  ],
  app: [
    "App analytics",
    "Booked",
    "Paid",
    "iOS and Android bookings only. No device telemetry or session tracking.",
  ],
  sources: [
    "Source analytics",
    "Booked",
    "Paid",
    "Booking channels recorded in this browser. Campaign attribution requires external data.",
  ],
  meta: [
    "Meta analytics",
    "",
    "",
    "Ad attribution and conversion events require a connected Meta account. No provider data is available.",
  ],
};
const routes: Record<string, string> = {
  bookings: "bookings",
  sales: "sales",
  tasks: "tasks",
  customers: "customers",
  users: "users",
  services: "repeat-bookings",
  margin: "profit-loss",
};
export function Reports({ initial = "bookings" }: { initial?: keyof typeof reports }) {
  const { isSuperAdmin } = useAccess();
  const router = useRouter(),
    [kind, choose] = useState(initial),
    [query, search] = useState(""),
    [page, move] = useState(1),
    [dateFrom, from] = useState(""),
    [dateTo, to] = useState(""),
    [hubId, hub] = useState(""),
    [status, filter] = useState(""),
    [group, set] = useState<"group" | "place" | "status" | "date">("group");
  const q = useDesk<Sheet>("demo/reports", {
    kind,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    hubId: hubId || undefined,
  });
  const [title, primary, secondary, sub] = reports[kind],
    analytics = ["app", "sources", "meta"].includes(initial);
  const data = q.data?.rows ?? [],
    rows = data.filter(
      (v) =>
        (!status || v.status === status) &&
        [v.group, readable(v.group), v.status, readable(v.status), v.place, v.item, v.date, dayLabel(v.date)]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    );
  const count = ["customers", "users", "heroes", "attendance", "packages"].includes(kind),
    attendance = kind === "attendance";
  const sum = rows.reduce((n, v) => n + v.amount, 0),
    value = rows.reduce((n, v) => n + v.value, 0);
  const groups = new Map<string, number>();
  for (const v of rows) {
    const k = group === "date" ? v.date.slice(0, 7) : v[group];
    groups.set(k, (groups.get(k) ?? 0) + (attendance ? 1 : v.amount));
  }
  const chart = [...groups]
    .sort((a, b) => (group === "date" ? b[0].localeCompare(a[0]) : Math.abs(b[1]) - Math.abs(a[1])))
    .slice(0, 6);
  const max = Math.max(1, ...chart.map((v) => Math.abs(v[1])));
  const amount = (n: number) => rupees(n / 100);
  const n = Math.max(1, Math.min(page, Math.ceil(rows.length / size)));
  function exportRows() {
    downloadCsv(
      kind + ".csv",
      toCsv<ReportLine>(
        [
          { header: "Date", value: (r) => r.date },
          { header: "Record", value: (r) => r.item },
          { header: "Hub", value: (r) => r.place },
          { header: "Group", value: (r) => r.group },
          { header: "Status", value: (r) => r.status },
          { header: primary, value: (r) => (attendance ? 1 : r.amount / 100) },
          { header: secondary, value: (r) => (count ? r.value : r.value / 100) },
        ],
        rows,
      ),
    );
  }
  return (
    <div className={css.space}>
      <Heading title={title} sub={sub} />
      {kind === "meta" ? (
        <div className={css.box}>
          <div className={css.tools}>
            <a href="/source-analytics">View local booking channels →</a>
          </div>
        </div>
      ) : (
        <>
          <div className={css.box}>
            <div className={css.tools}>
              {!analytics && isSuperAdmin && (
                <select
                  className={styles.picker}
                  aria-label="Report"
                  value={kind}
                  onChange={(e) => {
                    const k = e.target.value as keyof typeof reports;
                    if (k === "overview" && initial !== "overview") router.push("/reports");
                    else if (routes[k] && k !== initial) router.push("/reports/" + routes[k]);
                    else {
                      choose(k);
                      filter("");
                      search("");
                      move(1);
                    }
                  }}
                >
                  {Object.entries(reports)
                    .filter(([k]) => !["meta", "app", "sources"].includes(k))
                    .map(([k, v]) => (
                      <option key={k} value={k}>
                        {v[0]}
                      </option>
                    ))}
                </select>
              )}
              <label>
                From
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    from(e.target.value);
                    move(1);
                  }}
                />
              </label>
              <label>
                To
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    to(e.target.value);
                    move(1);
                  }}
                />
              </label>
              <select
                aria-label="Hub"
                value={hubId}
                onChange={(e) => {
                  hub(e.target.value);
                  move(1);
                }}
              >
                <option value="">All hubs</option>
                {q.data?.hubs.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
              <button className={css.primary} disabled={!rows.length || q.isLoading} onClick={exportRows}>
                Export CSV
              </button>
            </div>
            <div className={css.tools}>
              <Search
                placeholder="Find a record or group"
                value={query}
                onChange={(v) => {
                  search(v);
                  move(1);
                }}
              />
              <select
                aria-label="Status"
                value={status}
                onChange={(e) => {
                  filter(e.target.value);
                  move(1);
                }}
              >
                <option value="">All statuses</option>
                {[
                  ...new Set(
                    data
                      .map((v) => v.status)
                      .concat(status)
                      .filter(Boolean),
                  ),
                ].map((s) => (
                  <option key={s} value={s}>
                    {readable(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <ErrorText error={q.error} retry={q.refetch} />
          <Metrics
            values={[
              ["Records", rows.length],
              [primary, attendance ? rows.length : amount(sum)],
              [secondary, count ? value : amount(value)],
              ["Groups", groups.size],
            ]}
          />
          <div className={css.box}>
            <div className={css.tools}>
              <h3>
                {primary} · {group === "date" ? "Recent months" : "Top groups"}
              </h3>
              <select
                aria-label="Group by"
                value={group}
                onChange={(e) => set(e.target.value as typeof group)}
              >
                <option value="group">Report group</option>
                <option value="date">Month</option>
                <option value="place">Hub</option>
                <option value="status">Status</option>
              </select>
            </div>
            {chart.length > 0 && (
              <div className={styles.plot}>
                {chart.map(([key, v]) => (
                  <div key={key}>
                    <span>{readable(key)}</span>
                    <span>
                      <i style={{ width: (Math.abs(v) * 100) / max + "%" }} />
                    </span>
                    <strong>{attendance ? v : amount(v)}</strong>
                  </div>
                ))}
              </div>
            )}
            <Grid
              rows={rows.slice((n - 1) * size, n * size)}
              page={n}
              total={rows.length}
              change={move}
              error={null}
              loading={q.isLoading}
              retry={q.refetch}
              cols={[
                ["Date", (v) => dayLabel(v.date)],
                ["Record", (v) => v.item],
                ["Hub", (v) => v.place],
                ["Group", (v) => readable(v.group)],
                ["Status", (v) => readable(v.status)],
                [primary, (v) => (attendance ? 1 : amount(v.amount)), "numeric"],
                [secondary, (v) => (count ? v.value : amount(v.value)), "numeric"],
              ]}
            />
          </div>
        </>
      )}
    </div>
  );
}
