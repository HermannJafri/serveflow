import type { AccessMe } from "@/features/access/services/access-service";
import type { LocalRequest } from "./router";
import { authorize, inScope } from "./session";
import { departments, roles, indiaDay, type Staff } from "./seed";
import { forbidden, invalid } from "./errors";
import { required, conflict, unavailable, unsupported, region, paging, dateKey } from "./shared";

export function employees(r: LocalRequest, access: AccessMe) {
  const { db, method, path, body, params } = r;
  authorize(access, "/employees");
  const get = method === "GET";
  if (path === "/roles" && get)
    return roles.map((name, i) => ({
      name,
      id: i + 1,
      isSystem: true,
      description: null,
      createdAt: db.anchor,
      updatedAt: db.anchor,
    }));
  const match = path.match(/^\/employees(?:\/(\d+)(\/toggle)?)?$/);
  if (!match) return unsupported();
  const id = Number(match[1] || 0);
  const row = db.employees.find((e) => e.id === id);
  if (match[1] && (!row || !inScope(access, row.hubId))) return unavailable();
  function detail(e: Staff) {
    const hub = db.hubs.find((h) => h.id === e.hubId)!;
    const city = db.cities.find((c) => c.id === hub.cityId)!;
    return {
      ...e,
      employeeCode: "SF-E" + String(e.id).padStart(3, "0"),
      hub,
      city,
      cityId: city.id,
      hubIds: [hub.id],
      cityIds: [city.id],
      createdAt: e.joiningDate,
      email: null,
      phone: null,
      alternatePhone: null,
      dateOfBirth: null,
      profilePhotoUrl: null,
      bankAccountNumber: null,
      bankIfsc: null,
      panCardUrl: null,
      aadhaarCardUrl: null,
      address: null,
      endDate: null,
      lastLoginAt: null,
      createdBy: null,
    };
  }
  if (get && !match[2]) {
    if (row)
      return {
        ...detail(row),
        attendance: db.attendance
          .filter((a) => a.employeeId === id)
          .sort((a, b) => b.date.localeCompare(a.date)),
      };
    const search = params.get("search")?.trim().toLowerCase() ?? "";
    const filtered = db.employees
      .filter(region(db, access, params))
      .map(detail)
      .filter(
        (e) =>
          [e.name, e.username, e.employeeCode].some((v) => v.toLowerCase().includes(search)) &&
          (["role", "department", "isActive"] as const).every(
            (k) => !params.has(k) || String(e[k]) === params.get(k),
          ),
      )
      .reverse();
    const { items, meta } = paging(filtered, params);
    return {
      ...meta,
      employees: items,
      active: filtered.filter((e) => e.isActive).length,
      hubs: new Set(filtered.map((e) => e.hubId)).size,
    };
  }
  authorize(access, "employees.edit");
  if (row && (id <= 9 || (!access.isSuperAdmin && row.role.includes("ADMIN")))) forbidden();
  if (row && body.version != null && row.version !== Number(body.version))
    conflict("Profile changed. Reload the employee.");
  let saved: Staff;
  if (method === "PATCH" && match[2] && row) {
    row.isActive = !row.isActive;
    row.version++;
    saved = row;
  } else if (!match[2] && ((!row && method === "POST") || (row && method === "PUT"))) {
    if (
      Object.keys(body).some(
        (k) =>
          !["name", "username", "role", "department", "hubId", "hubIds", "joiningDate", "version"].includes(
            k,
          ),
      )
    )
      return unsupported();
    const name = required(body.name ?? row?.name, "name");
    const username = required(body.username ?? row?.username, "username").toLowerCase();
    if (!/^[a-z0-9._-]{3,40}$/.test(username))
      invalid("username", "Use 3–40 letters, digits, dots, underscores or dashes.");
    if (db.employees.some((e) => e.id !== id && e.username === username))
      conflict("This username is already in use.");
    const role = roles.find((r) => r === (body.role ?? row?.role)),
      department = String(body.department ?? row?.department ?? departments[0]);
    if (!role || !departments.includes(department)) invalid("role", "Select a department and role.");
    if (!access.isSuperAdmin && role.includes("ADMIN")) forbidden();
    if (body.hubIds && (!Array.isArray(body.hubIds) || body.hubIds.length !== 1))
      invalid("hubIds", "Select one hub.");
    const hubId = Number(
      body.hubId ?? (Array.isArray(body.hubIds) ? body.hubIds[0] : undefined) ?? row?.hubId,
    );
    if (!db.hubs.some((h) => h.id === hubId)) invalid("hubId", "Choose an existing hub.");
    if (!inScope(access, hubId)) forbidden();
    const joiningDate = dateKey(body.joiningDate ?? row?.joiningDate ?? indiaDay(), "joiningDate");
    if (joiningDate > indiaDay() || db.attendance.some((a) => a.employeeId === id && a.date < joiningDate))
      invalid("joiningDate", "Choose a start date on or before the first attendance record and today.");
    const fields = { name, username, department, role, hubId, joiningDate, version: (row?.version ?? 0) + 1 };
    if (row) saved = Object.assign(row, fields);
    else {
      saved = {
        ...fields,
        id: Math.max(...db.employees.map((e) => e.id)) + 1,
        isActive: true,
        verificationStatus: "VERIFIED",
      };
      db.employees.push(saved);
    }
  } else return unsupported();
  r.changed();
  r.notify("workforce:updated", { employeeId: saved.id });
  return detail(saved);
}
