"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import {
  applyMyLeave,
  cancelMyLeave,
  getMyLeaveBalances,
  listMyLeaves,
  listLeaves,
  reviewLeave,
  type Leave,
} from "@/features/hra/services/hra-service";
import { indiaDay, shift } from "@/services/demo/seed";
import {
  css,
  Heading,
  Grid,
  Panel,
  ErrorText,
  useFilters,
  useSave,
  size,
  dayLabel,
} from "../operations/common";
import { Options, label, StaffPicker } from "./shared";

export function LeaveDesk({ mine = false }: { mine?: boolean }) {
  const { page, change, filters, bind } = useFilters();
  const { can, me } = useAccess();
  const [form, setForm] = useState<Leave | "new">();
  const save = useSave(() => setForm(undefined));
  const report = useQuery({
    queryKey: ["workforce", "requests", mine, filters, page],
    queryFn: async () => {
      if (!mine) return listLeaves({ ...filters, page, limit: size });
      const list = (await listMyLeaves()).filter((l) => !filters.status || filters.status === l.status);
      return { leaves: list.slice((page - 1) * size, page * size), total: list.length };
    },
  });
  const balances = useQuery({
    queryKey: ["workforce", "balances"],
    queryFn: () => getMyLeaveBalances(),
    enabled: mine,
  });
  const tomorrow = shift(indiaDay(), 1);
  return (
    <>
      <Heading
        title={mine ? "My leave" : "Leave requests"}
        sub={
          mine
            ? "Full days only · Annual balances use fictional allocations"
            : "Review staff requests across your assigned hubs"
        }
        add="Request leave"
        onAdd={
          mine
            ? () => {
                save.reset();
                setForm("new");
              }
            : undefined
        }
      />
      {mine && (
        <div className={css.section}>
          <div className={css.line}>
            {balances.data?.map((b) => (
              <span key={b.type}>
                {label(b.type)}{" "}
                <strong>
                  {b.allotted - b.used} / {b.allotted}
                </strong>{" "}
                left
              </span>
            ))}
          </div>
          <ErrorText error={balances.error} />
        </div>
      )}
      <div className={css.box}>
        <div className={css.tools}>
          {!mine && <StaffPicker {...bind("userId")} />}
          <select aria-label="Request status" {...bind("status")}>
            <option value="">All requests</option>
            <Options values={["PENDING", "APPROVED", "REJECTED", "CANCELLED"]} />
          </select>
        </div>
        <Grid
          rows={report.data?.leaves ?? []}
          total={report.data?.total ?? 0}
          page={page}
          change={change}
          loading={report.isPending}
          error={report.error}
          retry={report.refetch}
          cols={[
            ["Employee", (l) => l.user?.name],
            [
              "Dates",
              (l) => dayLabel(l.fromDate) + (l.toDate === l.fromDate ? "" : " – " + dayLabel(l.toDate)),
            ],
            [
              "Leave",
              (l) => (
                <>
                  {label(l.type)}
                  <small>{l.reason}</small>
                </>
              ),
            ],
            [
              "Status",
              (l) => (
                <>
                  {label(l.status)}
                  <small>{l.reviewNote}</small>
                </>
              ),
            ],
            [
              "Action",
              (l) =>
                l.status === "PENDING" ? (
                  mine ? (
                    <button
                      className={css.link}
                      disabled={save.isPending}
                      onClick={() => save.mutate(() => cancelMyLeave(l.id))}
                    >
                      Cancel request
                    </button>
                  ) : can("leave.review") && me?.userId !== l.userId ? (
                    <button
                      className={css.link}
                      onClick={() => {
                        save.reset();
                        setForm(l);
                      }}
                    >
                      Review
                    </button>
                  ) : (
                    "—"
                  )
                ) : (
                  (l.reviewedBy?.name ?? "—")
                ),
            ],
          ]}
        />
      </div>
      {!form && <ErrorText error={save.error} />}
      {form && (
        <Panel title={form === "new" ? "Request leave" : "Review request"} close={() => setForm(undefined)}>
          <form
            className={css.form}
            onSubmit={(event) => {
              event.preventDefault();
              const f = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
              save.mutate(() =>
                form === "new"
                  ? applyMyLeave({
                      type: f.type as Leave["type"],
                      reason: f.reason,
                      fromDate: f.fromDate,
                      toDate: f.toDate,
                    })
                  : reviewLeave(form.id, f.decision as "APPROVED" | "REJECTED", f.note),
              );
            }}
          >
            {form === "new" ? (
              <>
                <label>
                  Leave type
                  <select name="type">
                    <Options values={["CASUAL", "SICK", "PAID", "UNPAID"]} />
                  </select>
                </label>
                <label>
                  From
                  <input type="date" required name="fromDate" defaultValue={tomorrow} />
                </label>
                <label>
                  To
                  <input type="date" required name="toDate" defaultValue={tomorrow} />
                </label>
                <label>
                  Reason
                  <textarea name="reason" required />
                </label>
              </>
            ) : (
              <>
                <p>
                  {form.user?.name} · {label(form.type)}
                  <small>
                    {dayLabel(form.fromDate)} – {dayLabel(form.toDate)}
                  </small>
                </p>
                <p>{form.reason}</p>
                <label>
                  Decision
                  <select name="decision" required defaultValue="">
                    <option value="">Select decision</option>
                    <option value="APPROVED">Approve</option>
                    <option value="REJECTED">Reject</option>
                  </select>
                </label>
                <label>
                  Review note
                  <textarea name="note" />
                </label>
              </>
            )}
            <ErrorText error={save.error} />
            <button disabled={save.isPending} className={css.primary}>
              {form === "new" ? "Submit request" : "Save decision"}
            </button>
          </form>
        </Panel>
      )}
    </>
  );
}
