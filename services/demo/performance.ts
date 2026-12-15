import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { authorize } from "./session";
import { indiaDay, shift, type Job } from "./seed";
import { dateKey, doneDay, participants, region, share, bookingNumber } from "./shared";
import { invalid } from "./errors";

// Single fictional general tier. The original leaderboard uses each worker's
// share per completion day. This projection never credits a wallet.
export const tier = { target: 1500, bonus: 100 };
export function projection(done: Job[], heroId: number, enabled: boolean) {
  const totals = new Map<string, number>();
  for (const b of done) {
    const day = doneDay(b);
    totals.set(day, (totals.get(day) ?? 0) + share(b, heroId));
  }
  const days = [...totals]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, paise]) => ({
      date,
      revenue: paise / 100,
      bonus: enabled && paise >= tier.target * 100 ? tier.bonus : 0,
    }));
  return {
    days,
    projected: days.reduce((s, d) => s + d.bonus, 0),
    revenue: days.reduce((s, d) => s + d.revenue, 0),
  };
}

export function performanceReport(r: LocalRequest, access: AccessMe) {
  authorize(access, "/hra/hero-performance");
  const { db, params } = r;
  const today = indiaDay();
  const first = dateKey(
    (params.get("year") ?? today.slice(0, 4)) +
      "-" +
      (params.get("month") ?? today.slice(5, 7)).padStart(2, "0") +
      "-01",
    "month",
  );
  const fromDate = dateKey(params.get("fromDate") ?? first, "fromDate");
  const end = shift(shift(first, 31).slice(0, 7) + "-01", -1);
  const toDate = dateKey(params.get("toDate") ?? end, "toDate");
  const limit = Number(params.get("limit") ?? db.heroes.length);
  if (fromDate > toDate || !Number.isSafeInteger(limit) || limit < 1)
    invalid("range", "Choose a valid period and row limit.");
  const within = (date: string) => date >= fromDate && date <= toDate;
  const range = { fromDate, toDate };
  const records = db.heroes
    .filter(region(db, access, params))
    .filter((h) => !params.has("heroId") || h.id === Number(params.get("heroId")))
    .map((h) => {
      const hub = db.hubs.find((x) => x.id === h.hubId)!;
      const jobs = db.bookings.filter(
        (b) =>
          participants(b).includes(h.id) &&
          within(
            b.status === "COMPLETED"
              ? doneDay(b)
              : b.status === "CANCELLED"
                ? indiaDay(Date.parse(b.history.at(-1)!.createdAt))
                : b.scheduledDate,
          ),
      );
      const done = jobs.filter((b) => b.status === "COMPLETED");
      const cancelled = jobs.filter((b) => b.status === "CANCELLED");
      const accepted = (b: Job) =>
        b.status === "COMPLETED" || b.history.some((x) => x.toStatus === "ACCEPTED");
      return {
        id: h.id,
        range,
        hero: {
          id: h.id,
          name: h.name,
          phone: h.phone,
          profilePhotoUrl: null,
          referralCode: null,
          hub,
          city: db.cities.find((c) => c.id === hub.cityId),
        },
        booking: {
          assignedCount: jobs.length,
          completedCount: done.length,
          cancelledCount: cancelled.length,
          cancelledAfterAcceptCount: cancelled.filter(accepted).length,
          acceptedCount: jobs.filter(accepted).length,
        },
        ...projection(done, h.id, db.incentivesEnabled),
        visits: jobs.map((b) => ({ id: b.id, no: bookingNumber(b.id), status: b.status })),
      };
    })
    .sort((a, b) => b.revenue - a.revenue || a.id - b.id)
    .slice(0, limit);
  return {
    range,
    records,
    enabled: db.incentivesEnabled,
    summary: {
      heroes: records.length,
      assigned: records.reduce((s, h) => s + h.booking.assignedCount, 0),
      completed: records.reduce((s, h) => s + h.booking.completedCount, 0),
      cancelled: records.reduce((s, h) => s + h.booking.cancelledCount, 0),
      projected: records.reduce((s, h) => s + h.projected, 0),
    },
  };
}
