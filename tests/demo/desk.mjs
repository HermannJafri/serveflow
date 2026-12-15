export async function desk() {
  const { api, auth, indiaDay, shift, resetDataset } = window.lab;
  const ok = (x, m) => {
    if (!x) throw Error(m);
  };
  const get = async (url, params) => (await api.get(url, { params })).data.data;
  const send = async (url, data, method = "POST", key) =>
    (await api.request({ url, method, data, headers: key ? { "Idempotency-Key": key } : {} })).data.data;
  const fail = async (p, status) =>
    ok(
      await p.then(
        () => false,
        (e) => e.response?.status === status,
      ),
      "expected " + status,
    );
  const login = async (profileId) => {
    const r = await send("/auth/dashboard/login", { profileId });
    auth().setAuth(r.user, r.accessToken, "");
  };
  await resetDataset();
  await login(1);
  const today = indiaDay(),
    tomorrow = shift(today, 1);
  const plan = { name: "Kitchen weekly", serviceId: 1, visits: 1, days: 30, price: 999 };
  const pk = "/demo/packages",
    buy = pk + "/purchase";
  await fail(send(pk, { ...plan, price: -1 }), 422);
  const p = await send(pk, plan),
    payload = { customerId: 1, planId: p.id, version: 1 };
  const pass = await send(buy, payload, "POST", "pass");
  await fail(send(buy, payload, "POST", "pass"), 409);
  await send(pk, { ...plan, id: p.id, version: 1, active: false });
  await fail(send(buy, { ...payload, version: 2 }, "POST", "more"), 404);
  const service = {
    customerId: 1,
    cityId: 1,
    items: [{ serviceId: 1 }],
    scheduledDate: tomorrow,
    scheduledFromTime: "10:00",
  };
  const book = { ...service, passId: pass.id };
  const trial = await send("/bookings", book, "POST", "trial");
  await send("/bookings/" + trial.id + "/cancel", { reason: "Moved" }, "PATCH");
  ok((await get("/bookings/packages/" + pass.id)).left === 1, "cancelled reservation released");
  await send(
    "/customers/1/packages/" + pass.id + "/validity",
    { endDate: shift(today, 36), reason: "Extension" },
    "PATCH",
  );
  const b = await send("/bookings", book, "POST", "visit");
  ok(
    (await send("/bookings", book, "POST", "visit")).id === b.id && Number(b.payableTotal) === 0,
    "visit duplicate",
  );
  await fail(send("/bookings", book), 409);
  const row = () => get("/bookings/packages/" + pass.id);
  ok((await row()).reserved === 1, "reservation");
  const base = "/bookings/" + b.id;
  const heroId = (await get(base + "/eligible-heroes")).heroes[0].id;
  await send(base + "/assign", { heroId }, "PATCH");
  await send(base + "/work-status", { status: "COMPLETED", reason: "visit" }, "PATCH");
  ok(
    (await row()).usedVisits === 1 &&
      (await get("/bookings/packages", { search: "Kitchen weekly" })).total === 1,
    "visit usage",
  );
  await login(5);
  await fail(get("/customers/1/packages"), 404);
  await fail(send(pk, plan), 403);
  await login(1);
  const offers = "/coupons/rich",
    coupon = {
      code: "SAVE",
      name: "Local saving",
      discountType: "PERCENTAGE",
      discountValue: 10,
      serviceIds: [1],
      usageLimitTotal: 1,
      usageLimitPerCustomer: 1,
    };
  await fail(send(offers, { ...coupon, discountValue: 101 }), 422);
  const offer = await send(offers, coupon);
  await fail(send("/bookings", { ...service, items: [{ serviceId: 2 }], couponCode: "SAVE" }), 409);
  const deal = { ...service, couponCode: "SAVE", scheduledFromTime: "11:00" };
  const sale = await send("/bookings", deal);
  ok(Number(sale.payableTotal) === 1349.1, "discount");
  await fail(send("/bookings", deal), 409);
  const job = "/bookings/" + sale.id;
  await send(job + "/assign", { heroId: (await get(job + "/eligible-heroes")).heroes[0].id }, "PATCH");
  await send(job + "/work-status", { status: "COMPLETED", reason: "demo" }, "PATCH");
  await send(offers + "/" + offer.id, { discountType: "FLAT", discountValue: 200 }, "PUT");
  await send("/coupons/" + offer.id + "/toggle", {}, "PATCH");
  const inv = await get("/invoices/registry/" + sale.id);
  const pdf = (await api.get(job + "/invoice.pdf", { responseType: "blob" })).data;
  ok(
    (await pdf.text()).includes("-INR 149.90") &&
      inv.amount === 1349.1 &&
      inv.discountTotal === 149.9 &&
      (await get("/coupons/redemptions", { search: "SAVE" })).totalDiscount === 149.9,
    "invoice and discount",
  );
  await login(5);
  await fail(get(offers), 403);
  await login(1);
  const lead = "/demo/leads",
    slot = { date: tomorrow, pincode: "800001", cityId: 1, serviceId: 1 };
  ok((await get("/telesales/availability", slot)).availability.slots.length === 11, "slots");
  ok(
    (await get("/telesales/slot-bookings", { ...slot, time: "11:00" })).bookings.some(
      (v) => v.id === sale.id,
    ),
    "slot booking",
  );
  const prospect = { action: "create", name: "Local Example", phone: "0009991234", agentId: 7, hubId: 2 };
  const created = await send(lead, prospect);
  await fail(send(lead, prospect), 409);
  await fail(send(lead, { action: "Follow-up", id: created.id, version: 1 }), 422);
  await send(lead, { action: "Assign", agentId: 7, id: created.id, version: 1 });
  await login(5);
  await fail(get(lead), 403);
  await login(7);
  await fail(get("/telesales/availability", slot), 404);
  await fail(send(lead, { ...prospect, hubId: 1 }), 404);
  const l = (await get(lead, { search: "9991234" })).rows[0];
  await send(lead, { action: "Follow-up", id: l.id, followUpAt: tomorrow + "T13:00:00+05:30", version: 2 });
  const c = await send(lead, { action: "Convert", address: "Test Street", id: l.id, version: 3 });
  ok((await get("/customers/" + c.customerId)).phone === prospect.phone && c.converted, "real conversion");
  await fail(send(lead, { action: "Convert", id: l.id, version: 4 }), 409);
  await login(1);
  const call = "/telecalling/leads/" + l.id + "/calls";
  await login(7);
  await fail(get("/telecalling/leads/1/calls"), 404);
  await fail(send(call, { outcome: "FOLLOW_UP" }), 422);
  const log = {
    outcome: "FOLLOW_UP",
    notes: "Second demo call",
    followUpAt: tomorrow + "T16:00:00+05:30",
    version: 4,
  };
  await send(call, log);
  await fail(send(call, log), 409);
  ok(
    (await get(call))[0].agent.id === 7 &&
      (await get("/demo/calls", { search: "9991234", from: today })).rows[0].calls.length === 1,
    "call history",
  );
  ok((await get("/demo/customers/" + c.customerId + "/calls"))[0].note === log.notes, "customer history");
  await login(4);
  await fail(get(call), 403);
  await login(1);
  const report = async (kind, params = {}) => (await get("/demo/reports", { kind, ...params })).rows;
  const sums = await window.lab.withDataset((d) => ({
    sales: d.invoices.reduce((s, i) => s + i.amountPaise, 0),
    payments: d.payments.reduce((s, p) => s + p.amountPaise, 0),
    expenses: d.expenses.reduce((s, e) => s + e.amountPaise, 0),
    bookings: d.bookings.reduce((s, b) => s + b.amountPaise, 0),
    collections: d.payments
      .filter((p) => p.holderId && p.method === "CASH")
      .reduce((s, p) => s + p.amountPaise, 0),
    packages: d.packages.reduce((s, v) => s + v.pricePaise, 0),
    offers: 14990,
  }));
  for (const [k, total] of Object.entries(sums))
    ok((await report(k)).reduce((s, r) => s + r.amount, 0) === total, "report " + k);
  ok((await get("/reports/sales")).summary.totalBilled * 100 === sums.sales, "sales rollup");
  for (const kind of [
    "customers",
    "heroes",
    "attendance",
    "users",
    "tasks",
    "app",
    "sources",
    "services",
    "margin",
    "invoices",
  ])
    ok((await report(kind)).length > 0, kind);
  ok(
    (await report("offers", { dateFrom: today, dateTo: today, hubId: 1 })).length === 1 &&
      (await report("offers", { hubId: 2 })).length === 0,
    "report filters",
  );
  await fail(report("sales", { dateFrom: tomorrow, dateTo: today }), 422);
  await login(5);
  await fail(report("bookings"), 403);
  await login(2);
  await fail(report("app"), 403);
  await fail(report("sales"), 403);
  await fail(get("/reports/bookings"), 403);
  ok((await report("overview")).reduce((s, r) => s + r.amount, 0) === sums.bookings, "Admin aggregate only");
  await login(1);
  const change = (url, body) => send(url, body, "PATCH");
  const settings = (updates) => send("/settings", { updates }, "PUT");
  await fail(settings([{ key: "booking.cutoffTime", value: "25:00" }]), 422);
  await settings([{ key: "booking.sameDayEnabled", value: "false" }]);
  ok(
    !(await get("/settings/public")).booking.sameDayEnabled &&
      !(await get("/telesales/availability", { ...slot, date: today })).availability.slots.some(
        (v) => v.available,
      ),
    "same day closed",
  );
  await fail(
    send("/bookings", { ...service, scheduledDate: today }),
    Date.parse(today + "T10:00:00+05:30") <= Date.now() ? 422 : 409,
  );
  const loc = "/geography/hubs/1";
  await send(loc, { name: "Local hub" }, "PUT");
  ok((await get("/demo/geography"))[0].name === "Local hub", "hub");
  const price = "/demo/catalog/1";
  await send(price, { price: 1710, previous: 149900 });
  await fail(send(price, { price: 10, previous: 149900 }), 409);
  ok(
    (await get("/telesales/services", { cityId: 1 }))[0].price === 1710 &&
      (await get("/invoices/registry/" + sale.id)).amount === 1349.1,
    "price snapshot",
  );
  ok(
    (await get("/demo/access")).length === 9 && (await get("/hra/me/pay")).employee.id === 1,
    "access and pay",
  );
  const faq = await send("/faqs", { question: "Test?", answer: "Answer" });
  await change("/faqs/" + faq.id, { answer: "Edited" });
  ok((await get("/faqs"))[0].answer === "Edited", "FAQ edit");
  await send("/faqs/" + faq.id, {}, "DELETE");
  await fail(send("/faqs", { question: "" }), 422);
  const post = await send("/social", { category: "HIGHLIGHT", title: "Local post" });
  await change("/social/" + post.id, { isPublished: true });
  ok((await get("/social"))[0].isPublished, "local post");
  await send("/social/" + post.id, {}, "DELETE");
  const thread = "/support/threads/1";
  await change(thread + "/read", {});
  await send(thread + "/messages", { text: "Demo reply" });
  await change(thread + "/close", {});
  await fail(send(thread + "/messages", { text: "No" }), 409);
  await change(thread + "/reopen", {});
  ok((await get(thread)).messages.length === 2, "reply");
  const stock = "/shop/products/1/stock";
  const qty = await send(stock, { mode: "adjust", hubId: 1, quantity: 2, previous: 2 });
  await fail(send(stock, { mode: "adjust", hubId: 1, quantity: 2, previous: 2 }), 409);
  await fail(send(stock, { mode: "set", hubId: 1, quantity: -2 }), 422);
  ok(
    qty.quantity === 4 &&
      (await get("/shop/stock", { hubId: 1 }))[0].total === 4 &&
      (await get(stock, { hubId: 1 }))[0].balanceAfter === 4,
    "inventory",
  );
  await login(5);
  await fail(get(thread), 404);
  ok(
    (await get("/support/threads")).every((t) => t.customerId % 5 === 0),
    "support scope",
  );
  for (const path of [
    "/demo/catalog",
    "/demo/geography",
    "/demo/access",
    "/settings",
    "/shop/stock",
    "/social",
    "/faqs",
  ])
    await fail(get(path), 403);
  ok((await get("/hra/me/pay")).employee.id === 5, "pay scoped to profile");
  await login(1);
  return { pass: pass.id };
}
export async function deskReload(ref) {
  const { api, resetDataset, withDataset } = window.lab;
  if (
    !(await withDataset(
      (d) =>
        d.threads[0].messages.length === 2 &&
        d.preferences.sameDay === false &&
        d.movements.length === 26 &&
        d.hubs[0].name === "Local hub" &&
        d.services[0].pricePaise === 171000,
    ))
  )
    throw Error("admin persistence");
  if ((await api.get("/coupons/redemptions")).data.data.totalDiscount !== 149.9)
    throw Error("discount persistence");
  if (!(await api.get("/demo/leads", { params: { search: "9991234" } })).data.data.rows[0].converted)
    throw Error("conversion persistence");
  if (!(await api.get("/demo/calls", { params: { search: "9991234" } })).data.data.rows[0].follow)
    throw Error("call persistence");
  if ((await api.get("/bookings/packages/" + ref.pass)).data.data.usedVisits !== 1)
    throw Error("usage persistence");
  await resetDataset();
  if (
    !(await withDataset(
      (d) =>
        d.plans.length === 15 &&
        d.packages.length === 15 &&
        d.offers.length === 5 &&
        d.leads.length === 15 &&
        d.movements.length === 25 &&
        d.preferences.sameDay &&
        d.threads[0].messages.length === 1,
    ))
  )
    throw Error("package reset");
}
