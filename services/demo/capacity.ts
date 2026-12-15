import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { authorize } from "./session";
import { indiaDay, shift } from "./seed";
import { available } from "./bookings";
import { dateKey, participants, region, bookingNumber, unsupported } from "./shared";
import { invalid } from "./errors";

const slots = Array.from({ length: 11 }, (_, i) => String(i + 8).padStart(2, "0") + ":00");
export function capacity(r: LocalRequest, access: AccessMe) {
  const { db, params, path, method } = r;
  if (method !== "GET") return unsupported();
  authorize(access, "/bookings#capacity");
  const included = region(db, access, params);
  const hubs = db.hubs
    .filter((h) => included({ hubId: h.id }))
    .map((h) => {
      const city = db.cities.find((c) => c.id === h.cityId)!;
      return { ...h, city: { ...city, state: db.states.find((s) => s.id === city.stateId)! } };
    });
  const workSchedules = hubs.map((h) => ({
    id: h.id,
    scope: "HUB",
    hubId: h.id,
    name: "Demo day",
    shiftStart: "08:00",
    shiftEnd: "19:00",
    scheduleColor: null,
  }));
  const services = db.services.map((s) => ({ ...s, duration: 60, serviceGroup: null, category: null }));
  if (path === "/capacity-groups/options") return { hubs, services, workSchedules };
  if (path === "/capacity-groups")
    return hubs.map((hub, i) => ({
      id: hub.id,
      hubId: hub.id,
      name: hub.name,
      isActive: true,
      createdAt: db.anchor,
      hub,
      services: services.map((service) => ({ service })),
      schedules: [{ workSchedule: workSchedules[i] }],
    }));
  if (path !== "/capacity-groups/daily") return unsupported();
  const from = dateKey(params.get("fromDate"), "fromDate"),
    to = dateKey(params.get("toDate"), "toDate"),
    today = indiaDay();
  if (from > to || to > shift(from, 92)) invalid("toDate", "Select up to 93 consecutive days.");
  const daily = [],
    liveToday: Record<string, number> = {},
    attendedByDate: Record<string, Record<string, number>> = {};
  for (let date = from; date <= to; date = shift(date, 1)) {
    const jobs = db.bookings.filter((b) => b.scheduledDate === date && b.status !== "CANCELLED");
    for (const workSchedule of workSchedules) {
      const hubId = workSchedule.id;
      const heroes = db.heroes
        .filter((h) => h.hubId === hubId)
        .map((h) => {
          const onDuty = date > today ? h.active : h.duty.includes(date) && (date < today || h.active);
          const work = jobs
            .filter((b) => participants(b).includes(h.id))
            .map((b) => ({
              id: b.id,
              no: bookingNumber(b.id),
              time: b.scheduledFromTime,
              role: h.id === b.heroId ? "Lead" : "Assistant",
            }));
          const free = onDuty
            ? slots.filter(
                (t) =>
                  !work.some((b) => b.time === t) && Date.parse(date + "T" + t + ":00+05:30") > Date.now(),
              )
            : [];
          const load =
            work.length > (onDuty ? slots.length : 0)
              ? "Overloaded"
              : !onDuty
                ? "Off duty"
                : !work.length
                  ? "Underutilized"
                  : !free.length
                    ? "No open slots"
                    : "Scheduled";
          return { id: h.id, name: h.name, onDuty, work, free, load };
        });
      const queue = jobs
        .filter(
          (b) =>
            b.hubId === hubId &&
            b.status === "PENDING_ASSIGNMENT" &&
            Date.parse(date + "T" + b.scheduledFromTime + ":00+05:30") > Date.now(),
        )
        .map((b) => ({
          id: b.id,
          no: bookingNumber(b.id),
          time: b.scheduledFromTime,
          version: b.version,
          service: db.services.find((s) => s.id === b.serviceId)!.name,
          eligible: available(db, b).map((h) => h.id),
        }));
      const heroCount = heroes.filter((h) => h.onDuty).length;
      if (date === today) liveToday[hubId] = heroCount;
      if (date < today) (attendedByDate[date] ??= {})[hubId] = heroCount;
      daily.push({
        id: Number(date.replaceAll("-", "")) * 1000 + hubId,
        groupId: hubId,
        workScheduleId: hubId,
        capacityDate: date,
        heroCount,
        notes: null,
        workSchedule,
        heroes,
        queue,
      });
    }
  }
  return { daily, liveToday, attendedByDate, liveDate: from <= today && today <= to ? today : null };
}
export type DemoDay = Extract<ReturnType<typeof capacity>, { daily: unknown }>["daily"][number];
