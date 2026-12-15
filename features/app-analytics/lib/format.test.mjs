import assert from "node:assert/strict";
import test from "node:test";
import {
  DASH, formatClock, formatDayLabel, formatDateTimeIst, formatDecimal, formatDuration, formatNumber, formatPercent, formatTimeIst, percentChange,
} from "./format.ts";

test("a duration is 1m 23s or 2h 5m, and never NaN", () => {
  assert.equal(formatDuration(83_000), "1m 23s");
  assert.equal(formatDuration(45_000), "45s");
  assert.equal(formatDuration(60_000), "1m");
  assert.equal(formatDuration(7_500_000), "2h 5m");
  assert.equal(formatDuration(7_200_000), "2h");
  assert.equal(formatDuration(0), "0s");
  assert.equal(formatDuration(400), "<1s");
  assert.equal(formatDuration(null), DASH);
  assert.equal(formatDuration(undefined), DASH);
  assert.equal(formatDuration(Number.NaN), DASH);
  assert.equal(formatDuration(-5), DASH);
});

test("a huge duration is a phone left on, not a figure to read", () => {
  assert.equal(formatDuration(24 * 3_600_000), "24h+");
  assert.equal(formatDuration(9e15), "24h+");
  assert.equal(formatClock(9e15), ">24h");
});

test("the clock form lines up in a column: m:ss, then h:mm:ss", () => {
  assert.equal(formatClock(0), "0:00");
  assert.equal(formatClock(5_000), "0:05");
  assert.equal(formatClock(83_000), "1:23");
  assert.equal(formatClock(3_725_000), "1:02:05");
  assert.equal(formatClock(null), DASH);
  assert.equal(formatClock(Number.POSITIVE_INFINITY), DASH);
});

test("a percentage guards zero, null and NaN", () => {
  assert.equal(formatPercent(0.2261), "22.6%");
  assert.equal(formatPercent(0), "0%");
  assert.equal(formatPercent(1), "100%");
  assert.equal(formatPercent(null), DASH);
  assert.equal(formatPercent(Number.NaN), DASH);
  assert.equal(formatPercent(0.5, 0), "50%");
});

test("numbers are grouped the Indian way and guarded", () => {
  assert.equal(formatNumber(1234567), "12,34,567");
  assert.equal(formatNumber(0), "0");
  assert.equal(formatNumber(null), DASH);
  assert.equal(formatDecimal(5.84), "5.8");
  assert.equal(formatDecimal(5), "5");
  assert.equal(formatDecimal(undefined), DASH);
});

test("the change from the previous period is null when there is nothing to compare", () => {
  assert.equal(percentChange(110, 100), 10);
  assert.equal(percentChange(50, 100), -50);
  assert.equal(percentChange(0, 0), 0);
  assert.equal(percentChange(5, 0), null);
  assert.equal(percentChange(null, 5), null);
  assert.equal(percentChange(5, undefined), null);
});

test("times are India time", () => {
  // 09:11:03 UTC is 14:41:03 in India.
  assert.equal(formatTimeIst("2026-10-15T09:11:03.000Z"), "14:41:03");
  assert.match(formatDateTimeIst("2026-10-15T09:11:03.000Z"), /15 Oct.*14:41:03/);
  assert.equal(formatTimeIst("not a date"), DASH);
  assert.equal(formatDateTimeIst(null), DASH);
  assert.equal(formatDayLabel("2026-10-15"), "15 Oct");
  assert.equal(formatDayLabel("nope"), DASH);
});
