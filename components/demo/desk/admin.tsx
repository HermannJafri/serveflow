"use client";
import { useState } from "react";
import Link from "next/link";
import type { AccessMe } from "@/features/access/services/access-service";
import { saveSettings, type AppSettingRow } from "@/features/settings/services/settings-service";
import { formatRole } from "@/lib/utils/format";
import { css, Heading, Metrics, Panel, ErrorText, useSave, rupees, dayLabel } from "../operations/common";
import { Pending, Field, Records, useDesk } from "./common";
import { renameHub, submit, type Service } from "./api";
export function Settings() {
  const q = useDesk<AppSettingRow[]>("settings");
  const save = useSave(() => {});
  if (!q.data) return <Pending query={q} />;
  const [enabled, cutoff] = q.data;
  return (
    <div className={css.space}>
      <Heading
        title="Booking settings"
        sub="Changes affect new reservations, rescheduling and Telesales availability in this browser."
      />
      <section className={css.box}>
        <div className={css.section}>
          <h3>Same-day service</h3>
          <p>
            {enabled.parsedValue ? "Open until " + cutoff.value + " IST" : "Closed for today"} · Updated{" "}
            {dayLabel(enabled.updatedAt)}
          </p>
          <form
            key={enabled.updatedAt}
            className={css.form}
            style={{ maxWidth: 480, marginTop: 16 }}
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              save.mutate(() =>
                saveSettings(q.data!.map((v) => ({ key: v.key, value: String(d.get(v.key)) }))),
              );
            }}
          >
            <label>
              Accept same-day bookings
              <select name={enabled.key} defaultValue={enabled.value}>
                <option value="true">Enabled</option>
                <option value="false">Disabled</option>
              </select>
            </label>
            <Field name={cutoff.key} type="time" label={cutoff.label} value={cutoff.value} />
            <ErrorText error={save.error} />
            <button className={css.primary} disabled={save.isPending}>
              Save settings
            </button>
          </form>
        </div>
      </section>
      <p>Automatic dispatch, device updates and live tracking require external services.</p>
    </div>
  );
}
type GeographyRow = {
  id: number;
  name: string;
  city: string;
  state: string;
  pincode: string;
  employees: number;
  heroes: number;
  customers: number;
};
export function Geography({ id }: { id?: string }) {
  const q = useDesk<GeographyRow[]>("demo/geography");
  const save = useSave(() => {});
  if (!q.data) return <Pending query={q} />;
  const h = q.data.find((h) => h.id === Number(id));
  if (id)
    return (
      <div className={css.space}>
        <Link href="/master/geography">← Geography</Link>
        {h ? (
          <>
            <Heading title={h.name} sub={h.state + " · " + h.city + " · " + h.pincode} />
            <Metrics
              values={[
                ["Employees", h.employees],
                ["Heroes", h.heroes],
                ["Customers", h.customers],
              ]}
            />
            <div className={css.box}>
              <div className={css.section}>
                <form
                  className={css.form}
                  style={{ maxWidth: 480 }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const name = String(new FormData(e.currentTarget).get("name"));
                    save.mutate(() => renameHub(h.id, name));
                  }}
                >
                  <Field label="Hub name" name="name" value={h.name} />
                  <ErrorText error={save.error} />
                  <button disabled={save.isPending} className={css.primary}>
                    Rename hub
                  </button>
                </form>
              </div>
            </div>
            <p>Coverage uses the city pincode. Live map and radius editing require a map provider.</p>
          </>
        ) : (
          <p>
            {id === "new"
              ? "New coverage zones require geographic service data. Existing hubs can be renamed."
              : "No matching hub in this region."}
          </p>
        )}
      </div>
    );
  return (
    <div className={css.space}>
      <Heading title="Geography" sub="Select a hub to review its workforce and update its name." />
      <Records
        rows={q.data}
        hint="Hub, city, state or pincode"
        match={(v) => v.name + v.city + v.state + v.pincode}
        cols={[
          ["Hub", (v) => <Link href={"/master/geography/hubs/" + v.id}>{v.name}</Link>],
          ["City", (v) => v.city],
          ["State", (v) => v.state],
          ["Pincode", (v) => v.pincode],
          ["Heroes", (v) => v.heroes],
          ["Customers", (v) => v.customers],
        ]}
      />
    </div>
  );
}
export function Catalog() {
  const [id, show] = useState(0),
    close = () => show(0);
  const q = useDesk<(Service & { heroes: number; workerCount: number })[]>("demo/catalog"),
    save = useSave(close);
  if (!q.data) return <Pending query={q} />;
  const s = q.data.find((s) => s.id === id);
  return (
    <div className={css.space}>
      <Heading
        title="Service catalogue"
        sub="Prices apply to future bookings. Existing bookings and packages retain their values."
      />
      <Records
        rows={q.data}
        hint="Find a service"
        match={(v) => v.name}
        cols={[
          [
            "Service",
            (v) => (
              <button
                className={css.link}
                onClick={() => {
                  save.reset();
                  show(v.id);
                }}
              >
                {v.name}
              </button>
            ),
          ],
          ["Price", (v) => rupees(v.pricePaise / 100)],
          ["Team size", (v) => v.workerCount],
          ["Qualified Heroes", (v) => v.heroes],
        ]}
      />
      {s && (
        <Panel close={close} title={s.name}>
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              const price = new FormData(e.currentTarget).get("price");
              save.mutate(() => submit("demo/catalog/" + s.id, { price, previous: s.pricePaise }));
            }}
          >
            <Field label="Service price (₹)" type="number" name="price" value={s.pricePaise / 100} />
            <ErrorText error={save.error} />
            <button className={css.primary} disabled={save.isPending}>
              Save price
            </button>
          </form>
        </Panel>
      )}
    </div>
  );
}
export function Permissions() {
  const q =
    useDesk<{ id: number; name: string; role: string; hub: string; access: AccessMe }[]>("demo/access");
  const [id, view] = useState(0);
  if (!q.data) return <Pending query={q} />;
  const p = q.data.find((e) => e.id === id);
  return (
    <div className={css.space}>
      <Heading
        title="Access control"
        sub="Inspect the fixed demo profiles. Changes to identity and authorization require an authenticated server."
      />
      <Records
        rows={q.data}
        match={(v) => v.name + v.role + v.hub}
        hint="Profile, role or hub"
        cols={[
          [
            "Profile",
            (v) => (
              <button className={css.link} onClick={() => view(v.id)}>
                {v.name}
              </button>
            ),
          ],
          ["Role", (v) => formatRole(v.access.role)],
          ["Scope", (v) => (v.access.scope.all ? "All hubs" : v.hub)],
          ["Grants", (v) => (v.access.isSuperAdmin ? "All" : v.access.permissions.length)],
        ]}
      />
      {p && (
        <Panel title={p.name} close={() => view(0)}>
          <h3>{formatRole(p.access.role)}</h3>
          {p.access.isSuperAdmin ? (
            <p>All demo screens and operations.</p>
          ) : (
            <ul>
              {[...new Set([...p.access.visible, ...p.access.permissions])].map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}
export function MyPay() {
  const q = useDesk<{
    employee: { name: string; employeeCode: string };
    monthlySalary: number | null;
    advance: number;
    attendance: { id: number; date: string; status: string }[];
  }>("hra/me/pay");
  if (!q.data) return <Pending query={q} />;
  const v = q.data;
  return (
    <div className={css.space}>
      <Heading title="My pay" sub={v.employee.name + " · " + v.employee.employeeCode} />
      <Metrics
        values={[
          ["Monthly salary", v.monthlySalary == null ? "Not configured" : rupees(v.monthlySalary)],
          ["Outstanding advances", rupees(v.advance / 100)],
          ["Attendance days", v.attendance.length],
        ]}
      />
      <p>
        No payslips have been issued in the demo. The salary is the configured amount before any payroll
        processing.
      </p>
      <Records
        rows={v.attendance}
        hint="Date or attendance status"
        match={(r) => r.date + r.status}
        cols={[
          ["Date", (r) => dayLabel(r.date)],
          ["Attendance", (r) => r.status],
        ]}
      />
    </div>
  );
}
export function Missing({ payslip = false }: { payslip?: boolean }) {
  return (
    <div className={css.space}>
      <Heading
        title={payslip ? "Payslip unavailable" : "Legacy content"}
        sub={
          payslip
            ? "No issued payslips exist in this browser. Payroll runs and bank files are unavailable."
            : "This workspace has no imported articles, media or historical records. Import requires the original content store."
        }
      />
      <div className={css.box}>
        <div className={css.tools}>
          <Link href={payslip ? "/hra/payroll" : "/faqs"}>
            {payslip ? "Review salary configuration →" : "Open local FAQs →"}
          </Link>
        </div>
      </div>
    </div>
  );
}
