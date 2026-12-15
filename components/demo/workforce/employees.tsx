"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import {
  createEmployee,
  getEmployee,
  listEmployees,
  toggleEmployee,
  updateEmployee,
} from "@/features/employees/services/employees-service";
import { departments, roles, indiaDay, type Staff, type Dataset } from "@/services/demo/seed";
import {
  css,
  Heading,
  Metrics,
  Grid,
  Search,
  Panel,
  ErrorText,
  useFilters,
  useSave,
  useHubs,
  size,
  dayLabel,
} from "../operations/common";
import { Options, label } from "./shared";

type Person = Staff & { employeeCode: string; hub: { name: string }; attendance?: Dataset["attendance"] };
export function EmployeesView() {
  const { can } = useAccess(),
    hubs = useHubs();
  const { filters, page, change, bind, update, reset } = useFilters();
  const [id, setId] = useState<number>();
  const list = useQuery({
    queryKey: ["workforce", "employees", filters, page],
    queryFn: () => listEmployees({ ...filters, page, limit: size }),
  });
  const data = list.data as unknown as
    { employees: Person[]; total: number; active: number; hubs: number } | undefined;
  return (
    <div className={css.space}>
      <Heading
        title="Employees"
        sub="Staff profiles, roles and attendance across your hubs"
        add="New employee"
        onAdd={can("employees.edit") ? () => setId(0) : undefined}
      />
      {data && (
        <Metrics
          values={[
            ["Employees", data.total],
            ["Active", data.active],
            ["Inactive", data.total - data.active],
            ["Hubs", data.hubs],
          ]}
        />
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <Search
            value={filters.search ?? ""}
            onChange={(v) => update("search", v)}
            placeholder="Name, username or staff ID"
          />
          <select aria-label="Department" {...bind("department")}>
            <option value="">All departments</option>
            <Options values={departments} />
          </select>
          <select aria-label="Role" {...bind("role")}>
            <option value="">All roles</option>
            <Options values={roles} />
          </select>
          <select aria-label="Hub" {...bind("hubId")}>
            <option value="">All hubs</option>
            {hubs.data?.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
          <select aria-label="Status" {...bind("isActive")}>
            <option value="">All statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          <button onClick={reset}>Clear filters</button>
        </div>
        <Grid
          rows={data?.employees ?? []}
          cols={[
            [
              "Employee",
              (e) => (
                <>
                  <button className={css.link} onClick={() => setId(e.id)}>
                    {e.name}
                  </button>
                  <small>
                    {e.employeeCode} · {e.username}
                  </small>
                </>
              ),
            ],
            ["Department", (e) => e.department],
            ["Role", (e) => label(e.role)],
            ["Hub", (e) => e.hub.name],
            ["Joined", (e) => dayLabel(e.joiningDate)],
            ["Status", (e) => (e.isActive ? "Active" : "Inactive")],
          ]}
          page={page}
          change={change}
          total={data?.total ?? 0}
          loading={list.isPending}
          error={list.error}
          retry={list.refetch}
        />
      </div>
      {id !== undefined && (
        <Panel title={id ? "Employee profile" : "New employee"} close={() => setId(undefined)}>
          <EmployeeProfileView employeeId={id} close={() => setId(undefined)} />
        </Panel>
      )}
    </div>
  );
}
export function EmployeeProfileView({ employeeId: id, close }: { employeeId: number; close?: () => void }) {
  const { can, isSuperAdmin } = useAccess(),
    hubs = useHubs();
  const [editing, setEditing] = useState(id === 0);
  const profile = useQuery({
    queryKey: ["workforce", "employee", id],
    queryFn: () => getEmployee(id),
    enabled: id > 0,
  });
  const e = profile.data as unknown as Person | undefined;
  const save = useSave(() => {
    if (!id) close?.();
    else setEditing(false);
  });
  if (id && !e)
    return profile.error ? (
      <ErrorText error={profile.error} retry={profile.refetch} />
    ) : (
      <p>Loading profile…</p>
    );
  if (editing)
    return (
      <form
        className={css.form}
        onSubmit={(event) => {
          event.preventDefault();
          const values = { ...Object.fromEntries(new FormData(event.currentTarget)), version: e?.version };
          save.mutate(() => (id ? updateEmployee(id, values) : createEmployee(values)));
        }}
      >
        <label>
          Full name
          <input required name="name" defaultValue={e?.name} />
        </label>
        <label>
          Username
          <input required name="username" defaultValue={e?.username} />
        </label>
        <label>
          Role
          <select name="role" defaultValue={e?.role ?? "OPERATIONS"}>
            <Options values={roles.filter((r) => isSuperAdmin || !r.includes("ADMIN"))} />
          </select>
        </label>
        <label>
          Department
          <select name="department" defaultValue={e?.department}>
            <Options values={departments} />
          </select>
        </label>
        <label>
          Hub
          <select name="hubId" required defaultValue={e?.hubId}>
            {hubs.data?.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Joining date
          <input
            name="joiningDate"
            required
            type="date"
            max={indiaDay()}
            defaultValue={e?.joiningDate ?? indiaDay()}
          />
        </label>
        <small>Fictional staff records only. Sign-in profiles stay separate.</small>
        <ErrorText error={save.error || hubs.error} />
        <div className={css.actions}>
          <button className={css.primary} disabled={save.isPending}>
            {id ? "Save changes" : "Create employee"}
          </button>
          {id > 0 && (
            <button type="button" onClick={() => setEditing(false)}>
              Cancel
            </button>
          )}
        </div>
      </form>
    );
  if (!e) return null;
  return (
    <div className={css.space}>
      <Heading
        title={e.name}
        sub={e.employeeCode + " · " + label(e.role) + " · " + (e.isActive ? "Active" : "Inactive")}
      />
      <p>
        {e.department} · {e.hub.name}
        <small>
          Joined {dayLabel(e.joiningDate)} · {e.username}
        </small>
      </p>
      {id <= 9 ? (
        <small>Protected demo sign-in profile</small>
      ) : (
        can("employees.edit") &&
        (isSuperAdmin || !e.role.includes("ADMIN")) && (
          <div className={css.actions}>
            <button onClick={() => setEditing(true)}>Edit employee</button>
            <button disabled={save.isPending} onClick={() => save.mutate(() => toggleEmployee(id))}>
              {e.isActive ? "Deactivate" : "Activate"}
            </button>
          </div>
        )
      )}
      <ErrorText error={save.error} />
      <section className={css.section}>
        <h3>Attendance history</h3>
        {!e.attendance?.length && <p>No attendance recorded yet.</p>}
        {e.attendance?.map((a) => (
          <div key={a.id} className={css.line}>
            <span>{dayLabel(a.date)}</span>
            <strong>{label(a.status)}</strong>
          </div>
        ))}
      </section>
    </div>
  );
}
