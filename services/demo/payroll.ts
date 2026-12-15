import {balance} from "./advances";
import type { AccessMe } from "@/features/access/services/access-service";
import type { PayrollComponent, PayrollSubjectType } from "@/features/payroll/services/payroll-service";
import type { LocalRequest } from "./router";
import { authorize, inScope } from "./session";
import { region, required, unavailable, unsupported } from "./shared";
import { forbidden, invalid } from "./errors";

function amount(value: unknown, allowZero = false) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    (!allowZero && !value) ||
    !Number.isSafeInteger(Math.round(value * 100)) ||
    Number(value.toFixed(2)) !== value
  )
    invalid("amount", "Enter a valid amount with up to two decimal places.");
  return value;
}
export function payroll(r: LocalRequest, access: AccessMe) {
  const { db, method, path, body, params } = r;
  authorize(access, "/hra/payroll");
  const { salaries, components } = db.payroll;
  const get = method === "GET";
  const commit = <T>(value: T) => {
    r.changed();
    r.notify("workforce:updated", { section: "payroll" });
    return value;
  };
  function subject(type: PayrollSubjectType, id: number) {
    const e = (type === "HERO" ? db.heroes : db.employees).find(
      (v) => v.id === id && inScope(access, v.hubId),
    );
    if (!e) return unavailable();
    const common = {outstandingAdvancePaise:balance(db,type,id),
      id,
      name: e.name,
      hub: db.hubs.find((h) => h.id === e.hubId),
      monthlySalary: salaries[type + ":" + id] ?? null,
    };
    return "role" in e
      ? {
          ...common,
          username: e.username,
          employeeCode: "SF-E" + String(id).padStart(3, "0"),
          department: e.department,
          role: e.role,
        }
      : { ...common, phone: e.phone };
  }
  if (get && path === "/payroll/employees")
    return db.employees.filter(region(db, access, params)).map((e) => subject("EMPLOYEE", e.id));
  if (get && path === "/payroll/heroes")
    return db.heroes.filter(region(db, access, params)).map((e) => subject("HERO", e.id));
  if (path === "/incentive-rules/master") {
    if (get) return { enabled: db.incentivesEnabled };
    if (method !== "PUT") return unsupported();
    if (!access.isSuperAdmin) forbidden();
    if (typeof body.enabled !== "boolean") invalid("enabled", "Select an incentive state.");
    db.incentivesEnabled = body.enabled;
    return commit({ enabled: body.enabled });
  }
  const item = path.match(/^\/payroll\/components\/(\d+)$/);
  const owner = path.match(/^\/payroll\/(EMPLOYEE|HERO)\/(\d+)\/(salary|components)$/);
  if (!item && !owner) return unsupported();
  const existing = item && components.find((c) => c.id === Number(item[1]));
  if (item && !existing) return unavailable();
  const type = existing ? existing.subjectType : (owner![1] as PayrollSubjectType);
  const id = existing ? existing.subjectId : Number(owner![2]);
  subject(type, id);
  if (get && owner?.[3] === "components")
    return components.filter((c) => c.subjectType === type && c.subjectId === id);
  if (!access.isSuperAdmin) forbidden();
  if (owner?.[3] === "salary" && method === "PATCH") {
    salaries[type + ":" + id] = amount(body.monthlySalary, true);
    return commit(subject(type, id));
  }
  if (existing && method === "DELETE") {
    components.splice(components.indexOf(existing), 1);
    return commit({ id: existing.id });
  }
  if (!(existing ? method === "PATCH" : owner?.[3] === "components" && method === "POST"))
    return unsupported();
  if (
    Object.keys(body).some((k) => !["name", "type", "amount", "isRecurring", "isActive", "notes"].includes(k))
  )
    return unsupported();
  const category = body.type ?? existing?.type;
  if (category !== "ALLOWANCE" && category !== "DEDUCTION") invalid("type", "Choose a component type.");
  const isRecurring = body.isRecurring ?? existing?.isRecurring ?? false,
    isActive = body.isActive ?? existing?.isActive ?? true;
  if (typeof isRecurring !== "boolean" || typeof isActive !== "boolean")
    invalid("status", "Invalid component status.");
  const component: PayrollComponent = {
    id: existing?.id ?? db.payroll.nextComponent++,
    subjectType: type,
    subjectId: id,
    name: required(body.name ?? existing?.name, "name"),
    type: category,
    amount: amount(body.amount ?? existing?.amount),
    isRecurring,
    isActive,
    notes: typeof body.notes === "string" ? body.notes : (existing?.notes ?? null),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  if (existing) Object.assign(existing, component);
  else components.push(component);
  return commit(component);
}
