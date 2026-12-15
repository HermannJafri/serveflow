import assert from "node:assert/strict";

export async function financeScreens(page, origin, output) {
  const button = (name) => page.getByRole("button", { name, exact: true });
  const first = () => page.locator("tbody button").first();
  const search = () => page.getByRole("searchbox").first();
  const dialog = page.getByRole("dialog");
  const field = (name) => dialog.locator('[name="' + name + '"]');
  const go = async (path) => {
    await page.goto(origin + path);
    await first().waitFor();
  };
  const close = () => dialog.waitFor({ state: "hidden" });
  const openItem = async (name) => {
    await button(name).click();
    await dialog.waitFor();
  };
  const capture = async (name) => {
    await page.mouse.move(0, 0);
    await page.waitForLoadState("networkidle");
    await page.locator(".ant-message-notice").first().waitFor({ state: "hidden" });
    await page.waitForTimeout(220);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name + " overflow",
    );
    assert.doesNotMatch(
      await page.locator("body").innerText(),
      /Section unavailable|Demo preview unavailable|Try again|not connected to demo data/i,
    );
    if (output) await page.screenshot({ path: output + "/" + name + ".png", animations: "disabled" });
  };
  const theme = async (name) => {
    await page.getByRole("button", { name: /^Theme,/ }).click();
    await page.getByText(name, { exact: true }).click();
    await page.locator('html[data-theme="' + name.toLowerCase() + '"]').waitFor();
  };
  await page.setViewportSize({ width: 1440, height: 960 });
  await go("/cash-collection");
  await button("Payments & settlements").click();
  await page.getByRole("button", { name: /Record payment/ }).click();
  await field("booking").selectOption("2");
  await field("amount").fill("100.50");
  await field("reference").fill("WF3-TEST");
  await button("Save payment").click();
  await close();
  await search().fill("WF3-TEST");
  await page.locator("tbody").getByText("₹100.50", { exact: true }).waitFor();
  await button("Hero collections").click();
  await search().fill("WF3-TEST");
  await page.locator("tbody").getByText("₹100.50", { exact: true }).waitFor();
  for (const action of ["Record collection", "Verify collection", "Mark settled"]) {
    await first().click();
    await button(action).click();
    await close();
  }
  await page.reload();
  await search().fill("WF3-TEST");
  await page.locator("tbody").getByText("Settled", { exact: true }).first().waitFor();
  await first().click();
  await dialog.getByText("Cash verified").waitFor();
  await capture("cash-history");
  await go("/invoices");
  await first().click();
  await button("Download PDF").waitFor();
  const download = page.waitForEvent("download");
  await button("Download PDF").click();
  assert.match((await download).suggestedFilename(), /\.pdf$/);
  await capture("invoice-detail");
  await go("/expenses");
  await page.getByRole("button", { name: /New expense/ }).click();
  await field("amount").fill("428.75");
  await field("note").fill("WF3 local claim");
  await button("Submit claim").click();
  await close();
  await search().fill("WF3 local claim");
  await page.locator("tbody").getByText("₹428.75").waitFor();
  await first().click();
  await button("Edit expense").click();
  await field("amount").fill("450.25");
  await button("Save changes").click();
  await close();
  await search().fill("WF3 local claim");
  await page.locator("tbody").getByText("₹450.25").waitFor();
  for (const action of ["Approve", "Mark paid in demo"]) {
    await first().click();
    await button(action).click();
    await close();
  }
  await page.locator("tbody").getByText("Paid", { exact: true }).first().waitFor();
  await go("/advances");
  await page.getByRole("button", { name: /New request/ }).click();
  await field("subjectId").selectOption("1");
  await field("amount").fill("1200.50");
  await field("reason").fill("Demo equipment request");
  await button("Submit request").click();
  await close();
  await search().fill("Demo equipment request");
  await page.locator("tbody").getByText("Demo equipment request").waitFor();
  for (const action of ["Approve", "Record demo disbursement"]) {
    await first().click();
    await button(action).click();
    await close();
  }
  await page.reload();
  await search().fill("Demo equipment request");
  await page.locator("tbody").getByText("Demo equipment request").waitFor();
  await first().click();
  await dialog.getByText(/Disbursed ·/).waitFor();
  await capture("advance-history");
  await go("/hra/payroll");
  await openItem("Harsh Malik");
  await dialog.getByText(/Outstanding demo advances · ₹1,200.50/).waitFor();
  console.log(
    "PASS. Browser partial cash, collection, verification, settlement, PDF, expense and advance through payroll.",
  );
  const views = [
    ["cash", "/cash-collection"],
    ["payments", "/cash-collection"],
    ["invoices", "/invoices"],
    ["expenses", "/expenses"],
    ["advances", "/advances"],
  ];
  for (const mode of ["light", "dark"]) {
    if (mode === "dark") await theme("Dark");
    for (const [key, path] of views) {
      await go(path);
      if (key === "payments") {
        await button("Payments & settlements").click();
        await page.getByLabel("Method", { exact: true }).waitFor();
        await first().waitFor();
      }
      assert.equal(await page.locator("html").getAttribute("data-theme"), mode);
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await capture(key + "-" + mode + (width === 390 ? "-mobile" : ""));
      }
      await search().fill("nonexistent-demo-879");
      await page.getByText(/No matching records/).waitFor();
      await button("Clear filters").click();
      await first().waitFor();
      await page.setViewportSize({ width: 1440, height: 960 });
    }
  }
  await theme("Light");
  console.log(
    "PASS. All five financial screens, search and empty states, desktop and mobile, light and dark.",
  );
}
