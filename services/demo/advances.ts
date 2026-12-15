import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import type { Dataset } from "./seed";
import { indiaDay } from "./seed";
import { changed, paise, stamp, type Stamp } from "./finance";
import { authorize, inScope } from "./session";
import { between, conflict, required, region, unavailable, unsupported } from "./shared";
import { invalid } from "./errors";

export type Recipient = "EMPLOYEE" | "HERO";
export type AdvanceStep = "REQUESTED" | "APPROVED" | "REJECTED" | "DISBURSED";
export type StaffAdvance = {
  id: number;
  subjectType: Recipient;
  subjectId: number;
  amountPaise: number;
  reason: string;
  key: string;
  events: (Stamp & { status: AdvanceStep; note: string })[];
};
export function outstanding(a: StaffAdvance) {
  return a.events.at(-1)?.status === "DISBURSED" ? a.amountPaise : 0;
}
export function balance(db: Dataset, type: Recipient, id: number) {
  return db.staffAdvances
    .filter((a) => a.subjectType === type && a.subjectId === id)
    .reduce((n, a) => n + outstanding(a), 0);
}
export function advanceRegister(r: LocalRequest, access: AccessMe) {
  const { db, params } = r;
  const recipients = [
    ...db.employees.map((e) => ({
      id: e.id,
      type: "EMPLOYEE" as const,
      name: e.name,
      active: e.isActive,
      hubId: e.hubId,
    })),
    ...db.heroes.map((h) => ({
      id: h.id,
      type: "HERO" as const,
      name: h.name,
      active: h.active,
      hubId: h.hubId,
    })),
  ].filter((e) => inScope(access, e.hubId));
  const dates = between(params, "from", "to"),
    q = params.get("search")?.toLowerCase().trim() ?? "";
  const scoped = region(db, access, params);
  const rows = db.staffAdvances
    .flatMap((a) => {
      const person = recipients.find((e) => e.id === a.subjectId && a.subjectType === e.type);
      const status = a.events.at(-1)!.status;
      if (
        !person ||
        !scoped(person) ||
        (params.has("type") && params.get("type") !== a.subjectType) ||
        (params.has("status") && params.get("status") !== status) ||
        !dates(indiaDay(Date.parse(a.events[0].at))) ||
        ![a.reason, person.name, "AD-" + a.id].some((v) => v.toLowerCase().includes(q))
      )
        return [];
      return [
        {
          ...a,
          name: person.name,
          status,
          hub: db.hubs.find((h) => h.id === person.hubId)!.name,
          outstanding: outstanding(a),
          history: a.events.map((e) => ({ ...e, name: db.employees.find((u) => u.id === e.by)!.name })),
        },
      ];
    })
    .reverse();
  return { rows, recipients: recipients.filter((p) => p.active) };
}
export function advances(r: LocalRequest, access: AccessMe) {
  const { method, db, path, body } = r;
  authorize(access, "/advances");
  if (path === "/demo/staff-advances" && method === "GET") return advanceRegister(r, access);
  if (path === "/demo/staff-advances" && method === "POST") {
    authorize(access, "advances.request");
    const subjectType = body.subjectType;
    if (subjectType !== "EMPLOYEE" && subjectType !== "HERO")
      invalid("subjectType", "Choose a recipient type.");
    const person = (subjectType === "HERO" ? db.heroes : db.employees).find(
      (e) => e.id === Number(body.subjectId) && inScope(access, e.hubId),
    );
    if (!person) return unavailable();
    if (!("active" in person ? person.active : person.isActive)) conflict("Recipient is inactive.");
    const key = required(r.key, "request ID");
    if (db.staffAdvances.some((a) => a.key === key)) conflict("This request already exists.");
    const row: StaffAdvance = {
      id: Math.max(0, ...db.staffAdvances.map((a) => a.id)) + 1,
      subjectType,
      subjectId: person.id,
      amountPaise: paise(body.amount),
      reason: required(body.reason, "reason"),
      key,
      events: [{ ...stamp(access), note: "", status: "REQUESTED" }],
    };
    db.staffAdvances.push(row);
    changed(r, row.id);
    return row;
  }
  const edit = path.match(/^\/demo\/staff-advances\/(\d+)$/);
  if (!edit || method !== "PATCH") return unsupported();
  authorize(access, "advances.review");
  const a = db.staffAdvances.find((a) => a.id === Number(edit[1])) ?? unavailable();
  const person =
    (a.subjectType === "HERO" ? db.heroes : db.employees).find(
      (e) => e.id === a.subjectId && inScope(access, e.hubId),
    ) ?? unavailable();
  const status = body.status;
  if (status !== "DISBURSED" && status !== "APPROVED" && status !== "REJECTED")
    invalid("status", "Choose a decision.");
  if (a.events.at(-1)?.status !== (status === "DISBURSED" ? "APPROVED" : "REQUESTED"))
    conflict("The request has already changed.");
  if (status !== "REJECTED" && !("active" in person ? person.active : person.isActive))
    conflict("Recipient is inactive.");
  a.events.push({
    ...stamp(access),
    status,
    note: status === "REJECTED" ? required(body.note, "reason") : String(body.note ?? ""),
  });
  changed(r, a.id);
  return a;
}
