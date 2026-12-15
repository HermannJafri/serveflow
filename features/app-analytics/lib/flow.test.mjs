import assert from "node:assert/strict";
import test from "node:test";
import { buildSankey } from "./flow.ts";

const link = (source, target, value, backCount = 0) => ({ source, target, value, backCount });

function hasCycle(data) {
  const out = new Map();
  for (const l of data.links) out.set(l.source, [...(out.get(l.source) ?? []), l.target]);
  const state = new Map();
  const visit = (node) => {
    if (state.get(node) === 1) return true;
    if (state.get(node) === 2) return false;
    state.set(node, 1);
    for (const next of out.get(node) ?? []) if (visit(next)) return true;
    state.set(node, 2);
    return false;
  };
  return data.nodes.some((_, i) => visit(i));
}

test("a flow with no loops is drawn as it is", () => {
  const data = buildSankey([link("home", "service", 10), link("service", "checkout", 4)]);
  assert.deepEqual(data.nodes.map((n) => n.name), ["home", "service", "checkout"]);
  assert.equal(data.links.length, 2);
  assert.equal(data.dropped.length, 0);
});

test("the way back is left out of the chart and kept in the list of dropped links", () => {
  const back = link("service", "home", 3, 3);
  const data = buildSankey([link("home", "service", 10), back, link("service", "checkout", 4)]);
  assert.equal(hasCycle(data), false);
  assert.deepEqual(data.dropped, [back]);
  assert.equal(data.links.length, 2);
});

test("of two links that would close a loop the heavier one stays", () => {
  const data = buildSankey([link("a", "b", 2), link("b", "a", 9)]);
  assert.deepEqual(data.links, [{ source: 0, target: 1, value: 9 }]);
  assert.deepEqual(data.nodes.map((n) => n.name), ["b", "a"]);
  assert.equal(data.dropped[0].source, "a");
});

test("a longer loop is broken too, and the result is always acyclic", () => {
  const data = buildSankey([link("a", "b", 5), link("b", "c", 6), link("c", "a", 4), link("c", "d", 1), link("d", "a", 7)]);
  assert.equal(hasCycle(data), false);
  assert.ok(data.dropped.length >= 1);
  assert.equal(data.links.length + data.dropped.length, 5);
});

test("a screen that links to itself, or a link of no weight, is not drawn", () => {
  const data = buildSankey([link("home", "home", 5), link("home", "x", 0), link("home", "y", Number.NaN), link("home", "z", 2)]);
  assert.deepEqual(data.nodes.map((n) => n.name), ["home", "z"]);
  assert.equal(data.links.length, 1);
});

test("only the heaviest links up to the limit are drawn", () => {
  const links = Array.from({ length: 10 }, (_, i) => link("home", `s${i}`, i + 1));
  const data = buildSankey(links, 3);
  assert.deepEqual(data.links.map((l) => l.value), [10, 9, 8]);
  assert.equal(data.dropped.length, 7);
});

test("nothing in, nothing out", () => {
  assert.deepEqual(buildSankey([]), { nodes: [], links: [], dropped: [] });
});
