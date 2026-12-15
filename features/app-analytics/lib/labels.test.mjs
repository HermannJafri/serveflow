import assert from "node:assert/strict";
import test from "node:test";
import { categoryKeyLabel, eventLabel, exitTypeLabel, funnelStepLabel, humanize, reasonLabel, screenLabel } from "./labels.ts";
import { bucketLabel } from "./format.ts";
import { propertiesSummary, timePerScreen } from "./session-timeline.ts";

test("a known screen has its friendly name", () => {
  assert.equal(screenLabel("checkout"), "Checkout");
  assert.equal(screenLabel("service_variant_picker"), "Add to cart sheet");
  assert.equal(screenLabel("payment_gateway"), "Payment gateway");
});

test("an unknown screen falls back to its id made readable, and nothing is ever blank", () => {
  assert.equal(screenLabel("loyalty_rewards"), "Loyalty rewards");
  assert.equal(screenLabel("x"), "X");
  assert.equal(screenLabel(""), "Unknown");
  assert.equal(screenLabel(null), "Unknown");
  assert.equal(screenLabel(undefined), "Unknown");
  assert.equal(screenLabel("___"), "Unknown");
});

test("funnel steps, exit types and categories have labels with a fallback", () => {
  assert.equal(funnelStepLabel("add_to_cart"), "Added to cart");
  assert.equal(funnelStepLabel("new_step"), "New step");
  assert.equal(exitTypeLabel("app_killed"), "App closed");
  assert.equal(exitTypeLabel(null), "—");
  assert.equal(exitTypeLabel("other"), "Other");
  assert.equal(categoryKeyLabel("0"), "No category");
  assert.equal(categoryKeyLabel("12"), "Category 12");
});

test("time per screen adds up the exits, longest first, and skips what has no time", () => {
  const rows = timePerScreen([
    { eventName: "screen_view", screenName: "home", durationMs: null },
    { eventName: "screen_exit", screenName: "home", durationMs: 10_000 },
    { eventName: "screen_exit", screenName: "checkout", durationMs: 60_000 },
    { eventName: "screen_exit", screenName: "home", durationMs: 5_000 },
    { eventName: "screen_exit", screenName: "splash", durationMs: null },
    { eventName: "screen_exit", screenName: null, durationMs: 9_000 },
    { eventName: "screen_exit", screenName: "bad", durationMs: -1 },
  ]);
  assert.deepEqual(rows, [
    { screen: "checkout", visits: 1, totalMs: 60_000 },
    { screen: "home", visits: 2, totalMs: 15_000 },
  ]);
});

test("an event's properties are summed up in a few words", () => {
  assert.equal(propertiesSummary(null), "");
  assert.equal(propertiesSummary({}), "");
  assert.equal(propertiesSummary({ serviceId: 12, price: 799, note: null }), "serviceId: 12, price: 799");
  assert.equal(propertiesSummary({ a: 1, b: 2, c: 3 }, 2), "a: 1, b: 2");
  assert.ok(propertiesSummary({ long: "x".repeat(100) }).endsWith("…"));
});

test("event names and reason codes are put in words, with a fallback for new ones", () => {
  assert.equal(eventLabel("add_to_cart"), "Add to cart");
  assert.equal(eventLabel("SCREEN_VIEW"), "Screen view");
  assert.equal(eventLabel(null), "Unknown");
  assert.equal(humanize("coupon_failed"), "Coupon failed");
  assert.equal(reasonLabel("MIN_CART"), "Cart below the minimum");
  assert.equal(reasonLabel("GATEWAY_FAILED"), "Gateway failed");
  assert.equal(reasonLabel("SOMETHING_NEW"), "Something new");
  assert.equal(reasonLabel(undefined), "Unknown");
});

test("a histogram bucket reads as a range", () => {
  assert.equal(bucketLabel(0, 500), "<0.5s");
  assert.equal(bucketLabel(500, 1000), "0.5–1s");
  assert.equal(bucketLabel(5000, 8000), "5–8s");
  assert.equal(bucketLabel(60_000, 90_000), "1–1.5m");
  assert.equal(bucketLabel(1_800_000, null), "30m+");
});
