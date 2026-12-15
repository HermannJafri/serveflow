// Runs in a throwaway browser context against the real adapter and IndexedDB.
export async function journey() {
  const { api, auth, resetDataset, indiaDay, shift, invoicePdf } = window.lab;
  const check = (v, message) => {
    if (!v) throw Error(message);
  };
  const get = async (url, params) => (await api.get(url, { params })).data.data;
  const send = async (url, data, method = "POST", key) =>
    (await api.request({ method, url, data, headers: key ? { "Idempotency-Key": key } : {} })).data.data;
  const login = async (profileId) => {
    const { user, accessToken } = await send("/auth/dashboard/login", { profileId });
    auth().setAuth(user, accessToken, "");
  };
  await resetDataset();
  const scopes = [];
  for (let id = 1; id <= 7; id++) {
    await login(id);
    const a = await get("/access/me");
    const hubs = (await get("/geography/hubs")).map((h) => h.id);
    check(hubs.join() === (id < 5 ? "1,2,3,4,5" : String(((id - 1) % 5) + 1)), a.role + " hub scope");
    if (id >= 5) {
      const other = hubs[0] === 1 ? 2 : 1;
      check((await get("/bookings", { hubId: other })).total === 0, "booking filter escaped");
      check((await get("/customers", { nearHubId: other })).total === 0, "customer filter escaped");
    }
    scopes.push({ role: a.role, hubs, permissions: a.permissions });
  }
  await login(1);
  const name = "मीरा शर्मा",
    address = "फ्लैट १२, गुलमोहर विहार, पटना, बिहार 800001";
  const c = await send("/customers", { name, address, phone: "0009932198", hubId: 1 });
  const tomorrow = shift(indiaDay(), 1);
  const before = await get("/stats/home/bookings");
  const base = { customerId: c.id, cityId: 1, items: [{ serviceId: 1 }], scheduledDate: tomorrow };
  await send("/coupons/rich", {
    code: "FINAL10",
    name: "First visit",
    discountType: "PERCENTAGE",
    discountValue: 10,
    serviceIds: [1],
    usageLimitTotal: 1,
    usageLimitPerCustomer: 1,
  });
  async function complete(options) {
    const b = await send("/bookings", { ...base, ...options });
    const path = "/bookings/" + b.id;
    const heroId = (await get(path + "/eligible-heroes")).heroes[0].id;
    await send(path + "/assign", { heroId }, "PATCH");
    await send(path + "/work-status", { status: "COMPLETED", reason: "Fictional visit" }, "PATCH");
    return { b, heroId };
  }
  const { b, heroId } = await complete({ scheduledFromTime: "10:00", couponCode: "FINAL10" });
  const plan = await send("/demo/packages", {
    name: "Two visits",
    serviceId: 1,
    visits: 2,
    days: 30,
    price: 2500,
  });
  const pass = await send(
    "/demo/packages/purchase",
    { planId: plan.id, customerId: c.id, version: 1 },
    "POST",
    "journey",
  );
  await complete({ scheduledFromTime: "14:00", passId: pass.id });
  const pack = await get("/bookings/packages/" + pass.id);
  check(pack.usedVisits === 1 && pack.left === 1, "package usage");
  check(
    (await get("/stats/home/scheduled", { from: tomorrow, to: tomorrow })).packageVisits === 1,
    "scheduled package visit",
  );
  const exp = await send("/expenses", {
    cityId: 1,
    bookingId: b.id,
    expenseDate: indiaDay(),
    category: "Travel",
    amount: 125.45,
    note: "Local journey",
  });
  await login(2);
  await send("/expenses/" + exp.id + "/approve", { version: 1 }, "PATCH");
  await send("/demo/expenses/" + exp.id + "/paid", {}, "PATCH");
  await login(1);
  await send("/payments", { bookingId: b.id, method: "CASH", amount: 1349.1, status: "PAID" });
  const payment = (await get("/demo/payments", { bookingId: b.id }))[0];
  const cash = "/demo/cash/" + payment.id;
  await login(2);
  await send(cash + "/collect");
  await send(cash + "/verify");
  await send("/cash-collection/settle", { heroId, bookingIds: [b.id] });
  await login(1);
  const after = await get("/stats/home/bookings");
  check(
    after.counts.completed === before.counts.completed + 2 &&
      Math.round((after.money.completedCash - before.money.completedCash) * 100) === 134910,
    "home receipts",
  );
  const report = async (kind) => (await get("/demo/reports", { kind })).rows;
  const find = async (kind, prefix) => (await report(kind)).find((v) => v.item.startsWith(prefix + " ·"));
  const claim = await find("expenses", "EX-" + exp.id);
  check(claim.status === "APPROVED" && claim.value === 12545, "expense report");
  const receipt = await find("collections", "TX-" + payment.id);
  check(receipt.status === "SETTLED" && receipt.value === 134910, "collection report");
  const customer = await find("customers", name);
  check(customer.value === 2 && customer.amount === 134910, "customer history");
  const inv = "/invoices/registry/" + b.id;
  const invoice = await get(inv);
  check(
    invoice.status === "PAID" &&
      invoice.amount === 1349.1 &&
      invoice.totalPaid === invoice.amount &&
      invoice.discountTotal === 149.9,
    "paid invoice",
  );
  const revenue = await find("sales", invoice.invoiceNumber);
  check(revenue.amount === 134910 && revenue.value === 134910, "billed report");
  const pdf = (await api.get(inv + "/pdf", { responseType: "blob" })).data;
  const long = invoicePdf(
    {
      ...(await get("/bookings/" + b.id)),
      serviceAddress: "17, Lotus Road, Patna, Bihar 800001 ".repeat(72),
    },
    invoice.invoiceNumber,
  );
  check((await long.text()).includes("Page 2 of"), "pagination");
  const encoded = (blob) =>
    new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.readAsDataURL(blob);
    });
  return {
    scopes,
    invoice: invoice.invoiceNumber,
    paid: invoice.totalPaid,
    approved: claim.value / 100,
    visits: pack.usedVisits,
    customerVisits: customer.value,
    pdf: await encoded(pdf),
    long: await encoded(long),
  };
}
