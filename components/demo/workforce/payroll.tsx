"use client";
import { currency } from "../finance/common";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import { getStaffAttendanceMonth } from "@/features/hra/services/hra-service";
import {
  getIncentivesMaster,
  setIncentivesMaster,
} from "@/features/incentives/services/incentive-rules-service";
import {
  listPayrollEmployees,
  listPayrollHeroes,
  listComponents,
  createComponent,
  updateComponent,
  deleteComponent,
  setSalary,
  type PayrollSubjectType,
  type PayrollSubjectRow,
  type PayrollComponent,
} from "@/features/payroll/services/payroll-service";
import { tier } from "@/services/demo/performance";
import { indiaDay } from "@/services/demo/seed";
import {
  css,
  Heading,
  Grid,
  Metrics,
  Panel,
  Search,
  ErrorText,
  useFilters,
  useHubs,
  useSave,
  size,
  rupees,
} from "../operations/common";
import { label } from "./shared";

export function PayrollHubView() {
  const { isSuperAdmin } = useAccess();
  const { filters, page, update, change, bind } = useFilters();
  const hubs = useHubs();
  const [id, open] = useState<number>();
  const hero = filters.type === "HERO";
  const subjects = useQuery({
    queryKey: ["workforce", "payroll", hero],
    queryFn: () => (hero ? listPayrollHeroes() : listPayrollEmployees()),
  });
  const policy = useQuery({ queryKey: ["workforce", "incentives"], queryFn: getIncentivesMaster });
  const save = useSave(() => {});
  const rows = (subjects.data ?? []).filter(
    (e) =>
      (!filters.hub || Number(filters.hub) === e.hub?.id) &&
      [e.name, e.employeeCode, e.department].some((v) =>
        v?.toLowerCase().includes(filters.search?.toLowerCase() ?? ""),
      ),
  );
  const person = rows.find((e) => e.id === id);
  return (
    <div className={css.space}>
      <Heading
        title="Payroll & policies"
        sub="Simulation · Review fictional pay settings and attendance. No payslips or payouts are generated."
      />
      <section className={css.section}>
        <div className={css.line}>
          <div>
            <h3>Daily Hero incentive · {policy.data ? (policy.data.enabled ? "On" : "Off") : "Loading"}</h3>
            <small>
              {rupees(tier.bonus)} projected at {rupees(tier.target)} in daily revenue share. Changes
              recalculate demo projections only.
            </small>
          </div>
          {isSuperAdmin && policy.data && (
            <button
              disabled={save.isPending}
              onClick={() => save.mutate(() => setIncentivesMaster(!policy.data!.enabled))}
            >
              {policy.data.enabled ? "Disable projections" : "Enable projections"}
            </button>
          )}
        </div>
        <ErrorText error={policy.error || save.error} />
      </section>
      <div className={css.box}>
        <div className={css.tools}>
          <select aria-label="Pay group" {...bind("type")}>
            <option value="">Employees</option>
            <option value="HERO">Heroes</option>
          </select>
          <Search
            value={filters.search ?? ""}
            placeholder="Search staff or Heroes"
            onChange={(v) => update("search", v)}
          />
          <select aria-label="Hub" {...bind("hub")}>
            <option value="">All hubs</option>
            {hubs.data?.map((h) => (
              <option value={h.id} key={h.id}>
                {h.name}
              </option>
            ))}
          </select>
        </div>
        <Grid
          rows={rows.slice((page - 1) * size, page * size)}
          total={rows.length}
          page={page}
          change={change}
          loading={subjects.isPending}
          error={subjects.error || hubs.error}
          retry={subjects.refetch}
          cols={[
            [
              hero ? "Hero" : "Employee",
              (e) => (
                <button className={css.link} onClick={() => open(e.id)}>
                  {e.name}
                </button>
              ),
            ],
            ["Hub", (e) => e.hub?.name],
            ["Role", (e) => label(e.role ?? "Hero")],
            ["Monthly salary", (e) => (e.monthlySalary == null ? "Not configured" : rupees(e.monthlySalary))],
            [
              "Settings",
              (e) => (
                <button className={css.link} onClick={() => open(e.id)}>
                  Review settings
                </button>
              ),
            ],
          ]}
        />
      </div>
      {person && (
        <Panel title={person.name ?? "Pay settings"} close={() => open(undefined)}>
          <Settings person={person} type={hero ? "HERO" : "EMPLOYEE"} edit={isSuperAdmin} />
        </Panel>
      )}
    </div>
  );
}
function Settings({
  person,
  type,
  edit,
}: {
  person: PayrollSubjectRow;
  type: PayrollSubjectType;
  edit: boolean;
}) {
  const id = person.id;
  const [month, setMonth] = useState(indiaDay().slice(0, 7));
  const [entry, select] = useState<PayrollComponent | "new">();
  const [remove, setRemove] = useState<number>();
  const attendance = useQuery({
    queryKey: ["workforce", "staff", id, month],
    queryFn: () => getStaffAttendanceMonth(id, month),
    enabled: type === "EMPLOYEE",
  });
  const components = useQuery({
    queryKey: ["workforce", "components", type, id],
    queryFn: () => listComponents(type, id),
  });
  const save = useSave(() => {
    select(undefined);
    setRemove(undefined);
  });
  const s = attendance.data?.summary;
  return (
    <>
      <small>Fictional inputs only. These values do not calculate net pay, taxes or deductions.</small>
      <p>
        Outstanding demo advances · {currency(person.outstandingAdvancePaise ?? 0)}
        <small>No automatic recovery or payroll deduction.</small>
      </p>
      {edit ? (
        <form
          className={css.form}
          onSubmit={(e) => {
            e.preventDefault();
            const value = Number(new FormData(e.currentTarget).get("salary"));
            save.mutate(() => setSalary(type, id, value));
          }}
        >
          <label>
            Monthly salary (₹)
            <input
              name="salary"
              required
              type="number"
              min="0"
              step=".01"
              defaultValue={person.monthlySalary ?? ""}
            />
          </label>
          <button disabled={save.isPending} className={css.primary}>
            Save salary
          </button>
        </form>
      ) : (
        <p>
          Monthly salary · {person.monthlySalary == null ? "Not configured" : rupees(person.monthlySalary)}
        </p>
      )}
      {type === "EMPLOYEE" && (
        <>
          <label>
            Attendance month{" "}
            <input
              type="month"
              value={month}
              onChange={(e) => {
                if (e.target.value) setMonth(e.target.value);
              }}
            />
          </label>
          {s && (
            <Metrics
              values={[
                ["Present", s.present],
                ["Late", s.late],
                ["Half days", s.halfDay],
                ["On leave", s.onLeave],
              ]}
            />
          )}
        </>
      )}
      <div className={css.line}>
        <h3>Manual components</h3>
        {edit && !entry && <button onClick={() => select("new")}>Add component</button>}
      </div>
      {components.data?.length === 0 && <small>No components configured.</small>}
      {components.data?.map((c) => (
        <section key={c.id} className={css.section}>
          <strong>
            {c.name} · {rupees(c.amount)}
          </strong>
          <small>
            {label(c.type)} · {c.isRecurring ? "Recurring" : "One time"}
          </small>
          {edit && (
            <div className={css.actions}>
              <button disabled={save.isPending} onClick={() => select(c)}>
                Edit
              </button>
              <button
                className={css.danger}
                disabled={save.isPending}
                onClick={() => (remove === c.id ? save.mutate(() => deleteComponent(c.id)) : setRemove(c.id))}
              >
                {remove === c.id ? "Confirm removal" : "Remove"}
              </button>
            </div>
          )}
        </section>
      ))}
      {entry && (
        <form
          className={css.form}
          key={entry === "new" ? entry : entry.id}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const payload = {
              name: String(f.get("name")),
              amount: Number(f.get("amount")),
              type: f.get("category") as PayrollComponent["type"],
              isRecurring: f.has("recurring"),
            };
            save.mutate(() =>
              entry === "new" ? createComponent(type, id, payload) : updateComponent(entry.id, payload),
            );
          }}
        >
          <label>
            Component name
            <input name="name" required defaultValue={entry === "new" ? "" : entry.name} />
          </label>
          <label>
            Category
            <select name="category" defaultValue={entry === "new" ? "ALLOWANCE" : entry.type}>
              <option value="ALLOWANCE">Allowance</option>
              <option value="DEDUCTION">Deduction</option>
            </select>
          </label>
          <label>
            Amount (₹)
            <input
              name="amount"
              type="number"
              min="0.01"
              step=".01"
              required
              defaultValue={entry === "new" ? "" : entry.amount}
            />
          </label>
          <label className={css.check}>
            <input type="checkbox" name="recurring" defaultChecked={entry !== "new" && entry.isRecurring} />
            Recurring
          </label>
          <div className={css.actions}>
            <button className={css.primary} disabled={save.isPending}>
              Save component
            </button>
            <button type="button" onClick={() => select(undefined)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <ErrorText error={save.error || components.error || attendance.error} />
    </>
  );
}
