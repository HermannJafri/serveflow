// Exercise a guarded production build on localhost with a fresh, isolated browser profile.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { browser, monitor, previewOrigin } from "./network.mjs";

const origin = previewOrigin();
const output = "test-results";
const build = readFileSync(".next/BUILD_ID", "utf8").trim();
const manifest = Object.values(JSON.parse(readFileSync(".next/app-path-routes-manifest.json", "utf8")));
const routes = readFileSync("tests/demo/fixtures/routes.csv", "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    const [route, file] = line.split(",");
    const redirect = readFileSync(file, "utf8").match(/redirect\("([^"]+)"/)?.[1];
    return { route, file, redirect };
  });
assert.equal(routes.length, 60);
assert.ok(routes.every((v) => manifest.includes(v.route)));
const dest = (path) => routes.find((r) => r.route === path)?.redirect;
const b = await browser(),
  w = await monitor(b, origin);
const p = await w.context.newPage();
p.setDefaultTimeout(9000);
const pause = (ms) => p.waitForTimeout(ms);
const data = [],
  failures = [],
  roles = [],
  links = new Set(),
  nav = new Set();
let authHeaders = 0,
  csp = 0;
w.context.on("request", (req) => {
  if (req.headers().authorization) authHeaders++;
});
w.context.on("response", (res) => {
  if (
    res.request().resourceType() === "document" &&
    res.headers()["content-security-policy"]?.includes("connect-src 'self' data: blob:")
  )
    csp++;
});
const signIn = async (id) => {
  await p.goto(origin + "/login");
  await p.locator("#profile").selectOption(String(id));
  await p.getByRole("button", { name: "Open dashboard" }).click();
  if (id === 8 || id === 9)
    await p
      .getByRole("button", { name: id === 8 ? "Simulate password change" : "Simulate approval" })
      .waitFor();
  else await p.getByText("Operations overview", { exact: true }).waitFor();
};
async function settle(dashboard) {
  await p.waitForFunction((desk) => {
    const el = document.querySelector(desk ? ".dashboard-page" : "body");
    return (
      el &&
      el.innerText.trim().length > 16 &&
      !/Loading (records|local|profile)/i.test(el.innerText) &&
      !el.querySelector(".ant-spin-spinning")
    );
  }, dashboard);
  await pause(170);
}
async function capture(name) {
  for (const theme of ["light", "dark"]) {
    await p.evaluate((m) => {
      localStorage.setItem("dashboard-theme", m);
      dispatchEvent(new StorageEvent("storage", { key: "dashboard-theme", newValue: m }));
    }, theme);
    await p.locator('html[data-theme="' + theme + '"]').waitFor();
    for (const width of [1440, 390]) {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 960 });
      await pause(name ? 180 : 90);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(overflow <= 1, name + " " + width + " overflow " + overflow);
      if (name)
        await p.screenshot({
          path: output + "/screens/" + name + "-" + theme + (width === 390 ? "-mobile" : "") + ".png",
          animations: "disabled",
        });
    }
  }
  await p.setViewportSize({ width: 1440, height: 960 });
}
async function check(row) {
  const { route, file } = row;
  let url = route.replace("[id]", "1").replace("[doc]", "privacy");
  let path = url;
  while (dest(path)) path = dest(path);
  const dashboard = file.startsWith("app/(dashboard)");
  const slug = row.redirect ? "" : (route.slice(1).replaceAll("/", "-").replace("[id]", "detail").replace("[doc]", "privacy") || "home");
  const res = await p.goto(origin + url);
  assert.equal(res.status(), 200);
  await p.waitForURL(origin + path);
  await settle(dashboard);
  const node = p.locator(dashboard ? ".dashboard-page" : "body");
  const body = await node.innerText();
  assert.doesNotMatch(
    body,
    /Demo preview unavailable|Section unavailable|Try again|Unable to load|not connected to demo|Application error|This page could not be found|Local demo storage is unavailable/i,
  );
  if (dashboard) {
    if (path !== "/")
      assert.notEqual(await p.locator(".dashboard-header-title").first().textContent(), "Home", path);
    for (const key of await p
      .locator("[role=menuitem][data-menu-id]")
      .evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute("data-menu-id")).map((s) => s.slice(s.indexOf("/"))),
      ))
      nav.add(key);
    for (const href of await node
      .locator("a[href]")
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("href"))))
      links.add(href);
  }
  await capture(slug);
  data.push({
    route,
    path,
    code: res.status(),
    heading: body.split("\n").filter(Boolean)[0].slice(0, 82),
    slug,
  });
  writeFileSync(
    output + "/routes.json",
    JSON.stringify({ build, origin, partial: true, data, failures }, null, 2) + "\n",
  );
  console.log("PASS", route, path);
}
try {
  mkdirSync(output + "/screens", { recursive: true });
  await signIn(1);
  await p.mouse.move(0, 0);
  for (const row of routes) {
    try {
      if (row.route === "/set-password") await signIn(8);
      if (row.route === "/verification") await signIn(9);
      await check(row);
    } catch (e) {
      console.error(row.route, e.message.slice(0, 220), (await p.locator("body").innerText()).slice(-230));
      failures.push(row.route);
    }
  }
  await signIn(1);
  await p.goto(origin + "/bookings?view=packages");
  await p.locator("tbody button").first().waitFor();
  await capture("packages");
  await p.getByLabel("Package view").selectOption("Plans");
  await p.getByText("New plan", { exact: true }).waitFor();
  await capture("plans");
  await p.goto(origin + "/reports");
  await p.locator("tbody tr").first().waitFor();
  for (const k of [
    "payments",
    "heroes",
    "attendance",
    "expenses",
    "invoices",
    "collections",
    "packages",
    "offers",
  ]) {
    await p.getByLabel("Report", { exact: true }).selectOption(k);
    await settle(true);
    if (k !== "offers") await p.locator("tbody tr").first().waitFor();
    await capture("report-" + k);
  }
  await p.getByLabel("Report", { exact: true }).selectOption("payments");
  await p.locator("tbody tr").first().waitFor();
  await p.getByLabel("Group by").selectOption("date");
  await p.getByRole("searchbox").first().fill("TX-");
  const download = p.waitForEvent("download");
  await p.getByText("Export CSV", { exact: true }).click();
  const csv = readFileSync(await (await download).path(), "utf8");
  assert.match(csv, /Record,Hub,Group,Status/);
  assert.ok(csv.split("\n").length > 400);
  for (const [id, yes, no] of [
    [2, "/reports", "/reports/sales"],
    [2, "/reports", "/reports/profit-loss"],
    [2, "/reports", "/meta-analytics"],
    [2, "/reports", "/source-analytics"],
    [2, "/reports", "/settings"],
    [3, "/support", "/offers"],
    [4, "/my-pay", "/shop"],
    [5, "/bookings", "/telecalling"],
    [6, "/customers", "/reports"],
    [7, "/telesales", "/rules"],
    [7, "/telecalling", "/settings"],
  ]) {
    await signIn(id);
    await p.goto(origin + yes);
    await settle(true);
    assert.doesNotMatch(
      await p.locator(".dashboard-page").innerText(),
      /Section unavailable|No access yet|Try again/,
    );
    await p.goto(origin + no);
    await p.getByText("Section unavailable", { exact: true }).waitFor();
    roles.push({ id, allowed: yes, denied: no });
  }
  const valid = (href) =>
    routes.some((r) =>
      new RegExp("^" + r.route.replace("[id]", "[0-9]+").replace("[doc]", "[^/]+") + "$").test(
        new URL(href, origin).pathname,
      ),
    );
  const invalid = [...links, ...nav].filter((h) => !valid(h));
  assert.deepEqual(invalid, []);
  assert.deepEqual(failures, []);
  assert.equal(authHeaders, 0);
  assert.deepEqual(w.blocked, []);
  assert.deepEqual(w.errors, []);
  console.log("PASS. All 60 routes, role samples, report CSV and layouts.");
} finally {
  const result = {
    build,
    origin,
    requests: w.requests.length,
    destinations: [...new Set(w.requests.map((s) => (s.startsWith("/_next/") ? "/_next/*" : s)))].sort(),
    csp,
    authHeaders,
    blocked: w.blocked,
    errors: w.errors,
    failures,
    menu: [...nav],
    links: [...links],
    roles,
    data,
  };
  writeFileSync(output + "/routes.json", JSON.stringify(result, null, 2) + "\n");
  await b.close();
}
