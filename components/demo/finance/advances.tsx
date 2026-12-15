"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import {
  css,
  Heading,
  Metrics,
  Panel,
  Grid,
  ErrorText,
  dayLabel,
  size,
  useFilters,
  useSave,
} from "../operations/common";
import { label, Options } from "../workforce/shared";
import { Dates, Find, currency, demoLabel } from "./common";
import { listAdvances, decideAdvance, requestAdvance } from "./api";

export function AdvancesView() {
  const { can, canView } = useAccess();
  const f = useFilters(),
    { page, filters, bind, change } = f;
  const [id, open] = useState<number>(),
    [type, select] = useState("EMPLOYEE"),
    [note, write] = useState(""),
    [key, setKey] = useState("");
  const list = useQuery({ queryKey: ["finance", "advances", filters], queryFn: () => listAdvances(filters) });
  const rows = list.data?.rows ?? [],
    row = rows.find((a) => a.id === id);
  const save = useSave(() => {
    open(undefined);
    if (id === 0) f.reset();
  });
  function show(id: number) {
    save.reset();
    open(id);
    setKey(crypto.randomUUID());
    write("");
  }
  const team = row?.subjectType === "HERO" ? "/heroes" : "/employees";
  return (
    <div className={css.space}>
      <Heading
        title="Staff advances"
        sub={demoLabel}
        add="New request"
        onAdd={can("advances.request") ? () => show(0) : undefined}
      />
      {list.data && (
        <Metrics
          values={[
            ["Requests", rows.length],
            ["Awaiting review", rows.filter((a) => a.status === "REQUESTED").length],
            ["Approved", rows.filter((a) => a.status === "APPROVED").length],
            ["Outstanding", currency(rows.reduce((s, a) => s + a.outstanding, 0))],
          ]}
        />
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <Find f={f} hint="Request, recipient or reason" />
          <select aria-label="Recipient type" {...bind("type")}>
            <option value="">All recipients</option>
            <Options values={["EMPLOYEE", "HERO"]} />
          </select>
          <select aria-label="Status" {...bind("status")}>
            <option value="">All statuses</option>
            <Options values={["REQUESTED", "APPROVED", "REJECTED", "DISBURSED"]} />
          </select>
          <Dates f={f} />
          <button onClick={f.reset}>Clear filters</button>
        </div>
        <Grid
          rows={rows.slice((page - 1) * size, page * size)}
          total={rows.length}
          page={page}
          change={change}
          loading={list.isPending}
          error={list.error}
          retry={list.refetch}
          cols={[
            [
              "Request",
              (a) => (
                <>
                  <button className={css.link} onClick={() => show(a.id)}>
                    AD-{a.id}
                  </button>
                  <small>{dayLabel(a.events[0].at)}</small>
                </>
              ),
            ],
            [
              "Recipient",
              (a) => (
                <>
                  {a.name}
                  <small>
                    {label(a.subjectType)} · {a.hub}
                  </small>
                </>
              ),
            ],
            ["Reason", (a) => a.reason],
            ["Amount", (a) => currency(a.amountPaise)],
            ["Status", (a) => label(a.status)],
            ["Outstanding", (a) => currency(a.outstanding)],
          ]}
        />
      </div>
      <small>Outstanding includes simulated disbursements only. No automatic deductions or recoveries.</small>
      {id === 0 && (
        <Panel title="Request a demo advance" close={() => open(undefined)}>
          <form
            className={css.form}
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              save.mutate(() => requestAdvance({ ...data, subjectType: type }, key));
            }}
          >
            <label>
              Recipient type
              <select name="type" value={type} onChange={(e) => select(e.target.value)}>
                <Options values={["EMPLOYEE", "HERO"]} />
              </select>
            </label>
            <label>
              Recipient
              <select name="subjectId" key={type} required defaultValue="">
                <option value="">Choose a recipient</option>
                {list.data?.recipients
                  .filter((p) => p.type === type)
                  .map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name} · #{p.id}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Amount (₹)
              <input name="amount" type="number" min=".01" step=".01" required />
            </label>
            <label>
              Reason
              <textarea name="reason" required />
            </label>
            <ErrorText error={save.error} />
            <button disabled={save.isPending} className={css.primary}>
              Submit request
            </button>
          </form>
        </Panel>
      )}
      {row && (
        <Panel title={"Demo advance AD-" + row.id} close={() => open(undefined)}>
          <Heading title={currency(row.amountPaise)} sub={row.reason} />
          {canView(team) ? (
            <Link
              href={team === "/heroes" ? "/heroes?id=" + row.subjectId : "/hra/employees/" + row.subjectId}
            >
              {row.name} · {label(row.subjectType)}
            </Link>
          ) : (
            <p>{row.name}</p>
          )}
          <div className={css.section}>
            <h3>Request history</h3>
            {row.history.map((e) => (
              <div key={e.status} className={css.line}>
                <span>
                  {label(e.status)} · {e.name}
                  <small>{e.note}</small>
                </span>
                <small>{dayLabel(e.at)}</small>
              </div>
            ))}
          </div>
          <strong>Outstanding · {currency(row.outstanding)}</strong>
          {can("advances.review") && row.status === "REQUESTED" && (
            <div className={css.form}>
              <label>
                Review note
                <input
                  placeholder="Required to reject"
                  value={note}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <div className={css.actions}>
                <button
                  className={css.primary}
                  disabled={save.isPending}
                  onClick={() => save.mutate(() => decideAdvance(row.id, "APPROVED", note))}
                >
                  Approve
                </button>
                <button
                  disabled={!note.trim() || save.isPending}
                  onClick={() => save.mutate(() => decideAdvance(row.id, "REJECTED", note))}
                >
                  Reject
                </button>
              </div>
            </div>
          )}
          {can("advances.review") && row.status === "APPROVED" && (
            <button
              disabled={save.isPending}
              className={css.primary}
              onClick={() => save.mutate(() => decideAdvance(row.id, "DISBURSED", "Demo record only"))}
            >
              Record demo disbursement
            </button>
          )}
          <ErrorText error={save.error} />
          <small>{demoLabel}</small>
        </Panel>
      )}
    </div>
  );
}
