import assert from "node:assert/strict";
import { browser, monitor, previewOrigin } from "./network.mjs";
const origin = previewOrigin(),
  b = await browser(),
  w = await monitor(b, origin);
const page = await w.context.newPage(),
  dialog = page.getByRole("dialog");
page.setDefaultTimeout(8000);
const go = (path) => page.goto(origin + path);
const field = (name) => dialog.locator('[name="' + name + '"]');
const click = (name) =>
  page
    .getByRole("button", { name, exact: typeof name === "string" })
    .first()
    .click();
const done = () => dialog.waitFor({ state: "hidden" });
const visible = (text) => page.getByText(text, { exact: true }).first().waitFor();
try {
  await go("/login");
  await page.locator("#profile").selectOption("1");
  await click(/Open dashboard/);
  await visible("Operations overview");
  await go("/bookings?view=packages");
  await page.getByLabel("Package view").selectOption("Plans");
  await click(/New plan/);
  for (const [key, value] of Object.entries({
    name: "Two kitchen visits",
    days: "45",
    visits: "2",
    price: "2500",
  }))
    await field(key).fill(value);
  await click("Save plan");
  await done();
  await page.getByLabel("Package view").selectOption("Purchases");
  await click(/Record purchase/);
  await field("planId").selectOption("16");
  await click("Confirm purchase");
  await done();
  await click(/PK-16/);
  await dialog.getByRole("link", { name: "Book a visit" }).click();
  await field("service").selectOption("1");
  await field("pass").selectOption("16");
  await click("Create booking");
  await visible("PK-16 · Package visit");
  await go("/bookings?view=packages");
  const reserved = page.locator("tbody tr").filter({ hasText: "PK-16" });
  await reserved.waitFor();
  assert.equal(await reserved.locator("td").nth(3).innerText(), "1");
  console.log("PASS. Plan creation, purchase and visit reservation.");
  await go("/offers");
  await click(/New offer/);
  for (const [k, v] of Object.entries({ code: "TEST20", name: "Kitchen offer", discountValue: "20" }))
    await field(k).fill(v);
  await field("serviceIds").selectOption("1");
  await click("Save offer");
  await done();
  await go("/bookings?customerId=1");
  await field("service").selectOption("1");
  await field("time").selectOption("12:00");
  await field("coupon").fill("TEST20");
  await click("Create booking");
  await dialog.getByText(/TEST20 · Saved/).waitFor();
  await go("/offers");
  await page.locator("tbody tr").filter({ hasText: "SF-10502" }).waitFor();
  console.log("PASS. Offer creation, booking price and redemption.");
  await go("/telesales");
  await click(/New lead/);
  await field("name").fill("Test prospect");
  await field("phone").fill("0009123002");
  await click("Create lead");
  await done();
  await click("Test prospect");
  await dialog.getByLabel("Next action").selectOption("Convert");
  await field("address").fill("Demo house");
  await click("Save action");
  await done();
  await go("/telecalling");
  await click("Test prospect");
  await field("follow").fill(new Date(Date.now() + 172800000).toISOString().slice(0, 16));
  await field("notes").fill("Test callback");
  await click("Log simulated call");
  await done();
  await click("Test prospect");
  await dialog.getByRole("link", { name: "View customer" }).click();
  await visible("Test callback");
  console.log("PASS. Lead creation, conversion and simulated follow-up in customer history.");
  await go("/settings");
  await page.locator('[name="booking.sameDayEnabled"]').selectOption("false");
  await click("Save settings");
  await page.getByText(/Closed for today/).waitFor();
  await go("/bookings?customerId=1");
  await visible("Same-day booking is closed.");
  await go("/support");
  await click(/SF-T1 ·/);
  await field("text").fill("Demo answer");
  await click("Save demo reply");
  await done();
  await visible("Demo answer");
  await go("/shop");
  await click("Microfibre kit");
  await field("quantity").fill("2");
  await field("note").fill("Test restock");
  await click("Update stock");
  await done();
  await page.reload();
  await click("Microfibre kit");
  await dialog.getByText(/Test restock/).waitFor();
  console.log("PASS. Settings, local ticket reply and persisted stock history.");
  assert.deepEqual(w.blocked, []);
  assert.deepEqual(w.errors, []);
  console.log("PASS.", w.requests.length, "local requests. No external, API or WebSocket requests.");
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(-520), w.errors, w.blocked);
  throw e;
} finally {
  await b.close();
}
