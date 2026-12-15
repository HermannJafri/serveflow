import assert from "node:assert/strict";
import test from "node:test";
import { compareWithMeta, parseCount } from "./meta-check.ts";

test("a typed count is a whole number, with commas and spaces ignored", () => {
  assert.equal(parseCount("348"), 348);
  assert.equal(parseCount(" 1,234 "), 1234);
  assert.equal(parseCount(""), null);
  assert.equal(parseCount("12.5"), null);
  assert.equal(parseCount("-3"), null);
  assert.equal(parseCount("abc"), null);
});

test("Meta's number is compared with ours as a share and a gap", () => {
  assert.deepEqual(compareWithMeta(353, 348), { rate: 348 / 353, gap: 5, tone: "match" });
  assert.equal(compareWithMeta(122, 112).tone, "close");
  assert.equal(compareWithMeta(100, 70).tone, "off");
  assert.equal(compareWithMeta(100, 100).gap, 0);
  assert.equal(compareWithMeta(100, 120).gap, -20);
});

test("nothing is judged until both numbers are there", () => {
  assert.deepEqual(compareWithMeta(100, null), { rate: null, gap: null, tone: "none" });
  assert.deepEqual(compareWithMeta(0, 5), { rate: null, gap: -5, tone: "none" });
});
