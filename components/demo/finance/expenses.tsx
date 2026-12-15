"use client";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccess } from "@/features/access/hooks/use-access";
import { listEmployeeCities } from "@/features/employees/services/employees-service";
import {
  listExpenses,
  createExpense,
  getBookingOptions,
  approveExpense,
  rejectExpense,
  cancelExpenseAtVersion,
  type Expense,
  type ExpenseList,
} from "@/features/expenses/services/expenses-service";
import { categories } from "@/services/demo/expenses";
import { indiaDay } from "@/services/demo/seed";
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
import { rupees, Dates, Find, currency, demoLabel } from "./common";
import { changeClaim } from "./api";
type Row = Expense & { version: number; paymentStatus: string; payment?: { at: string } };
type Report = Omit<ExpenseList, "items"> & {
  items: Row[];
  unpaid: number;
  byCategory: { label: string; approved: number; pending: number }[];
};
export function ExpensesView() {
  const { can, me, canView } = useAccess();
  const f = useFilters(),
    { filters, page, change, bind } = f;
  const [id, open] = useState<number>();
  const [editing, edit] = useState(false);
  const [reason, setReason] = useState("");
  const list = useQuery({
    queryKey: ["finance", "expenses", filters, page],
    queryFn: () => listExpenses({ ...filters, page, limit: size }),
  });
  const report = list.data as Report | undefined;
  const e = report?.items.find((e) => e.id === id);
  const save = useSave(() => open(undefined));
  function show(id: number) {
    save.reset();
    edit(!id);
    open(id);
    setReason("");
  }
  const review = can("expenses.review");
  return (
    <div className={css.space}>
      <Heading title="Expenses" sub={demoLabel} add="New expense" onAdd={() => show(0)} />
      {report && (
        <>
          <Metrics
            values={[
              ["Claims", report.total],
              ["Pending review", rupees(report.totals.PENDING.amount)],
              ["Approved", rupees(report.totals.APPROVED.amount)],
              ["Unpaid approved", currency(report.unpaid)],
            ]}
          />
          {report.byCategory.length > 0 && (
            <section className={css.section}>
              <h3>Category summary</h3>
              <div className={css.line}>
                {report.byCategory.map((c) => (
                  <div key={c.label}>
                    {c.label}
                    <small>
                      {rupees(c.approved)} approved · {rupees(c.pending)} pending
                    </small>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      <div className={css.box}>
        <div className={css.tools}>
          <Find f={f} hint="Claim, staff, city or note" />
          <select aria-label="Category" {...bind("category")}>
            <option value="">All categories</option>
            <Options values={categories} />
          </select>
          <select aria-label="Status" {...bind("status")}>
            <option value="">All statuses</option>
            <Options values={["PENDING", "APPROVED", "REJECTED", "CANCELLED"]} />
          </select>
          <select aria-label="Payment" {...bind("paymentStatus")}>
            <option value="">All payments</option>
            <Options values={["PAID", "UNPAID", "NOT_DUE"]} />
          </select>
          <Dates f={f} />
          <button onClick={f.reset}>Clear filters</button>
        </div>
        <Grid
          rows={report?.items ?? []}
          total={report?.total ?? 0}
          page={page}
          change={change}
          loading={list.isPending}
          error={list.error}
          retry={list.refetch}
          cols={[
            [
              "Claim",
              (e) => (
                <>
                  <button className={css.link} onClick={() => show(e.id)}>
                    EX-{e.id}
                  </button>
                  <small>{dayLabel(e.expenseDate)}</small>
                </>
              ),
            ],
            [
              "Employee",
              (e) => (
                <>
                  {e.user.name}
                  <small>{e.city.name}</small>
                </>
              ),
            ],
            ["Category", (e) => e.category],
            ["Amount", (e) => rupees(e.amount)],
            ["Status", (e) => label(e.status)],
            ["Payment", (e) => label(e.paymentStatus)],
          ]}
        />
      </div>
      {id !== undefined && (
        <Panel title={id ? "Demo claim EX-" + id : "New demo expense"} close={() => open(undefined)}>
          {editing ? (
            <ExpenseForm
              row={e}
              close={() => {
                f.reset();
                open(undefined);
              }}
            />
          ) : (
            e && (
              <>
                <Heading
                  title={rupees(e.amount)}
                  sub={e.category + " · " + dayLabel(e.expenseDate) + " · " + e.city.name}
                />
                {canView("/employees") ? (
                  <Link href={"/hra/employees/" + e.user.id}>{e.user.name}</Link>
                ) : (
                  <p>{e.user.name}</p>
                )}
                {e.booking && <Link href={"/bookings?id=" + e.booking.id}>{e.booking.bookingNo}</Link>}
                <p>{e.note || "No note"}</p>
                <div className={css.section}>
                  <h3>
                    {label(e.status)} · {label(e.paymentStatus)}
                  </h3>
                  {e.reviewedBy && (
                    <p>
                      {e.reviewedBy.name} · {dayLabel(e.reviewedAt)}
                    </p>
                  )}
                  {e.reviewNote && <p>{e.reviewNote}</p>}
                  {e.payment && <small>Demo payment recorded {dayLabel(e.payment.at)}</small>}
                </div>
                {e.status === "PENDING" && (
                  <>
                    <div className={css.actions}>
                      {(review || e.user.id === me?.userId) && (
                        <button onClick={() => edit(true)}>Edit expense</button>
                      )}
                      {e.user.id === me?.userId && (
                        <button
                          disabled={save.isPending}
                          onClick={() => save.mutate(() => cancelExpenseAtVersion(id, e.version))}
                        >
                          Cancel claim
                        </button>
                      )}
                    </div>
                    {review && (
                      <div className={css.form}>
                        <label>
                          Review note
                          <input
                            value={reason}
                            onChange={(v) => setReason(v.target.value)}
                            placeholder="Required to reject"
                          />
                        </label>
                        <div className={css.actions}>
                          <button
                            className={css.primary}
                            disabled={save.isPending}
                            onClick={() => save.mutate(() => approveExpense(id, reason, e.version))}
                          >
                            Approve
                          </button>
                          <button
                            disabled={!reason.trim() || save.isPending}
                            onClick={() => save.mutate(() => rejectExpense(id, reason, e.version))}
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
                {review && e.paymentStatus === "UNPAID" && (
                  <button
                    disabled={save.isPending}
                    className={css.primary}
                    onClick={() => save.mutate(() => changeClaim(id, "paid", { version: e.version }))}
                  >
                    Mark paid in demo
                  </button>
                )}
                <ErrorText error={save.error} />
              </>
            )
          )}
          <small>{demoLabel}</small>
        </Panel>
      )}
    </div>
  );
}
function ExpenseForm({ row, close }: { row?: Row; close: () => void }) {
  const cities = useQuery({ queryKey: ["finance", "cities"], queryFn: listEmployeeCities });
  const [city, setCity] = useState(row?.city.id);
  const cityId = city ?? cities.data?.[0]?.id;
  const bookings = useQuery({
    queryKey: ["finance", "options", cityId],
    queryFn: () => getBookingOptions({ cityId: cityId! }),
    enabled: !!cityId,
  });
  const save = useSave(close);
  return (
    <form
      className={css.form}
      onSubmit={(event) => {
        event.preventDefault();
        const f = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
        const payload = {
          expenseDate: f.date,
          cityId: cityId!,
          category: f.category,
          amount: Number(f.amount),
          note: f.note,
          bookingId: Number(f.booking) || null,
        };
        save.mutate(async () => {
          if (row) await changeClaim(row.id, "edit", { ...payload, version: row.version });
          else await createExpense(payload);
        });
      }}
    >
      <label>
        Date
        <input
          type="date"
          name="date"
          max={indiaDay()}
          defaultValue={row?.expenseDate ?? indiaDay()}
          required
        />
      </label>
      <label>
        City
        <select name="city" value={cityId ?? ""} required onChange={(e) => setCity(Number(e.target.value))}>
          {cities.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Category
        <select name="category" defaultValue={row?.category}>
          <Options values={categories} />
        </select>
      </label>
      <label>
        Amount (₹)
        <input type="number" min="0.01" step=".01" required name="amount" defaultValue={row?.amount} />
      </label>
      <label>
        Booking (optional)
        <select
          name="booking"
          key={String(cityId) + bookings.isSuccess}
          defaultValue={row?.booking?.id ?? ""}
        >
          <option value="">No booking</option>
          {bookings.data?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.bookingNo} · {b.customerName}
            </option>
          ))}
        </select>
      </label>
      <label>
        Note
        <textarea name="note" defaultValue={row?.note ?? ""} />
      </label>
      <ErrorText error={save.error || cities.error || bookings.error} />
      <button className={css.primary} disabled={!bookings.isSuccess || save.isPending}>
        {row ? "Save changes" : "Submit claim"}
      </button>
    </form>
  );
}
