import assert from "node:assert/strict";
import test from "node:test";
import { drilldownFor } from "./drilldown.ts";

const filters = { from: "2026-10-09", to: "2026-10-15", platform: "ANDROID", appVersion: null, userType: null, authState: null };

test("the three user counts open a list of users: the range, the last 7 days and the last 30 days", () => {
  const dau = drilldownFor("dau", filters);
  assert.equal(dau.kind, "users");
  assert.equal(dau.filters.from, "2026-10-09");

  const wau = drilldownFor("wau", filters);
  assert.equal(wau.kind, "users");
  assert.deepEqual([wau.filters.from, wau.filters.to], ["2026-10-09", "2026-10-15"], "7 days up to the end date");

  const mau = drilldownFor("mau", filters);
  assert.deepEqual([mau.filters.from, mau.filters.to], ["2026-09-16", "2026-10-15"], "30 days up to the end date");
  assert.equal(mau.filters.platform, "ANDROID", "the other filters stay");
});

test("the session cards open sessions, sorted and filtered the way their number is worked out", () => {
  const pick = (key) => {
    const d = drilldownFor(key, filters);
    assert.equal(d.kind, "sessions");
    return [d.outcome, d.sort];
  };
  assert.deepEqual(pick("sessions"), [null, "startedAt"]);
  assert.deepEqual(pick("avgSessionMs"), [null, "durationMs"]);
  assert.deepEqual(pick("screensPerSession"), [null, "screensCount"]);
  assert.deepEqual(pick("bookingConversionRate"), ["booked", "startedAt"]);
  assert.deepEqual(pick("checkoutAbandonmentRate"), ["checkout_abandoned", "startedAt"]);
  assert.deepEqual(pick("paymentFailureRate"), ["reached_payment_not_booked", "startedAt"]);
});

test("every card has a title and a note", () => {
  for (const key of ["dau", "wau", "mau", "sessions", "avgSessionMs", "screensPerSession", "bookingConversionRate", "checkoutAbandonmentRate", "paymentFailureRate"]) {
    const d = drilldownFor(key, filters);
    assert.ok(d.title && d.note, key);
  }
});
