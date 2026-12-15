import assert from "node:assert/strict";
import test from "node:test";
import { LEAD_SOURCES, LEAD_SOURCE_COLOR, LEAD_SOURCE_LABEL, OFFICE_SOURCE_OPTIONS, isLeadSource } from "./lead-source.ts";

test("every source has a label and a colour entry, and the office can pick each one", () => {
  for (const source of LEAD_SOURCES) {
    assert.ok(LEAD_SOURCE_LABEL[source]);
    assert.ok(source in LEAD_SOURCE_COLOR);
  }
  assert.deepEqual(OFFICE_SOURCE_OPTIONS.map((o) => o.value).sort(), [...LEAD_SOURCES].sort());
});

test("a value from the server is only a source if it is one", () => {
  assert.equal(isLeadSource("INSTAGRAM"), true);
  assert.equal(isLeadSource("instagram"), false);
  assert.equal(isLeadSource(null), false);
});
