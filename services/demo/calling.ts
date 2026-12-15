import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { authorize, inScope } from "./session";
import { invalid } from "./errors";
import { between, conflict, required, unavailable, unsupported } from "./shared";
import { commitDesk } from "./packages";
import { indiaDay } from "./seed";
import { agents, leadRows, nextFollow, visibleLead } from "./sales";

const outcomes = {
  FOLLOW_UP: "Follow-up",
  NOT_CONNECTED: "Not connected",
  NOT_INTERESTED: "Not interested",
  INTERESTED: "Interested",
};
export function calling(r: LocalRequest, a: AccessMe) {
  const { method, path, db, body, params } = r;
  const customer = path.match(/^\/demo\/customers\/(\d+)\/calls$/);
  if (customer && method === "GET") {
    authorize(a, "/customers");
    const c = db.customers.find((c) => c.id === Number(customer[1]) && inScope(a, c.hubId)) ?? unavailable();
    return db.leads
      .filter((l) => l.customerId === c.id)
      .flatMap((l) =>
        l.events
          .filter((e) => e.outcome || e.follow)
          .map((e) => ({ ...e, actor: db.employees.find((u) => u.id === e.by)!.name })),
      )
      .sort((v, w) => w.at.localeCompare(v.at));
  }
  authorize(a, "/telecalling");
  if (path === "/telecalling/agents" && method === "GET")
    return agents(db, a).map((e) => ({
      ...e,
      designation: e.role,
      city: db.cities.find((v) => db.hubs.find((h) => h.id === e.hubId)?.cityId === v.id)?.name ?? null,
    }));
  if (path === "/telecalling/states" && method === "GET")
    return db.states.filter((s) => a.scope.all || a.scope.stateIds.includes(s.id));
  if (path === "/telecalling/services" && method === "GET")
    return db.services.map(({ id, name }) => ({ id, name }));
  if (path === "/telecalling/cities" && method === "GET")
    return db.cities.filter(
      (c) =>
        (a.scope.all || a.scope.cityIds.includes(c.id)) &&
        (!params.has("stateId") || Number(params.get("stateId")) === c.stateId),
    );
  const leads = leadRows(db, a, params);
  if (path === "/demo/calls" && method === "GET") {
    const within = between(params, "from", "to");
    const rows = leads
      .map((l) => ({ ...l, calls: l.history.filter((e) => e.outcome && within(indiaDay(Date.parse(e.at)))) }))
      .filter((l) => (!params.has("from") && !params.has("to")) || l.calls.length);
    return { rows, outcomes, agents: agents(db, a) };
  }
  const match = path.match(/^\/telecalling\/leads\/(\d+)\/calls$/);
  if (!match) return unsupported();
  const l = db.leads.find((l) => l.id === Number(match[1]) && visibleLead(a, l)) ?? unavailable();
  const events = l.events.filter((e) => e.outcome);
  if (method === "GET")
    return events
      .map((e, i) => ({
        id: i + 1,
        outcome: e.outcome,
        reason: null,
        serviceId: null,
        followUpAt: e.follow ?? null,
        interviewAt: null,
        notes: e.note,
        createdAt: e.at,
        agent: { id: e.by, name: db.employees.find((u) => u.id === e.by)!.name },
      }))
      .reverse();
  if (method !== "POST") return unsupported();
  if (body.version !== undefined && body.version !== l.events.length)
    conflict("This lead changed. Reopen the lead before logging a call.");
  const outcome = required(body.outcome, "outcome");
  if (!Object.hasOwn(outcomes, outcome)) invalid("outcome", "Select a demo outcome.");
  const follow =
    outcome === "FOLLOW_UP" || (outcome === "NOT_CONNECTED" && body.followUpAt)
      ? nextFollow(body.followUpAt)
      : undefined;
  const at = new Date().toISOString();
  l.events.push({
    at,
    by: a.userId,
    action: outcomes[outcome as keyof typeof outcomes],
    outcome,
    follow,
    note: String(body.notes ?? "").trim(),
  });
  commitDesk(r, l.id);
  const row = leadRows(db, a, new URLSearchParams()).find((v) => v.id === l.id)!;
  const c = db.customers.find((c) => c.id === l.customerId),
    jobs = db.bookings
      .filter((j) => j.customerId === c?.id)
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  return {
    ...row,
    city: db.cities.find((c) => db.hubs.find((h) => h.id === l.hubId)?.cityId === c.id)?.name,
    customer: c
      ? {
          id: c.id,
          bookings: jobs.length,
          lastBookingAt: jobs[0]?.createdAt ?? null,
          lastBookingNo: jobs[0] ? "SF-" + (10000 + jobs[0].id) : null,
          registeredFrom: c.source,
          registeredAt: c.joined,
        }
      : null,
    reason: null,
    interviewAt: null,
    serviceId: null,
    notes: l.events.at(-1)!.note,
    createdAt: l.events[0].at,
    assignedTo: { id: l.agentId, name: row.agent },
    campaign: null,
    outcome,
    followUpAt: follow ?? null,
    callCount: events.length + 1,
    lastCalledAt: at,
  };
}
