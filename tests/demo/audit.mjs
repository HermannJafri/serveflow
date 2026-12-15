import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const read = name => fs.readFileSync("tests/demo/fixtures/" + name + ".csv", "utf8").trim().split(/\r?\n/).slice(1)
  .map(line => [...line.matchAll(/"((?:""|[^"])*)"(?:,|$)/g)].map(m => m[1].replaceAll('""', '"')));
const direct = read("api-calls");
const helpers = read("indirect-calls");
assert.equal(direct.length, 530);
assert.equal(helpers.length, 22);

const roots = ["app", "components", "features", "hooks", "lib", "services", "stores", "types", "constants"];
const files = roots.flatMap(root => fs.readdirSync(root, {recursive: true}).filter(f => /\.tsx?$/.test(f)).map(f => root + "/" + f));
const observed = [], raw = [], demo = [];
for (const f of files) {
  const code = fs.readFileSync(f, "utf8");
  const sf = ts.createSourceFile(f, code, ts.ScriptTarget.Latest, true);
  assert.doesNotMatch(code, /from ["'][^"']*backend-(client|socket)|NEXT_PUBLIC_(?:API|SOCKET|GOOGLE)|useJsApiLoader|new (?:WebSocket|EventSource|XMLHttpRequest)\(|\.sendBeacon\(/, f);
  assert.doesNotMatch(code, /from ["']socket.io-client/);
  function visit(n) {
    if (ts.isCallExpression(n)) {
      const call = n.expression.getText(sf).replace(/\s+/g, "");
      if (call === "fetch") raw.push([f, n.arguments[0].getText(sf)]);
      if (call.startsWith("axios.") && f !== "services/api/client.ts") assert.fail(f);
      if (/^apiClient\.(get|post|put|patch|delete)$/.test(call)) {
        assert.ok(code.includes('from "@/services/api/client"'), f);
        (f.startsWith("components/demo/") ? demo : observed).push([f, call.split(".")[1].toUpperCase(), n.arguments[0].getText(sf)]);
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(sf);
}
assert.deepEqual(demo.sort(), [
  ["components/demo/desk/api.ts","PUT",'"/geography/hubs/" + id'],
  ["components/demo/desk/api.ts","POST",'"/" + url'],
  ["components/demo/desk/api.ts","GET",'"/" + url'],
  ["components/demo/finance/api.ts","GET",'"/demo/staff-advances"'],
  ["components/demo/finance/api.ts","POST",'"/demo/staff-advances"'],
  ["components/demo/finance/api.ts","PATCH",'"/demo/staff-advances/" + id'],
  ["components/demo/finance/api.ts","PATCH",'"/demo/expenses/" + id + "/" + action'],
  ["components/demo/finance/api.ts","POST",'"/demo/cash/" + id + "/" + action'],
  ["components/demo/finance/api.ts","GET",'"/demo/payments"'],
  ["components/demo/finance/api.ts","POST",'"/demo/payments/" + id + "/settle"'],
  ["components/demo/entry.tsx", "POST", 'pending ? "/demo/complete-setup" : "/auth/dashboard/login"'],
  ["components/demo/operations/people.tsx", "GET", '"/heroes/" + id'],
  ["components/demo/operations/people.tsx", "PATCH", '"/demo/heroes/" + id + "/duty"'],
].sort());
assert.deepEqual(raw.sort(), ["auth/components/login-view", "hra/components/auto-checkin", "hra/components/punch-out-modal"]
  .map(f => ["features/" + f + ".tsx", "photoDataUrl"]));
assert.deepEqual(observed.sort(), direct.map(([,method,url,file]) =>
  [file, method, url.includes("apiBaseUrl") ? '"/settings/upload-media"' : url]).sort());
console.log(`Audit matched 530 original call sites plus 22 helper invocations and ${demo.length} demo-only call sites. Three dormant camera conversions.`);
export const probes = [...direct, ...helpers].map(([mod, method, expression]) => {
  const expanded = expression === "url" ? helpers.find(r => r[0] === mod && r[1] === method)[2] : expression;
  const url = expanded.replaceAll("${subjectType}", "EMPLOYEE").replace(/[`'"]/g, "").replace(/[$]\{apiBaseUrl\}/g, "").replace(/[$]\{[^}]*\}/g, "1");
  assert.match(url, /^\//);
  return { method, url };
});

export function writeCoverage(file, statuses) {
  const lines = [["Inventory","Source","Phase A line","Method","Probe path","Local status"]];
  for (const [index,row] of [...direct,...helpers].entries()) {
    lines.push([index < direct.length ? "direct" : "helper", row[3], row[4], row[1], probes[index].url, statuses[index]]);
  }
  fs.writeFileSync(file, lines.map(line => line.map(v => '"' + String(v).replaceAll('"','""') + '"').join(",")).join("\n") + "\n");
}
