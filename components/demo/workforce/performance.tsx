"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listHeroPerformance } from "@/features/hra/services/hero-performance-service";
import { indiaDay } from "@/services/demo/seed";
import { tier, type performanceReport } from "@/services/demo/performance";
import {
  css,
  Heading,
  Metrics,
  Grid,
  Panel,
  Search,
  useFilters,
  useHubs,
  size,
  dayLabel,
  rupees,
} from "../operations/common";
import { label } from "./shared";

export function HeroPerformanceView() {
  const { filters, page, update, change, bind } = useFilters();
  const hubs = useHubs();
  const [id, setId] = useState<number>();
  const [compare, setCompare] = useState<number[]>([]);
  const daily = filters.period === "daily";
  const date = filters.date ?? indiaDay(),
    month = filters.month ?? indiaDay().slice(0, 7);
  const range = daily
    ? { fromDate: date, toDate: date }
    : { year: Number(month.slice(0, 4)), month: Number(month.slice(5)) };
  const report = useQuery({
    queryKey: ["workforce", "performance", range, filters.hubId],
    queryFn: () => listHeroPerformance({ ...range, hubId: Number(filters.hubId) || undefined }),
  });
  const data = report.data as unknown as ReturnType<typeof performanceReport> | undefined;
  const rows = (data?.records ?? []).filter((h) =>
    h.hero.name.toLowerCase().includes(filters.search?.toLowerCase() ?? ""),
  );
  const detail = rows.find((h) => h.id === id);
  const picked = rows.filter((h) => compare.includes(h.id));
  return (
    <div className={css.space}>
      <Heading title="Hero performance" sub="Work per Hero · Completion and cancellation dates in IST" />
      <div className={css.actions}>
        <select aria-label="Period" {...bind("period")}>
          <option value="">Monthly</option>
          <option value="daily">Daily</option>
        </select>
        {daily ? (
          <input aria-label="Day" type="date" {...bind("date")} value={date} />
        ) : (
          <input aria-label="Month" type="month" {...bind("month")} value={month} />
        )}
        <select aria-label="Hub" {...bind("hubId")}>
          <option value="">All hubs</option>
          {hubs.data?.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </div>
      {data && (
        <Metrics
          values={[
            ["Heroes", rows.length],
            ["Completed", rows.reduce((s, h) => s + h.booking.completedCount, 0)],
            ["Cancelled", rows.reduce((s, h) => s + h.booking.cancelledCount, 0)],
            ["Projected bonus", rupees(rows.reduce((s, h) => s + h.projected, 0))],
          ]}
        />
      )}
      <small>
        {data?.enabled
          ? "Demo tier · " +
            rupees(tier.bonus) +
            " per day reaching " +
            rupees(tier.target) +
            " in shared completed revenue."
          : "Tier projections are switched off."}{" "}
        No wallet credits. Unassigned cancellations are excluded.
      </small>
      {picked.length > 0 && (
        <section className={css.section}>
          <div className={css.line}>
            <h3>Compare completed revenue</h3>
            <button onClick={() => setCompare([])}>Clear selection</button>
          </div>
          {picked.map((h) => (
            <div className={css.line} key={h.id}>
              <strong>{h.hero.name}</strong>
              <progress
                style={{ accentColor: "var(--jf-primary)" }}
                aria-label={h.hero.name}
                value={h.revenue}
                max={Math.max(1, ...picked.map((p) => p.revenue))}
              />
              <span>
                {rupees(h.revenue)} · {h.booking.completedCount} completed
              </span>
            </div>
          ))}
        </section>
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <Search
            placeholder="Search Heroes"
            value={filters.search ?? ""}
            onChange={(v) => update("search", v)}
          />
          <small>Select Heroes to compare their results</small>
        </div>
        <Grid
          rows={rows.slice((page - 1) * size, page * size)}
          page={page}
          total={rows.length}
          change={change}
          loading={report.isPending}
          error={report.error || hubs.error}
          retry={report.refetch}
          cols={[
            [
              "Hero",
              (h) => (
                <>
                  <button className={css.link} onClick={() => setId(h.id)}>
                    {h.hero.name}
                  </button>
                  <small>{h.hero.hub.name}</small>
                </>
              ),
            ],
            ["Completed", (h) => h.booking.completedCount],
            ["Cancelled", (h) => h.booking.cancelledCount],
            ["Revenue share", (h) => rupees(h.revenue)],
            ["Projected bonus", (h) => rupees(h.projected)],
            [
              "Compare",
              (h) => (
                <input
                  type="checkbox"
                  aria-label={"Compare " + h.hero.name}
                  checked={compare.includes(h.id)}
                  onChange={(e) =>
                    setCompare(e.target.checked ? [...compare, h.id] : compare.filter((v) => v !== h.id))
                  }
                />
              ),
            ],
          ]}
        />
      </div>
      {detail && (
        <Panel title={detail.hero.name} close={() => setId(undefined)}>
          <h3>Daily breakdown</h3>
          {detail.days.map((d) => (
            <div key={d.date} className={css.line}>
              <strong>{dayLabel(d.date)}</strong>
              <span>{rupees(d.revenue)}</span>
              <small>{rupees(d.bonus)} projected</small>
            </div>
          ))}
          {!detail.days.length && <p>No completions for this period.</p>}
          <h3>Visits</h3>
          {detail.visits.map((b) => (
            <Link key={b.id} href={"/bookings?id=" + b.id}>
              {b.no} · {label(b.status)}
            </Link>
          ))}
        </Panel>
      )}
    </div>
  );
}
