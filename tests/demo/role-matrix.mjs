// Compare rendered menus and deep links with the approved role matrix.
import { browser, monitor, previewOrigin } from "./network.mjs";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
const origin = previewOrigin();
const file = "test-results/roles.json";
const paths = JSON.parse(readFileSync("test-results/routes.json", "utf8"));
const build = readFileSync(".next/BUILD_ID", "utf8").trim();
assert.equal(build, paths.build);
const common = ["/", "/my-pay", "/my-attendance"];
const ops = [
  "/bookings",
  "/bookings/capacity-planning",
  "/customers",
  "/heroes",
  "/support",
  "/hra/hero-performance",
];
const roles = [
  paths.menu,
  [
    ...common,
    ...ops,
    "/advances",
    "/cash-collection",
    "/expenses",
    "/invoices",
    "/reports",
    "/employees",
    "/hra/leaves",
  ],
  [...common, ...ops, "/expenses"],
  [...common, "/advances", "/expenses", "/employees", "/hra/leaves", "/hra/payroll"],
  [...common, ...ops, "/advances", "/expenses", "/cash-collection", "/invoices", "/employees", "/hra/leaves"],
  [...common, ...ops],
  [...common, "/telecalling", "/telesales", "/customers", "/bookings"],
];
const dashboard = paths.data.filter(
  (r) => r.slug && !/^\/(legal|login|set-password|verification)/.test(r.route),
);
assert.equal(dashboard.length, 41);
const b = await browser(),
  result = [];
try {
  for (const [index, expected] of roles.entries()) {
    const id = index + 1;
    const w = await monitor(b, origin);
    const page = await w.context.newPage();
    page.setDefaultTimeout(10500);
    await page.goto(origin + "/login");
    await page.locator("#profile").selectOption(String(id));
    await page.getByRole("button", { name: "Open dashboard" }).click();
    await page.getByText("Operations overview", { exact: true }).waitFor();
    const menu = await page
      .locator("[role=menuitem][data-menu-id]")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.menuId.slice(n.dataset.menuId.indexOf("/"))));
    assert.deepEqual([...menu].sort(), [...expected].sort());
    const entry = { id, menu, allowed: [], denied: [], actions: {}, requests: 0 };
    for (const { route, path } of dashboard) {
      const key = route.startsWith("/hra/employees/")
        ? "/employees"
        : route.startsWith("/hra/payroll/")
          ? "/hra/payroll"
          : route.startsWith("/master/geography/")
            ? "/master/geography"
            : route;
      const yes = id === 1 || expected.includes(key);
      const url = key === "/employees" && route !== key ? "/hra/employees/" + id : path;
      await page.goto(origin + url, { waitUntil: "domcontentloaded" });
      const panel = page.locator(".dashboard-page");
      await panel.waitFor();
      if (!yes) await panel.getByText("Section unavailable", { exact: true }).waitFor();
      else {
        await page.waitForFunction(
          () => document.querySelector(".dashboard-page")?.innerText.trim().length > 12,
        );
        assert.doesNotMatch(
          await panel.innerText(),
          /Section unavailable|Try again|No access yet|Application error/,
          id + " " + route,
        );
        const action = {
          "/employees": ["New employee", [1, 4]],
          "/bookings": ["New booking", [1, 2, 3, 5, 7]],
          "/customers": ["New customer", [1, 2, 3, 5, 7]],
          "/heroes": ["New Hero", [1, 2]],
        }[route];
        if (action) {
          await panel.locator("tbody tr").first().waitFor();
          const [name, who] = action;
          const visible = await panel.getByRole("button", { name: new RegExp(name) }).isVisible();
          assert.equal(visible, who.includes(id), id + " " + name);
          entry.actions[name] = visible;
        }
      }
      entry[yes ? "allowed" : "denied"].push(route);
    }
    assert.deepEqual(w.blocked, []);
    assert.deepEqual(w.errors, []);
    entry.requests = w.requests.length;
    result.push(entry);
    console.log(
      "PASS",
      id,
      menu.length,
      "menu entries",
      entry.allowed.length,
      "allowed",
      entry.denied.length,
      "denied",
    );
    writeFileSync(file, JSON.stringify({ build, roles: result }, null, 2) + "\n");
    await w.context.close();
  }
} finally {
  await b.close();
}
