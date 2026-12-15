import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { browser, monitor, previewOrigin } from "./network.mjs";
import "./deny-egress.cjs";
import net from "node:net";
import dns from "node:dns";

const build = readFileSync(".next/BUILD_ID", "utf8").trim();
const origin = previewOrigin();
const out = "test-results";
const evidence = { build, origin };
const guard = /ServeFlow demo blocked/;
assert.ok(net.Socket.prototype[Symbol.for("serveflow.demo.node-guard")]);
// Exercise the bundled policy with a reserved name. Expected denials get
// their own log, separate from the server's unexpected-egress log.
const original = process.env.DEMO_EGRESS_LOG;
mkdirSync("test-results", { recursive: true });
mkdirSync(out + "/screens", { recursive: true });
process.env.DEMO_EGRESS_LOG = "test-results/negative.log";
const target = "blocked.invalid";
assert.throws(() => net.connect({ host: target, port: 443 }), guard);
assert.throws(() => dns.lookup(target, () => {}), guard);
await assert.rejects(fetch("https://" + target), (e) => guard.test(e.cause?.message));
if (original) process.env.DEMO_EGRESS_LOG = original;
else delete process.env.DEMO_EGRESS_LOG;
evidence.nodeDenied = ["TCP", "DNS", "fetch"];
const b = await browser();
const profiles = [];
async function open() {
  const w = await monitor(b, origin);
  profiles.push(w);
  const p = await w.context.newPage();
  p.setDefaultTimeout(10000);
  await p.goto(origin + "/login");
  return p;
}
const signIn = async (p) => {
  await p.locator("#profile").selectOption("1");
  await p.getByRole("button", { name: "Open dashboard" }).click();
  await p.getByText("Operations overview", { exact: true }).waitFor();
};
try {
  const p = await open();
  await signIn(p);
  await p.goto(origin + "/customers");
  await p.getByRole("button", { name: /New customer/ }).click();
  const submit = p.getByRole("button", { name: "Create customer" });
  for (const [name, value] of Object.entries({
    name: "आशा जोशी",
    phone: "0009977123",
    address: "8, पीपल गली, पटना 800001",
  }))
    await p.locator('[name="' + name + '"]').fill(value);
  await p.locator('[name="hub"]').selectOption("1");
  await submit.click();
  await p.getByRole("dialog").getByRole("link", { name: "Book service" }).waitFor();
  await p.goto(origin + "/customers");
  await p.getByRole("searchbox").fill("0009977123");
  await p.locator("tbody").getByText("आशा जोशी").waitFor();
  const q = await open();
  await signIn(q);
  await q.goto(origin + "/customers");
  await q.getByRole("searchbox").fill("0009977123");
  await q.getByText(/No matching records/).waitFor();
  evidence.independentProfiles = "User A retained a new customer after navigation. User B had no match.";
  await q.close();
  await p.goto(origin + "/reports/customers");
  await p.getByRole("searchbox").fill("0009977123");
  await p
    .locator("tbody")
    .getByText(/आशा जोशी/)
    .waitFor();
  const download = p.waitForEvent("download");
  await p.getByText("Export CSV", { exact: true }).click();
  const csv = readFileSync(await (await download).path(), "utf8");
  assert.ok(csv.startsWith("\uFEFFDate,Record,Hub,Group,Status"));
  assert.equal(csv.trim().split("\r\n").length, 2);
  assert.match(csv, /आशा जोशी/);
  writeFileSync(out + "/customer.csv", csv);
  await p.goto(origin + "/invoices");
  await p.locator("tbody button").first().click();
  await p.getByRole("button", { name: "Print invoice" }).waitFor();
  await p.waitForTimeout(450);
  await p.pdf({
    path: out + "/print.pdf",
    format: "A4",
    margin: { top: "14mm", left: "14mm", right: "14mm", bottom: "14mm" },
  });
  const text = execFileSync("pdftotext", [out + "/print.pdf", "-"], { encoding: "utf8" });
  assert.match(text, /ServeFlow.*Demo invoice/);
  assert.match(text, /Demo transactions/);
  assert.doesNotMatch(text, /Download PDF|Clear filters|My Attendance/);
  evidence.documents = "CSV BOM, CRLF, one matching Hindi customer and isolated A4 invoice print";
  await p.setViewportSize({ width: 360, height: 740 });
  await p.waitForTimeout(300);
  await p.screenshot({ path: out + "/screens/invoice-dialog.png" });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").waitFor({ state: "hidden" });
  const broken = await open();
  await broken.evaluate(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await broken.getByRole("button", { name: "Open dashboard" }).click();
  evidence.storageUnavailable = await broken.getByRole("alert").first().innerText();
  assert.ok(evidence.storageUnavailable.length > 0);
  for (const w of profiles) {
    assert.deepEqual(w.blocked, []);
    assert.deepEqual(w.errors, []);
  }
  evidence.localRequests = profiles.reduce((n, w) => n + w.requests.length, 0);
  // Fresh context without Playwright's WebSocket shim. A different loopback
  // port makes WS cross-origin without any possibility of reaching a remote host.
  const c = await b.newContext({ serviceWorkers: "block" });
  const escaped = [];
  await c.route("**/*", (r) => {
    const url = new URL(r.request().url());
    if (url.origin !== origin || /^\/(api|socket\.io)\b/.test(url.pathname)) {
      escaped.push(url.origin);
      return r.abort();
    }
    return r.continue();
  });
  const page = await c.newPage();
  await page.goto(origin + "/login");
  const probes = await page.evaluate(async () => {
    const blocked = [];
    addEventListener("securitypolicyviolation", (e) => blocked.push([e.effectiveDirective, e.blockedURI]));
    const host = "https://blocked.invalid/";
    void fetch(host + "fetch").catch(() => {});
    const xhr = new XMLHttpRequest();
    xhr.open("GET", host + "xhr");
    xhr.send();
    const ws = new WebSocket("ws://127.0.0.1:39118/probe");
    const source = new EventSource(host + "sse");
    navigator.sendBeacon(host + "beacon", "demo");
    const image = new Image();
    image.src = host + "image.png";
    await new Promise((r) => setTimeout(r, 750));
    source.close();
    ws.close();
    return blocked;
  });
  assert.deepEqual(escaped, []);
  assert.equal(probes.filter(([d]) => d === "connect-src").length, 5, JSON.stringify(probes));
  assert.equal(probes.filter(([d]) => d === "img-src").length, 1);
  evidence.cspProbes = probes;
  evidence.unexpected = escaped;
  writeFileSync(out + "/boundaries.json", JSON.stringify(evidence, null, 2) + "\n");
  console.log("PASS", evidence);
} finally {
  await b.close();
}
