import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays, daysInRange, defaultFilters, filtersFromParams, filtersToQuery, filtersToSearch, istDayKey, isDayKey, sameFilters,
} from "./filters.ts";

const NOW = new Date("2026-10-15T20:00:00.000Z"); // 01:30 on the 16th in India

test("today is the India day, not the UTC day", () => {
  assert.equal(istDayKey(NOW), "2026-10-16");
  assert.equal(istDayKey(new Date("2026-10-15T10:00:00.000Z")), "2026-10-15");
});

test("the default is the last seven days, today included", () => {
  const filters = defaultFilters(NOW);
  assert.equal(filters.to, "2026-10-16");
  assert.equal(filters.from, "2026-10-10");
  assert.equal(daysInRange(filters.from, filters.to), 7);
  assert.deepEqual([filters.platform, filters.appVersion, filters.userType, filters.authState], [null, null, null, null]);
});

test("filters become the API's query: dates always, the rest only when set", () => {
  assert.deepEqual(filtersToQuery(defaultFilters(NOW)), { from: "2026-10-10", to: "2026-10-16" });
  assert.deepEqual(
    filtersToQuery({ ...defaultFilters(NOW), platform: "ANDROID", appVersion: "1.1.13", userType: "new", authState: "logged_in" }),
    { from: "2026-10-10", to: "2026-10-16", platform: "ANDROID", appVersion: "1.1.13", userType: "new", authState: "logged_in" },
  );
});

test("filters survive a round trip through a URL", () => {
  const original = { from: "2026-09-01", to: "2026-09-30", platform: "WEB", appVersion: "1.1.12", userType: "returning", authState: "anonymous" };
  const search = filtersToSearch(original, { customer: "42" });
  const params = new URLSearchParams(search);
  assert.equal(params.get("customer"), "42");
  assert.ok(sameFilters(filtersFromParams(params, NOW), original));
});

test("a hand-edited link opens with defaults for what is wrong, never an error", () => {
  const base = defaultFilters(NOW);
  const bad = (query) => filtersFromParams(new URLSearchParams(query), NOW);
  assert.ok(sameFilters(bad(""), base));
  assert.ok(sameFilters(bad("from=nope&to=2026-10-01"), base));
  assert.ok(sameFilters(bad("from=2026-10-20&to=2026-10-01"), base), "from after to");
  assert.ok(sameFilters(bad("from=2026-02-30&to=2026-03-02"), base), "a date that does not exist");
  assert.equal(bad("platform=desktop").platform, null);
  assert.equal(bad("platform=android").platform, "ANDROID");
  assert.equal(bad("userType=old").userType, null);
  assert.equal(bad("authState=maybe").authState, null);
  assert.equal(bad(`appVersion=${"x".repeat(30)}`).appVersion, null);
});

test("a range longer than the API allows is cut to its newest 366 days", () => {
  const filters = filtersFromParams(new URLSearchParams("from=2020-01-01&to=2026-10-01"), NOW);
  assert.equal(filters.to, "2026-10-01");
  assert.equal(daysInRange(filters.from, filters.to), 366);
});

test("day arithmetic crosses months and years", () => {
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(isDayKey("2026-02-30"), false);
  assert.equal(isDayKey("2026-10-15"), true);
});
