"use client";
import { useState } from "react";
import Link from "next/link";
import { useAccess } from "@/features/access/hooks/use-access";
import type { Activity, agents, leadRows } from "@/services/demo/sales";
import { css, Heading, Metrics, Panel, ErrorText, useSave } from "../operations/common";
import { Pending, Field, Records, useDesk } from "./common";
import { submit } from "./api";
type Calls = {
  rows: (ReturnType<typeof leadRows>[number] & { calls: Activity[] })[];
  agents: ReturnType<typeof agents>;
  outcomes: Record<string, string>;
};
function when(at: string) {
  return (
    new Date(at).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
    }) + " IST"
  );
}
export function FollowUps({ id }: { id: number }) {
  const q = useDesk<(Activity & { actor: string })[]>("demo/customers/" + id + "/calls");
  if (!q.data) return <Pending query={q} />;
  if (!q.data.length) return null;
  return (
    <section className={css.section}>
      <h3>Calls and follow-ups · Demo</h3>
      {q.data.map((e, i) => (
        <div key={i}>
          <strong>
            {e.action} · {e.actor}
          </strong>
          <p>{e.note}</p>
          <small>
            {when(e.at)} {e.follow && " · Due " + when(e.follow)}
          </small>
        </div>
      ))}
    </section>
  );
}
export function Calling() {
  const { isSuperAdmin: admin } = useAccess();
  const [id, open] = useState(0),
    [filter, set] = useState(""),
    [from, since] = useState(""),
    [to, until] = useState(""),
    [outcome, select] = useState("FOLLOW_UP");
  const q = useDesk<Calls>("demo/calls", { from: from || undefined, to: to || undefined });
  const close = () => open(0),
    save = useSave(close);
  const rows = (q.data?.rows ?? []).filter(
      (l) => !filter || (filter === "due" ? l.follow : l.status === filter),
    ),
    calls = rows.flatMap((l) => l.calls),
    l = rows.find((v) => v.id === id);
  return (
    <div className={css.space}>
      <Heading title="Telecalling" sub="Simulated calls only. No number is dialled." />
      <Metrics
        values={[
          ["Leads", rows.length],
          ["Calls", calls.length],
          ["Connected", calls.filter((e) => e.outcome !== "NOT_CONNECTED").length],
          ["Follow-ups", rows.filter((v) => v.follow).length],
        ]}
      />
      <Records
        rows={rows}
        match={(r) => r.name + r.phone + r.agent}
        hint="Customer, phone or agent"
        tools={
          <>
            <select aria-label="Call status" value={filter} onChange={(e) => set(e.target.value)}>
              <option value="">All statuses</option>
              <option value="due">With follow-up</option>
              {Object.values(q.data?.outcomes ?? {}).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <label>
              From
              <input type="date" value={from} onChange={(e) => since(e.target.value)} />
            </label>
            <label>
              To
              <input type="date" value={to} onChange={(e) => until(e.target.value)} />
            </label>
            <Link href="/telesales">Manage leads</Link>
          </>
        }
        cols={[
          [
            "Contact",
            (r) => (
              <button
                className={css.link}
                onClick={() => {
                  save.reset();
                  open(r.id);
                  select("FOLLOW_UP");
                }}
              >
                {r.name}
              </button>
            ),
          ],
          ["Agent", (r) => r.agent],
          ["Status", (r) => r.status],
          ["Calls", (r) => r.calls.length],
          ["Follow-up", (r) => (r.follow ? when(r.follow) : "—")],
          ["Last simulated call", (r) => (r.calls.length ? when(r.calls.at(-1)!.at) : "—")],
        ]}
      />
      {!q.data && <Pending query={q} />}
      {l && q.data && (
        <Panel title={l.name} close={close}>
          <div className={css.space}>
            <p>
              {l.phone} · {l.hub} · {l.agent}
            </p>
            {l.customerId && <Link href={"/customers?id=" + l.customerId}>View customer</Link>}
            {admin && (
              <form
                className={css.form}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  save.mutate(() =>
                    submit("demo/leads", {
                      action: "Assign",
                      version: l.events.length,
                      id: l.id,
                      agentId: f.get("agentId"),
                    }),
                  );
                }}
              >
                <label>
                  Agent
                  <select name="agentId" defaultValue={l.agentId}>
                    {q.data.agents
                      .filter((g) => g.role === "SUPER_ADMIN" || g.hubId === l.hubId)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button disabled={save.isPending} className={css.action}>
                  Assign agent
                </button>
              </form>
            )}
            <form
              className={css.form}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                save.mutate(() =>
                  submit("telecalling/leads/" + id + "/calls", {
                    outcome,
                    version: l.events.length,
                    notes: f.get("notes"),
                    followUpAt: f.get("follow") ? f.get("follow") + ":00+05:30" : undefined,
                  }),
                );
              }}
            >
              <label>
                Call outcome
                <select value={outcome} onChange={(e) => select(e.target.value)}>
                  {Object.entries(q.data.outcomes).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {(outcome === "FOLLOW_UP" || outcome === "NOT_CONNECTED") && (
                <Field
                  name="follow"
                  label="Follow-up (IST)"
                  type="datetime-local"
                  optional={outcome === "NOT_CONNECTED"}
                />
              )}
              <Field label="Call notes" name="notes" optional />
              <ErrorText error={save.error} />
              <button className={css.primary} disabled={save.isPending}>
                Log simulated call
              </button>
            </form>
            <h3>Call history</h3>
            {l.history
              .filter((e) => e.outcome)
              .reverse()
              .map((e, i) => (
                <section key={i}>
                  <strong>
                    {e.action} · {e.actor}
                  </strong>
                  <p>{e.note}</p>
                  <small>
                    {when(e.at)} {e.follow && " · Due " + when(e.follow)}
                  </small>
                </section>
              ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
