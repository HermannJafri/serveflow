"use client";
import { useState } from "react";
import Link from "next/link";
import { useAccess } from "@/features/access/hooks/use-access";
import type { TelesalesCity, TelesalesAvailability, SlotBookingsResult } from "@/features/telesales/types";
import type { agents, leadRows } from "@/services/demo/sales";
import { css, dayLabel, Heading, Metrics, Panel, ErrorText, useSave, useCatalog } from "../operations/common";
import { Pending, Field, Records, useDesk } from "./common";
import { submit } from "./api";

type Leads = {
  rows: ReturnType<typeof leadRows>;
  agents: ReturnType<typeof agents>;
  hubs: { id: number; name: string }[];
};
function Availability() {
  const q = useDesk<(TelesalesCity & { pincode: string })[]>("telesales/cities"),
    s = useCatalog();
  const [params, choose] = useState<Record<string, string>>(),
    [time, set] = useState("");
  const a = useDesk<TelesalesAvailability>("telesales/availability", params, !!params),
    b = useDesk<SlotBookingsResult>("telesales/slot-bookings", { ...params, time }, !!time);
  if (!q.data) return <Pending query={q} />;
  return (
    <div className={css.space}>
      <form
        className={css.form}
        onSubmit={(e) => {
          e.preventDefault();
          choose(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>);
          set("");
        }}
      >
        <label>
          City
          <select name="cityId">
            {q.data.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.pincode}
              </option>
            ))}
          </select>
        </label>
        <Field name="pincode" label="Service pincode" value={q.data[0]?.pincode} />
        <label>
          Service
          <select name="serviceId">
            {s.data?.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <Field name="date" type="date" label="Visit date" />
        <button className={css.primary}>Check slots</button>
      </form>
      <ErrorText error={s.error ?? a.error ?? b.error} />
      {a.data && !a.data.coverage.covered && <p>This pincode is outside the local city list.</p>}
      {b.data && (
        <section>
          <h3>
            {time} · {b.data.bookings.length} bookings
          </h3>
          {b.data.bookings.map((v) => (
            <Link key={v.id} href={"/bookings?id=" + v.id}>
              {v.bookingNo} · {v.customerName}{" "}
            </Link>
          ))}
        </section>
      )}
      {a.data?.availability?.slots?.map((v) => (
        <div className={css.line} key={v.time}>
          <strong>{v.time} IST</strong>
          <span>{v.available ? v.remainingCapacity + " available" : "Unavailable"}</span>
          <button className={css.action} onClick={() => set(v.time)}>
            Bookings
          </button>
        </div>
      ))}
    </div>
  );
}
export function Sales() {
  const { isSuperAdmin: admin } = useAccess();
  const q = useDesk<Leads>("demo/leads");
  const [id, set] = useState(-1),
    [status, filter] = useState(""),
    [action, change] = useState("Interested");
  const close = () => set(-1),
    save = useSave(close);
  function show(n: number) {
    save.reset();
    set(n);
    change("Interested");
  }
  if (!q.data) return <Pending query={q} />;
  const { rows, hubs, agents } = q.data,
    l = rows.find((v) => v.id === id);
  return (
    <div className={css.space}>
      <Heading
        title="Telesales"
        sub="Manage service enquiries and check local availability."
        add="New lead"
        onAdd={() => show(0)}
      />
      <Metrics
        values={[
          ["Leads", rows.length],
          ["Follow-ups", rows.filter((v) => v.follow).length],
          ["Linked customers", rows.filter((v) => v.customerId).length],
          ["New conversions", rows.filter((v) => v.converted).length],
        ]}
      />
      <Records
        rows={rows.filter((v) => !status || status === v.status)}
        match={(v) => v.name + v.phone + v.agent}
        hint="Lead, phone or agent"
        tools={
          <>
            <select value={status} aria-label="Lead status" onChange={(e) => filter(e.target.value)}>
              <option value="">All statuses</option>
              {[...new Set(rows.map((v) => v.status))].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button className={css.action} onClick={() => show(-2)}>
              Service availability
            </button>
            <Link href="/telecalling">Calls</Link>
          </>
        }
        cols={[
          [
            "Lead",
            (v) => (
              <button className={css.link} onClick={() => show(v.id)}>
                {v.name}
              </button>
            ),
          ],
          ["Phone", (v) => v.phone],
          ["Hub", (v) => v.hub],
          ["Agent", (v) => v.agent],
          ["Status", (v) => v.status],
          ["Follow-up", (v) => (v.follow ? dayLabel(v.follow) : "—")],
        ]}
      />
      {id === -2 && (
        <Panel title="Service availability" close={close}>
          <Availability />
        </Panel>
      )}
      {id >= 0 && (
        <Panel title={l?.name ?? "New lead"} close={close}>
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              const d = Object.fromEntries(new FormData(e.currentTarget));
              save.mutate(() =>
                submit("demo/leads", {
                  ...d,
                  id: l?.id,
                  version: l?.events.length,
                  action: l ? action : "create",
                  followUpAt: d.followUpAt ? d.followUpAt + ":00+05:30" : undefined,
                }),
              );
            }}
          >
            {!l ? (
              <>
                <Field name="name" label="Lead name" />
                <Field name="phone" label="Demo phone · 000 and seven digits" />
                <label>
                  Hub
                  <select name="hubId">
                    {hubs.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            ) : (
              <>
                <p>
                  {l.phone} · {l.hub}
                </p>
                {l.customerId && (
                  <div className={css.actions}>
                    <Link href={"/customers?id=" + l.customerId}>Customer profile</Link>
                    <Link href={"/bookings?customerId=" + l.customerId}>Book service</Link>
                  </div>
                )}
                <label>
                  Next action
                  <select value={action} onChange={(e) => change(e.target.value)}>
                    <option>Interested</option>
                    <option>Follow-up</option>
                    <option>Not interested</option>
                    {admin && <option>Assign</option>}
                    {!l.customerId && <option value="Convert">Create or link customer</option>}
                  </select>
                </label>
              </>
            )}
            {admin && (!l || action === "Assign") && (
              <label>
                Assign to
                <select name="agentId" defaultValue={l?.agentId}>
                  {agents.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ·{" "}
                      {g.role === "SUPER_ADMIN" ? "All hubs" : hubs.find((h) => h.id === g.hubId)?.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {action === "Convert" && <Field label="Service address" name="address" />}
            {action === "Follow-up" && (
              <Field name="followUpAt" label="Follow-up (IST)" type="datetime-local" />
            )}
            <Field name="note" label="Notes" optional />
            <ErrorText error={save.error} />
            <button disabled={save.isPending} className={css.primary}>
              {l ? "Save action" : "Create lead"}
            </button>
            {l?.history
              .slice()
              .reverse()
              .map((e, i) => (
                <section key={i}>
                  <strong>
                    {e.action} · {e.actor}
                  </strong>
                  <p>{e.note}</p>
                  <small>
                    {dayLabel(e.at)}{" "}
                    {e.follow &&
                      " · Due " +
                        new Date(e.follow).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) +
                        " IST"}
                  </small>
                </section>
              ))}
          </form>
        </Panel>
      )}
    </div>
  );
}
