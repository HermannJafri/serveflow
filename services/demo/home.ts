import type { AccessMe } from "@/features/access/services/access-service";
import type {
  HomeBookingSummary,
  HomeHeroSummary,
  LeaderboardHero,
} from "@/features/dashboard/services/dashboard-service";
import type { LocalRequest } from "./router";
import { projection, tier } from "./performance";
import { allowed, authorize } from "./session";
import { dateKey, bookedDay, doneDay, participants, region, share } from "./shared";
import { invalid } from "./errors";
import { indiaDay, type Job } from "./seed";

function bucket(job: Job) {
  switch (job.status) {
    case "COMPLETED":
      return "completed";
    case "CANCELLED":
    case "REFUNDED":
      return "cancelled";
    case "PENDING_PAYMENT":
    case "PENDING_ASSIGNMENT":
    case "ON_HOLD":
      return "pending";
    default:
      return "processing";
  }
}

export function home({ db, path, params }: LocalRequest, access: AccessMe) {
  const from = params.get("from") ?? params.get("dateFrom") ?? indiaDay();
  const to = params.get("to") ?? params.get("dateTo") ?? from;
  dateKey(from, "from");
  dateKey(to, "to");
  const days = 1 + (Date.parse(to) - Date.parse(from)) / 86400000;
  if (!Number.isInteger(days) || days < 1 || days > 366) invalid("from", "Select a range of up to 366 days.");
  const range = { from, to };
  const within = (day: string) => day >= from && day <= to;
  const visible = region(db, access, params);
  const hubs = db.hubs.filter((visibleHub) => visible({ hubId: visibleHub.id }));
  const heroes = db.heroes.filter(visible);
  const jobs = db.bookings.filter(visible);
  const created = jobs.filter((b) => within(bookedDay(b)));
  const scheduled = jobs.filter((b) => within(b.scheduledDate));

  if (path === "/reports/users") {
    authorize(access, "home.customers");
    const customers = db.customers.filter((c) => visible(c) && within(c.joined));
    const total = customers.length,
      active = customers.filter((c) => c.active).length;
    const series = Array.from(new Set(customers.map((c) => c.joined)))
      .sort()
      .map((bucket) => ({
        bucket,
        count: customers.filter((c) => c.joined === bucket).length,
        amount: 0,
        paid: 0,
      }));
    return { series, granularity: "day", summary: { total, active, inactive: total - active, blocked: 0 } };
  }
  if (path === "/cash-collection/pending") {
    authorize(access, "home.cash");
    const balances = heroes
      .map((hero) => {
        const cash = db.payments.filter(
          (p) =>
            p.method === "CASH" &&
            !p.settled &&
            !p.collection &&
            p.status === "PAID" &&
            (!params.has("from") || within(indiaDay(Date.parse(p.paidAt)))) &&
            p.holderId === hero.id &&
            jobs.some((b) => b.id === p.bookingId),
        );
        const hub = hubs.find((h) => h.id === hero.hubId)!;
        const city = db.cities.find((c) => c.id === hub.cityId)!;
        return {
          heroId: hero.id,
          state: db.states.find((s) => s.id === city.stateId) ?? null,
          cities: [city.name],
          profilePhotoUrl: null,
          oldestAt: cash.map((p) => p.paidAt).sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null,
          name: hero.name,
          phone: hero.phone,
          bookingsCount: new Set(cash.map((p) => p.bookingId)).size,
          totalOwed: cash.reduce((sum, p) => sum + p.amountPaise, 0) / 100,
        };
      })
      .filter((h) => h.totalOwed > 0)
      .sort((a, b) => b.totalOwed - a.totalOwed);
    return {
      heroes: balances,
      totalPending: balances.reduce((sum, h) => sum + Math.round(h.totalOwed * 100), 0) / 100,
    };
  }
  if (path === "/stats/home/sources") {
    authorize(access, "home.sources");
    const channels = Array.from(new Set(created.map((b) => b.channel))).map((channel) => ({
      channel,
      count: created.filter((b) => b.channel === channel).length,
    }));
    return { range, total: created.length, channels };
  }
  if (path === "/stats/home/hero-leaderboard") {
    authorize(access, "home.leaderboard");
    return heroes
      .map((h): LeaderboardHero => {
        const done = jobs.filter(
          (b) => participants(b).includes(h.id) && b.status === "COMPLETED" && within(doneDay(b)),
        );
        const hits = projection(done, h.id, db.incentivesEnabled).days.filter((d) => d.bonus > 0).length;
        const dailyTier = { ...tier, label: "Demo target" };
        return {
          hero: { id: h.id, name: h.name, hub: hubs.find((hub) => hub.id === h.hubId)!.name },
          achieved: done.reduce((sum, b) => sum + share(b, h.id), 0) / 100,
          jobs: done.length,
          helped: done.filter((b) => b.heroId !== h.id).length,
          daysWorked: new Set(done.map(doneDay)).size,
          target: db.incentivesEnabled
            ? { plan: "Demo projection", source: "HUB", tiers: [dailyTier] }
            : null,
          daysTargetHit: hits,
          tiersReached: db.incentivesEnabled && days === 1 ? hits : null,
          nextTier: db.incentivesEnabled && days === 1 && !hits ? dailyTier : null,
          incentive: 0,
          penalty: 0,
        };
      })
      .filter((row) => row.jobs)
      .sort((a, b) => b.achieved - a.achieved || a.hero.id - b.hero.id);
  }
  if (path === "/stats/home/heroes") {
    authorize(access, "home.heroes");
    const duty = heroes.flatMap((h) => h.duty.filter(within).map((day) => h.id + "/" + day));
    const worked = new Set(
      scheduled
        .filter((b) => b.status !== "CANCELLED")
        .flatMap((b) => participants(b).map((id) => id + "/" + b.scheduledDate)),
    );
    const active = duty.length,
      onJob = duty.filter((key) => worked.has(key)).length;
    const heroDays = heroes.length * days;
    return {
      range,
      days,
      heroes: heroes.length,
      heroDays,
      active,
      onJob,
      notOnJob: active - onJob,
      halfDay: 0,
      absent: heroDays - active,
      fullDays: active,
      belowHalfDay: 0,
      uniqueActive: heroes.filter((h) => h.duty.some(within)).length,
    } satisfies HomeHeroSummary;
  }
  authorize(access, "home.pipeline");
  const bySchedule = path === "/stats/home/scheduled";
  const list = bySchedule ? scheduled : created;
  const counts = { total: list.length, packages: 0, completed: 0, processing: 0, pending: 0, cancelled: 0 };
  const totals = {
    ...counts,
    total: 0,
    completedCash: 0,
    completedOnline: 0,
    completedNotRecorded: 0,
    packagesSold: 0,
  };
  let firstTime = 0;
  for (const job of list) {
    const group = bucket(job);
    counts[group]++;
    totals[group] += job.amountPaise;
    totals.total += job.amountPaise;
    if (group === "completed") {
      const paid = db.payments.filter((p) => p.bookingId === job.id && p.status === "PAID");
      totals.completedCash += paid.filter((p) => p.method === "CASH").reduce((n, p) => n + p.amountPaise, 0);
      totals.completedOnline += paid
        .filter((p) => p.method !== "CASH")
        .reduce((n, p) => n + p.amountPaise, 0);
      totals.completedNotRecorded += job.amountPaise - paid.reduce((n, p) => n + p.amountPaise, 0);
    }
    if (
      !db.bookings.some(
        (b) =>
          b.customerId === job.customerId &&
          (Date.parse(b.createdAt) < Date.parse(job.createdAt) ||
            (b.createdAt === job.createdAt && b.id < job.id)),
      )
    )
      firstTime++;
  }
  for (const key of Object.keys(totals) as (keyof typeof totals)[]) totals[key] /= 100;
  const money = allowed(access, "home.revenue") ? totals : null;
  if (bySchedule) return { range, counts, money, packageVisits: scheduled.filter((job) => job.passId).length };
  return {
    range,
    counts,
    money,
    customers: { firstTime, returning: list.length - firstTime, unknown: 0 },
  } satisfies HomeBookingSummary;
}
