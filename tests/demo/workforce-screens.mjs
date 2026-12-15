import assert from "node:assert/strict";

const pages = [
  ["employees", "/employees"],
  ["attendance", "/my-attendance"],
  ["leaves", "/hra/leaves"],
  ["capacity", "/bookings/capacity-planning"],
  ["performance", "/hra/hero-performance"],
  ["payroll", "/hra/payroll"],
];

export async function workforceScreens(page, origin, output) {
  const go = async (path) => {
    await page.goto(origin + path);
    await page.locator("tbody tr").first().waitFor();
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const field = (name) => dialog.locator('[name="' + name + '"]');
  const setTheme = async (theme) => {
    await page.getByRole("button", { name: /^Theme,/ }).click();
    await page.getByText(theme, { exact: true }).click();
    await page.locator('html[data-theme="' + theme.toLowerCase() + '"]').waitFor();
  };
  const shot = async (name) => {
    await page.mouse.move(0, 0);
    await page.waitForLoadState("networkidle");
    await page.locator(".ant-message-notice").first().waitFor({ state: "hidden" });
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name + " overflow",
    );
    assert.doesNotMatch(
      await page.locator("body").innerText(),
      /Demo preview unavailable|Section unavailable|Try again|not connected to demo data/i,
    );
    if (output) await page.screenshot({ path: output + "/" + name + ".png", animations: "disabled" });
  };
  for (const theme of ["light", "dark"]) {
    await page.setViewportSize({ width: 1440, height: 960 });
    if (theme === "dark") await setTheme("Dark");
    for (const [name, path] of pages) {
      await go(path);
      assert.equal(await page.locator("html").getAttribute("data-theme"), theme);
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(250);
        await shot(name + "-" + theme + (width === 390 ? "-mobile" : ""));
      }
      await page.setViewportSize({ width: 1440, height: 960 });
    }
  }
  await setTheme("Light");
  console.log("PASS. Six workforce modules at 1440 and 390 px in both themes.");
  await go("/employees");
  await button("New employee").click();
  await field("name").fill("Demo Ria");
  await field("username").fill("demo-ria");
  await button("Create employee").click();
  await button("Demo Ria").waitFor();
  await button("Demo Ria").click();
  await button("Edit employee").click();
  await field("name").fill("Demo Ria Rao");
  await button("Save changes").click();
  await button("Deactivate").click();
  await button("Activate").click();
  await button("Deactivate").waitFor();
  await page.keyboard.press("Escape");
  await page.reload();
  await page.getByRole("searchbox").fill("Ria Rao");
  await button("Demo Ria Rao").waitFor();
  await go("/my-attendance");
  await button("Check in").click();
  await button("Check out").click();
  await button("Checked out").waitFor();
  await button("Request leave").click();
  await field("reason").fill("Family visit");
  await button("Submit request").click();
  await button("Cancel request").waitFor();
  await go("/hra/leaves");
  await button("Correct day").first().click();
  await field("status").selectOption("HALF_DAY");
  await field("note").fill("Demo attendance correction");
  await button("Save correction").click();
  await page.getByText("Demo attendance correction", { exact: true }).waitFor();
  await go("/bookings/capacity-planning");
  await page.getByLabel("City", { exact: true }).selectOption({ index: 1 });
  await button("View day").first().click();
  await dialog.getByText(/Open slots/).waitFor();
  await go("/hra/hero-performance");
  await page.getByLabel("Period").selectOption("daily");
  await page.locator("tbody input[type=checkbox]").first().check();
  await page.getByText("Compare completed revenue").waitFor();
  await go("/hra/payroll");
  await button("Review settings").first().click();
  await field("salary").fill("48000");
  await button("Save salary").click();
  await page.getByText("₹48,000", { exact: true }).first().waitFor();
  await button("Add component").click();
  await field("name").fill("Travel");
  await field("amount").fill("400");
  await button("Save component").click();
  await dialog.getByText(/Travel ·/).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByText("Sign out", { exact: true }).click();
  await page.locator("#profile").selectOption("4");
  await page.getByRole("button", { name: "Open dashboard" }).click();
  await page.getByText("Operations overview", { exact: true }).waitFor();
  await go("/hra/leaves");
  await button("Leave requests").click();
  await button("Review").click();
  await field("decision").selectOption("APPROVED");
  await button("Save decision").click();
  await page.getByRole("cell", { name: "Approved", exact: true }).waitFor();
  await page.reload();
  await button("Leave requests").click();
  await page.getByRole("cell", { name: "Approved", exact: true }).waitFor();
  if (output) await shot("review-approved");
  await go("/hra/payroll");
  await button("Review settings").first().click();
  await dialog.waitFor();
  assert.equal(await button("Save salary").count(), 0);
  await page.goto(origin + "/bookings/capacity-planning");
  await page.getByText("Section unavailable").waitFor();
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByText("Sign out", { exact: true }).click();
  await page.locator("#profile").selectOption("1");
  await page.getByRole("button", { name: "Open dashboard" }).click();
  await page.getByText("Operations overview", { exact: true }).waitFor();
  console.log(
    "PASS. Staff changes, punches, correction, cross-role approval, capacity, comparison, salary and component. HR restrictions verified.",
  );
}
