import { css, Search, useFilters } from "../operations/common";
export const rupees = (value: number) =>
  value.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
export const currency = (paise: number) => rupees(paise / 100);
export const demoLabel = "Demo transactions · Local records only. No money moves.";
export type Filters = ReturnType<typeof useFilters>;
export function Dates({ f, start = "from", end = "to" }: { f: Filters; start?: string; end?: string }) {
  return (
    <>
      <label>
        From
        <input type="date" {...f.bind(start)} />
      </label>
      <label>
        To
        <input type="date" {...f.bind(end)} />
      </label>
    </>
  );
}
export function Find({ f, hint }: { f: Filters; hint: string }) {
  return <Search value={f.filters.search ?? ""} onChange={(v) => f.update("search", v)} placeholder={hint} />;
}
export function Balance({ total, received }: { total: number; received: number }) {
  return (
    <div className={css.section}>
      <div className={css.line}>
        <span>Booking total</span>
        <strong>{currency(total)}</strong>
      </div>
      <div className={css.line}>
        <span>Paid</span>
        <strong>{currency(received)}</strong>
      </div>
      <div className={css.line}>
        <span>Outstanding</span>
        <strong>{currency(total - received)}</strong>
      </div>
    </div>
  );
}
