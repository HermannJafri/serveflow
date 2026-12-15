"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import {
  getCapacityGroupOptions,
  listCapacityGroupDaily,
} from "@/features/capacity-planning/services/capacity-planning-service";
import { assignHeroToBooking } from "@/features/bookings/services/bookings-service";
import { indiaDay } from "@/services/demo/seed";
import type { DemoDay } from "@/services/demo/capacity";
import {
  css,
  Heading,
  Metrics,
  Grid,
  Panel,
  Search,
  ErrorText,
  useFilters,
  useSave,
  size,
} from "../operations/common";
import { Options } from "./shared";

export function CapacityPlanningView() {
  const { isSuperAdmin } = useAccess();
  const { filters, bind, page, change, update } = useFilters({ date: indiaDay() });
  const [selected, setSelected] = useState<number>();
  const save = useSave(() => setSelected(undefined));
  const options = useQuery({ queryKey: ["workforce", "options"], queryFn: getCapacityGroupOptions });
  const hubs = options.data?.hubs ?? [];
  const choices = hubs.filter((h) => !filters.city || h.city.id === Number(filters.city));
  const hub = choices.find((h) => h.id === Number(filters.hub)) ?? choices[0];
  const date = filters.date ?? indiaDay();
  const report = useQuery({
    queryKey: ["workforce", "capacity", hub?.id, date],
    queryFn: () => listCapacityGroupDaily(hub!.id, date, date),
    enabled: !!hub,
  });
  const day = report.data?.daily[0] as DemoDay | undefined;
  const heroes = day?.heroes ?? [];
  const rows = heroes.filter(
    (h) =>
      h.name.toLowerCase().includes(filters.search?.toLowerCase() ?? "") &&
      (!filters.load || filters.load === h.load),
  );
  const hero = heroes.find((h) => h.id === selected);
  const queue = day?.queue ?? [];
  return (
    <div className={css.space}>
      <Heading
        title="Capacity planning"
        sub="Hourly visits from 08:00 to 19:00 IST · Future dates assume active Heroes are available"
      />
      <div className={css.actions}>
        <label>
          Day <input aria-label="Day" type="date" {...bind("date")} />
        </label>
        <select aria-label="City" {...bind("city")}>
          <option value="">All cities</option>
          {hubs.map((h) => (
            <option key={h.city.id} value={h.city.id}>
              {h.city.name}
            </option>
          ))}
        </select>
        <select aria-label="Hub" {...bind("hub")} value={hub?.id ?? ""}>
          {choices.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
        </select>
      </div>
      <ErrorText error={options.error} retry={options.refetch} />
      {day && (
        <Metrics
          values={[
            ["Available Heroes", heroes.filter((h) => h.free.length).length],
            ["Assigned slots", heroes.reduce((n, h) => n + h.work.length, 0)],
            ["Open slots", heroes.reduce((n, h) => n + h.free.length, 0)],
            ["Awaiting assignment", queue.length],
          ]}
        />
      )}
      {queue.length > 0 && (
        <section className={css.section}>
          <h3>Unassigned visits</h3>
          {queue.map((b) => (
            <div className={css.line} key={b.id}>
              <Link href={"/bookings?id=" + b.id}>
                {b.no} · {b.time}
              </Link>
              <span>{b.service}</span>
              <small>{b.eligible.length} eligible</small>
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
          <select aria-label="Workload" {...bind("load")}>
            <option value="">All workloads</option>
            <Options values={["Scheduled", "Underutilized", "Overloaded", "Off duty", "No open slots"]} />
          </select>
          <small>Underutilized means no visits. Overloaded means work exceeds duty slots.</small>
        </div>
        <Grid
          rows={rows.slice((page - 1) * size, page * size)}
          total={rows.length}
          page={page}
          change={change}
          error={report.error}
          retry={report.refetch}
          loading={report.isLoading || options.isLoading}
          cols={[
            [
              "Hero",
              (h) => (
                <button
                  className={css.link}
                  onClick={() => {
                    save.reset();
                    setSelected(h.id);
                  }}
                >
                  {h.name}
                </button>
              ),
            ],
            ["Workload", (h) => h.load],
            ["Visits", (h) => h.work.length],
            ["Open slots", (h) => h.free.length],
            ["Next opening", (h) => h.free[0] ?? "—"],
            [
              "Schedule",
              (h) => (
                <button
                  className={css.link}
                  onClick={() => {
                    save.reset();
                    setSelected(h.id);
                  }}
                >
                  View day
                </button>
              ),
            ],
          ]}
        />
      </div>
      {hero && (
        <Panel title={hero.name} close={() => setSelected(undefined)}>
          <h3>
            {date} · {hero.load}
          </h3>
          <p>Open slots · {hero.free.join(", ") || "None"}</p>
          {hero.work.map((b) => (
            <Link key={b.id} href={"/bookings?id=" + b.id}>
              {b.time} · {b.no} · {b.role}
            </Link>
          ))}
          {isSuperAdmin && (
            <>
              <h3>Eligible visits</h3>
              {!queue.some((b) => b.eligible.includes(hero.id)) && <p>No matching visits for this Hero.</p>}
              {queue
                .filter((b) => b.eligible.includes(hero.id))
                .map((b) => (
                  <div className={css.line} key={b.id}>
                    <span>
                      {b.time} · {b.service}
                      <small>{b.no}</small>
                    </span>
                    <button
                      className={css.primary}
                      disabled={save.isPending}
                      onClick={() => save.mutate(() => assignHeroToBooking(b.id, hero.id, true, b.version))}
                    >
                      Assign visit
                    </button>
                  </div>
                ))}
            </>
          )}
          <ErrorText error={save.error} />
        </Panel>
      )}
    </div>
  );
}
