import {financeScreens} from "./finance-screens.mjs";
import {workforceScreens} from "./workforce-screens.mjs";
import {screens} from "./screens.mjs";
// Run only after the isolated adapter preflight.
import "./isolation.mjs";
import { browser, monitor } from "./network.mjs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { writeFileSync, mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const dir = mkdtempSync(tmpdir() + "/serveflow-");
const log = dir + "/egress";
const port = "3184";
const origin = "http://127.0.0.1:" + port;
const routes = JSON.parse(readFileSync(".next/routes-manifest.json"));
assert.deepEqual(Object.values(routes.rewrites).flat(), []);
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p",port], {
  env: { ...process.env, NODE_OPTIONS: "--require=" + process.cwd() + "/tests/demo/deny-egress.cjs",
    NEXT_TELEMETRY_DISABLED:"1", DEMO_EGRESS_LOG: log },
  stdio: ["ignore", "pipe", "inherit"],
});
let b;
let page;
let watch;
try {
  let ready = false;
  server.stdout.on("data", chunk => { if (chunk.toString().includes("Ready")) ready = true; });
  for (let i=0; i<100 && !ready && server.exitCode===null; i++) await delay(100);
  assert.ok(ready, "Could not start the isolated test server");
  b = await browser();
  watch = await monitor(b, origin);
  const {context, blocked, errors, requests} = watch;
  context.setDefaultTimeout(10000);
  const destinations=new Map(),documents=[];
  let authHeaders=0;
  context.on("request",req=>{
    const url=new URL(req.url());
    if(req.headers().authorization)authHeaders++;
    const group=url.pathname.startsWith("/_next/static/")?"/_next/static/*":url.pathname;
    const key=req.method()+" "+url.origin+group;
    destinations.set(key,(destinations.get(key)??0)+1);
  });
  context.on("response",res=>{
    if(res.request().resourceType()==="document" && res.status()===200)documents.push(res.headers()["content-security-policy"]);
  });
  page = await context.newPage();
  const select = async (p, id) => {
    await p.locator("#profile").selectOption(String(id));
    await p.getByRole("button", {name: "Open dashboard"}).click();
  };
  const overview = async p => p.getByText("Operations overview", {exact:true}).waitFor();
  await page.goto(origin + "/");
  await page.locator("#profile").waitFor();
  const login = await page.goto(origin + "/login");
  assert.ok(login.headers()["content-security-policy"].includes("connect-src 'self'"));
  assert.equal(await page.locator('input[type="password"]').count(), 0);
  await page.locator("#profile").waitFor();
  await page.evaluate(() => localStorage.setItem("jiffit-auth", "preserve"));
  if (process.env.DEMO_SHOTS) await page.screenshot({path:process.env.DEMO_SHOTS + "/role-selector.png"});
  await select(page, 1);
  await page.mouse.move(0,0);
  await overview(page);
  await page.waitForLoadState("networkidle");
  const body = await page.locator("body").innerText();
  assert.doesNotMatch(body, /retry|try again|could not load|failed to load|unavailable/i);
  console.log("Home populated with",body.length,"characters");
  if (process.env.DEMO_SHOTS) await page.screenshot({path:process.env.DEMO_SHOTS + "/home.png",fullPage:true});
  await screens(page,origin,process.env.DEMO_SHOTS);
  await workforceScreens(page,origin,process.env.WAVE2_SHOTS);
  await financeScreens(page,origin,process.env.WAVE3_SHOTS);
  await page.goto(origin+"/");
  await overview(page);
  await page.getByText("Yesterday", {exact:true}).first().click();
  await page.locator(".jf-home-filters .ant-segmented-item-selected").getByText("Yesterday").waitFor();
  await page.reload();
  await overview(page);
  await page.getByRole("button", {name:/^Theme,/}).click();
  await page.getByText("Dark",{exact:true}).click();
  await page.locator('html[data-theme="dark"]').waitFor();
  await page.mouse.move(0,0);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => window.scrollTo({top:0,behavior:"instant"}));
  await page.waitForFunction(() => window.scrollY === 0);
  assert.equal(await page.locator(".dashboard-brand .product-wordmark").evaluate(el => getComputedStyle(el).color), "rgb(255, 255, 255)");
  if (process.env.DEMO_SHOTS) await page.screenshot({path:process.env.DEMO_SHOTS + "/dark.png",fullPage:true});
  for (const section of ["bookings","customers","heroes"]) {
    await page.goto(origin + "/" + section);
    await page.locator("tbody button").first().waitFor();
    await page.waitForLoadState("networkidle");
    assert.equal(await page.locator("html").getAttribute("data-theme"),"dark");
    if (process.env.DEMO_SHOTS) await page.screenshot({path:process.env.DEMO_SHOTS + "/" + section + "-dark.png"});
  }
  await page.goto(origin + "/offers");
  await page.getByRole("heading",{name:"Offers and promotions"}).waitFor();
  await page.getByRole("button",{name:"Account menu"}).click();
  await page.getByText("Sign out",{exact:true}).click();
  await select(page,4);
  await overview(page);
  await page.goto(origin + "/bookings");
  await page.getByText("Section unavailable").waitFor();
  const second = await context.newPage();
  await second.setViewportSize({width:390,height:844});
  await second.goto(origin + "/login");
  await select(second,8);
  await second.getByRole("button",{name:"Simulate password change"}).click();
  await overview(second);
  await second.waitForLoadState("networkidle");
  assert.ok(await second.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.DEMO_SHOTS) await second.screenshot({path:process.env.DEMO_SHOTS + "/mobile.png"});
  await second.goto(origin + "/login");
  await select(second,9);
  await second.getByRole("button",{name:"Simulate approval"}).click();
  await overview(second);
  await second.getByRole("button",{name:"Account menu"}).click();
  await second.getByText("Reset demo data", {exact:true}).click();
  await second.getByRole("dialog").getByRole("button",{name:"Reset demo data"}).click();
  for (const p of [page,second]) {
    await p.locator("#profile").waitFor();
    assert.equal(await p.evaluate(() => localStorage.getItem("jiffit-auth")), "preserve");
    assert.equal(await p.evaluate(() => localStorage.getItem("dashboard-theme")), "dark");
  }
  for (const slug of ["privacy","terms","hero-privacy","hero-terms","delete-account"]) {
    const res = await page.goto(origin + "/legal/" + slug);
    assert.equal(res.status(), 200);
  }
  // Intentional same-origin probes outside the dashboard request stream.
  const probe = await context.request.get(origin + "/api/v1/public/cities", {maxRedirects:0});
  assert.equal(probe.status(),404);
  const image = await context.request.get(origin + "/_next/image?url=https%3A%2F%2Fblocked.invalid%2Fasset.png&w=640&q=75",{maxRedirects:0});
  assert.equal(image.status(),400);
  assert.equal(authHeaders,0);
  assert.ok(documents.length>0&&documents.every(policy=>policy?.includes("connect-src 'self' data: blob:")));
  assert.deepEqual(errors, []);
  assert.deepEqual(blocked, []);
  assert.equal(existsSync(log), false);
  const networkOutput=process.env.WAVE3_NETWORK??process.env.WAVE2_NETWORK;
  if(networkOutput)writeFileSync(networkOutput,JSON.stringify({
    build:readFileSync(".next/BUILD_ID","utf8").trim(),origin,browserRequests:requests.length,
    destinations:Object.fromEntries(destinations),documentsWithSelfOnlyConnectPolicy:documents.length,
    authorizationHeaders:authHeaders,unexpectedRequests:blocked,errors,
    nodeEgressViolations:0,rewrites:0,directLocalApiStatus:probe.status(),remoteImageProxyStatus:image.status()
  },null,2)+"\n");
  console.log("PASS. Startup, reload, access denial, setup, mobile, two-tab reset, legal pages, direct API and image isolation.", requests.length, "local requests. Zero unexpected API, external HTTP or WebSocket requests.");
} catch(error) {
  console.error(watch?.errors,watch?.blocked,await page?.locator("body").innerText({timeout:1000}).catch(()=>""));
  throw error;
} finally {
  await b?.close();
  if (server.exitCode === null) {
    const exit = once(server,"exit");
    server.kill();
    await exit;
  }
  if (existsSync(log)) console.error(readFileSync(log,"utf8"));
  rmSync(dir,{recursive:true,force:true});
}
