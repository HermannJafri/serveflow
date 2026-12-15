import { journey } from "./journey.mjs";
import {writeFileSync} from "node:fs";
import {desk,deskReload} from "./desk.mjs";
import {finance,financeReload} from "./finance.mjs";
import { workforce,workforceReload } from "./workforce.mjs";
import { workflows,persistence } from "./wave-one.mjs";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { browser, monitor } from "./network.mjs";
import { probes, writeCoverage } from "./audit.mjs";

const compile = async mode => {
  const bundle = await build({
    stdin: { resolveDir: process.cwd(), contents: `
      import { invoicePdf } from "./services/demo/invoice";
      import { uploadSettingsMedia } from "./features/settings/services/settings-service";
      import { localLink } from "./lib/app-mode";
      import api from "./services/api/client";
      import { useAuthStore } from "./stores/auth-store";
      import * as database from "./services/demo/db";
      import * as seed from "./services/demo/seed";
      import { getDashboardSocket } from "./services/socket/dashboard-socket";
      window.lab = {invoicePdf, api, localLink, uploadSettingsMedia, auth: useAuthStore.getState, ...database, ...seed, getDashboardSocket};
    ` },
    bundle: true, write: false, platform: "browser", format: "iife", metafile: true,
    define: { "process.env.NEXT_PUBLIC_APP_MODE": JSON.stringify(mode) ?? "undefined", "process.env.NODE_ENV": '"production"' },
  });
  assert.doesNotMatch(Object.keys(bundle.metafile.inputs).join("|"), /socket.io-client|backend-(socket|client)|google-maps/);
  return bundle.outputFiles[0].text;
};
const b = await browser();
try {
  // No server. The sole HTML document is supplied in memory by Playwright.
  const origin = "http://127.0.0.1:39117";
  const { context, blocked, errors } = await monitor(b, origin, true);
  const page = await context.newPage();
  await page.goto(origin);
  for (const mode of [undefined, "production", "", "DEMO"]) {
    if (mode === undefined) delete process.env.NEXT_PUBLIC_APP_MODE;
    else process.env.NEXT_PUBLIC_APP_MODE = mode;
    await assert.rejects(import("../../next.config.ts?mode=" + mode), /requires NEXT_PUBLIC_APP_MODE/);
    await assert.rejects(page.evaluate(await compile(mode)), /Missing or invalid ServeFlow/);
  }
  process.env.NEXT_PUBLIC_APP_MODE = "demo";
  const config = (await import("../../next.config.ts?mode=demo")).default;
  assert.deepEqual(await config.rewrites(), []);
  assert.deepEqual(config.images.remotePatterns, []);
  const csp = (await config.headers())[0].headers.find(h => h.key === "Content-Security-Policy").value;
  assert.match(csp, /connect-src 'self' data: blob:;/);
  assert.doesNotMatch(csp, /https?:|wss?:|\*/);
  await page.evaluate(() => localStorage.setItem("jiffit-auth", "untouched"));
  const code = await compile("demo");
  await page.evaluate(code);
  const result = await page.evaluate(async probes => {
    const { api, auth, getDashboardSocket, createSeed, withDataset, validate, shift, indiaDay } = window.lab;
    const check = (condition, msg) => { if (!condition) throw Error(msg); };
    const fail = async (call, status) => {
      try { await call; } catch(e) {
        check(e.isAxiosError && (e.response?.status === status || e.code === status), status + ": " + e);
        return e;
      }
      throw Error("Expected rejection " + status);
    };
    const login = async profileId => {
      const { user, accessToken, refreshToken } = (await api.post("/auth/dashboard/login", {profileId})).data.data;
      auth().setAuth(user, accessToken, refreshToken);
    };
    const data = createSeed("2026-12-14");
    check(JSON.stringify(data) === JSON.stringify(createSeed("2026-12-14")), "seed changed");
    validate(data);
    for (const [key, count] of Object.entries({ customers:200, bookings:500, heroes:50, services:25 })) check(data[key].length === count, key);
    check(data.customers.every(c => c.phone.startsWith("000") && c.email.endsWith(".invalid")), "fixture contacts");
    check(data.bookings.every(b => data.customers.find(c => c.id === b.customerId).joined <= b.createdAt.slice(0,10)), "dates");
    const bad = structuredClone(data);
    bad.bookings[0].serviceId = -1;
    let rejected = false;
    try { validate(bad); } catch { rejected = true; }
    check(rejected, "broken reference accepted");
    check(!auth().user, "production storage read");
    await fail(api.get("/access/me"), 401);
    await fail(api.post("/auth/dashboard/login", {profileId: 99}), 422);
    for (const url of ["https://blocked.invalid/test", "//blocked.invalid", "/\\blocked.invalid", "/../api", "data:test"]) {
      await fail(api.get(url), 400);
    }
    await fail(api.get("/hello", { baseURL:"https://blocked.invalid" }), "DEMO_ONLY");
    await fail(api.get("/hello", { adapter:"fetch" }), "DEMO_ONLY");
    await fail(api.get("/hello", { adapter: () => fetch("https://blocked.invalid") }), "DEMO_ONLY");
    const abort = new AbortController();
    abort.abort();
    await fail(api.get("/hello", {signal:abort.signal}), "ERR_CANCELED");
    for (const id of [8,9]) {
      await login(id);
      await fail(api.get("/access/me"), 403);
      await api.post("/demo/complete-setup");
      await api.get("/access/me");
    }
    for (let profile = 1; profile <= 7; profile++) {
      await login(profile);
      const access = (await api.get("/access/me")).data.data;
      check(access.role === window.lab.roles[profile-1], "role");
      if (profile === 4) await fail(api.get("/bookings"), 403);
      if (profile >= 5) {
        const result = (await api.get("/bookings", {params:{limit:500}})).data.data;
        check(result.total > 0 && result.bookings.every(b => access.scope.cityIds.includes(b.cityId)), "scope");
        await fail(api.patch("/bookings/1/assign", {heroId:1}), profile === 6 ? 403 : 404);
      }
      if (profile === 3) check((await api.get("/stats/home/bookings")).data.data.money === null, "revenue leak");
    }
    await fail(api.patch("/bookings/2/assign", {heroId:2}), 403);
    await login(1);
    const counts = {}, statuses = [];
    const upload = new File(["demo"], "demo.txt", {type:"text/plain"});
    await fail(window.lab.uploadSettingsMedia(upload), 501);
    await fail(api.get("/invoices/registry/1/pdf", {responseType:"blob"}), 404);
    for (const url of ["https://blocked.invalid", "tel:123", "javascript:void 0", "//blocked.invalid"]) {
      check(window.lab.localLink(url) === null, "external navigation allowed");
    }
    check(window.lab.localLink("/login") === location.origin + "/login", "local navigation blocked");
    for (const probe of probes) {
      const status = await api.request(probe).then(r => r.status, e => e.response?.status);
      check([200,403,404,409,422,501].includes(status), JSON.stringify(probe) + " returned " + status);
      statuses.push(status);
      counts[status] = (counts[status] ?? 0) + 1;
    }
    await window.lab.resetDataset();
    await login(1);
    await fail(api.post("/auth/dashboard/refresh"), 501);
    const day = indiaDay();
    const booked = (await api.get("/stats/home/bookings", { params: { from:day, to:day } })).data.data;
    const scheduled = (await api.get("/stats/home/scheduled", { params: { from:day, to:day } })).data.data;
    const sources = (await api.get("/stats/home/sources")).data.data;
    check(booked.counts.total === sources.channels.reduce((n,c) => n + c.count,0), "sources disagree");
    check(scheduled.counts.total === 33 && booked.counts.total >= scheduled.counts.total, "Home dates");
    check(booked.money.total === booked.money.completed + booked.money.processing + booked.money.pending + booked.money.cancelled, "money totals");
    const sent = [];
    const bus = getDashboardSocket();
    for (const name of ["booking:new","booking:assigned","booking:updated","booking:cancelled","notification:new"]) bus.on(name, () => sent.push(name));
    const body = { customerId: 1, cityId: 1, items:[{serviceId: 1}], scheduledDate: shift(indiaDay(),10), scheduledFromTime:"10:00" };
    const create = () => api.post("/bookings", body, { headers: {"Idempotency-Key":"try-once"} });
    const [a, b] = await Promise.all([create(),create()]);
    const job = a.data.data;
    check(job.id === b.data.data.id && sent.filter(x => x==="booking:new").length === 1, "idempotency");
    const path = "/bookings/" + job.id;
    const before = sent.length;
    await fail(api.patch(path + "/assign", {heroId:2}),422);
    check(sent.length === before, "event before commit");
    await api.patch(path + "/assign", {heroId:1});
    await fail(api.patch(path + "/status", {status:"CANCELLED",version:1}),409);
    await api.patch(path + "/status", {status:"CANCELLED",message:"Test cancellation",version:2});
    check(["booking:assigned","booking:cancelled","notification:new"].every(n => sent.includes(n)), "events");
    auth().logout();
    check(!bus.connected, "socket logout");
    await login(1);
    const count = await withDataset(db => db.bookings.length);
    check(count === 501, "booking count " + count);
    return { statuses, counts, fixture: Object.fromEntries(Object.entries(data).filter(([,v]) => Array.isArray(v)).map(([k,v])=>[k,v.length])) };
  }, probes);
  console.log(result.counts, result.fixture);
  await page.reload();
  await page.evaluate(code);
  await page.evaluate(async () => {
    const { api, withDataset, resetDataset, exportSnapshot, auth } = window.lab;
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    check((await api.get("/bookings/501")).data.data.status === "CANCELLED", "refresh lost changes");
    async function replace(record) {
      const db = await new Promise(resolve => {
        const open = indexedDB.open("serveflow-demo");
        open.onsuccess = () => resolve(open.result);
      });
      const tx = db.transaction("workspace","readwrite");
      tx.objectStore("workspace").put(record, "current");
      await new Promise(resolve => { tx.oncomplete = resolve; });
      db.close();
    }
    const snapshot = await exportSnapshot();
    const record = JSON.parse(snapshot);
    const abort = await withDataset((db, generation, changed) => {
      db.customers[0].name = "Never saved";
      changed();
      throw new Error("Abort test");
    }).catch(e => e.message);
    check(abort === "Abort test" && await exportSnapshot() === snapshot, "aborted write committed");
    const original = IDBObjectStore.prototype.put;
    const simulateFullDisk = () => { throw new DOMException("Storage limit", "QuotaExceededError"); };
    try {
      IDBObjectStore.prototype.put = simulateFullDisk;
      const result = await withDataset((db, generation, changed) => {
        db.customers[0].name = "Uncommitted";
        changed();
      }).catch(e => e.code);
      check(result === "QUOTA", "quota not reported");
    } finally { IDBObjectStore.prototype.put = original; }
    check(await exportSnapshot() === snapshot, "quota damaged snapshot");
    async function schema(version) {
      const obj = JSON.parse(record.json);
      obj.schema = version;delete obj.plans;delete obj.preferences;delete obj.products;delete obj.movements;delete obj.threads;delete obj.posts;delete obj.faqs;delete obj.leads;obj.offers=obj.offers.map(o=>({code:o.code,id:o.id,serviceId:o.serviceIds[0],percent:o.discountValue}));for(const p of obj.packages){delete p.planId;delete p.start;delete p.pricePaise;delete p.changes;delete p.name;}
      if(version<5)delete obj.staffAdvances;
      for(const e of obj.expenses){delete e.cityId;delete e.status;delete e.version;}
      if(version<5)for(const p of obj.payments)delete p.holderId;
      if(version<4){delete obj.leaves;delete obj.incentivesEnabled;delete obj.payroll;
      for(const e of obj.employees){delete e.version;delete e.department;delete e.isActive;delete e.joiningDate;}}
      if (version===1) delete obj.requests;
      if (version===2) {
        for (const b of obj.bookings) {delete b.assistants;delete b.serviceAddress;delete b.customerName;delete b.customerPhone;}
        for (const h of obj.heroes) {delete h.duty;delete h.active;delete h.version;delete h.joined;}
        for (const c of obj.customers) {delete c.version;delete c.active;delete c.source;delete c.notes;}
        for (const s of obj.services) delete s.workerCount;
        for (const p of obj.payments) {delete p.paidAt;delete p.reference;}
      }
      const json = JSON.stringify(obj);
      let hash = 2166136261;
      for (let i = 0; i < json.length; i++) hash = Math.imul(hash ^ json.charCodeAt(i), 16777619);
      await replace({...record,json,checksum:hash>>>0});
    }
    await schema(1);
    const v1 = await exportSnapshot();
    try {
      IDBObjectStore.prototype.put = simulateFullDisk;
      check(await withDataset(db => db.schema).catch(e => e.code) === "QUOTA", "migration error lost");
    } finally { IDBObjectStore.prototype.put = original; }
    check(await exportSnapshot() === v1, "partial migration");
    check(await withDataset(db => db.schema === 6 && db.bookings.length === 501 && db.requests.length === 0), "migration");
    await schema(2);
    check(await withDataset(db => db.schema === 6 && db.bookings.at(-1).status==="CANCELLED" &&
      db.bookings.at(-1).customerName && db.heroes[0].duty.length && db.requests.length===1), "Phase B migration");
    await schema(3);
    check(await withDataset(db=>db.schema === 6 && db.employees[0].isActive && db.bookings.length===501),"Wave 1 migration");
    await schema(4);
    check(await withDataset(db=>db.schema===6&&db.bookings.length===501&&db.payments.every(p=>p.holderId!==undefined)&&db.staffAdvances.length===0&&db.expenses.length===45&&db.invoices.length===401&&db.payroll.salaries["EMPLOYEE:1"]===54000),"schema 4 migration");
    await schema(5);check(await withDataset(db=>db.schema===6&&db.staffAdvances.length===12&&db.plans.length===15&&db.packages.every(p=>p.start&&p.planId)),"schema 5 migration");
    await schema(99);
    check(await resetDataset().catch(e => e.code) === "NEWER_SCHEMA", "overwrote newer schema");
    await replace({...record,json:"broken"});
    check(await api.get("/bookings").catch(e => e.code) === "CORRUPT", "corruption");
    check(JSON.parse(await exportSnapshot()).json === "broken", "silent data loss");
    await resetDataset();
    check(await api.get("/bookings").catch(e => e.response.status) === 401 && !auth().user, "old session still active");
    check(await withDataset(db => db.bookings.length === 500 && db.revision === 0), "reset");
    check(localStorage.getItem("jiffit-auth") === "untouched","unrelated storage");
  });
  const refs = await page.evaluate(workflows);
  await page.reload();
  await page.evaluate(code);
  await page.evaluate(persistence,refs);
  console.log("PASS. Wave 1 cross-module workflows and reload.");
  const staff=await page.evaluate(workforce);await page.reload();await page.evaluate(code);await page.evaluate(workforceReload,staff);console.log("PASS. Workforce and persistence.");
  const financial=await page.evaluate(finance);await page.reload();await page.evaluate(code);await page.evaluate(financeReload,financial);console.log("PASS. Finance workflows and reload.");
  const state=await page.evaluate(desk);await page.reload();await page.evaluate(code);await page.evaluate(deskReload,state);console.log("PASS. Wave 4 workflows, persistence and reset.");
  const {pdf,long,...summary} = await page.evaluate(journey);
  if (process.env.FINAL_EVIDENCE) {
    const dir=process.env.FINAL_EVIDENCE;
    writeFileSync(dir+"/journey.json", JSON.stringify(summary,null,2)+"\n");
    writeFileSync(dir+"/invoice.pdf", Buffer.from(pdf,"base64"));
    writeFileSync(dir+"/multi-page.pdf", Buffer.from(long,"base64"));
  }
  console.log("PASS. New customer, offer, package, cash reconciliation, expense, invoice, Home and reports.",summary.invoice);
  assert.deepEqual(blocked, []);
  assert.deepEqual(errors, []);
  if (process.env.DEMO_COVERAGE) writeCoverage(process.env.DEMO_COVERAGE, result.statuses);
  console.log("PASS. Invalid modes blocked. Adapter, roles, data, events, persistence, recovery and reset passed. Zero HTTP or WebSocket attempts beyond synthetic HTML.");
} finally {
  await b.close();
}
