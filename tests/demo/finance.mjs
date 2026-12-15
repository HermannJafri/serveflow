export async function finance() {
  const { api, auth, shift, indiaDay, resetDataset, withDataset } = window.lab;
  const ok = (pass, msg) => {
    if (!pass) throw Error(msg);
  };
  const call = async (method, url, data, params, headers) =>
    (await api.request({ method, url, data, params, headers })).data.data;
  const get = (url, params) => call("GET", url, undefined, params);
  const post = (url, data, headers) => call("POST", url, data, undefined, headers);
  const patch = (url, data) => call("PATCH", url, data);
  const reject = async (p, status) =>
    ok(
      await p.then(
        () => false,
        (e) => e.response?.status === status,
      ),
      "expected " + status,
    );
  const login = async (profileId) => {
    const r = await post("/auth/dashboard/login", { profileId });
    auth().setAuth(r.user, r.accessToken, "");
  };
  const concurrent = async (fn) => {
    const v = await Promise.allSettled([fn(), fn()]);
    ok(
      v.filter((x) => x.status === "fulfilled").length === 1 &&
        v.find((x) => x.status === "rejected").reason.response.status === 409,
      "concurrent write",
    );
  };
  await resetDataset();
  await login(1);
  const today = indiaDay(),
    tomorrow = shift(today, 1);
  const b = await post("/bookings", {
    customerId: 1,
    cityId: 1,
    items: [{ serviceId: 1 }],
    scheduledDate: tomorrow,
    scheduledFromTime: "11:00",
  });
  const path = "/bookings/" + b.id;
  const heroId = (await get(path + "/eligible-heroes")).heroes[0].id;
  await patch(path + "/assign", { heroId });
  await patch(path + "/work-status", { status: "COMPLETED", reason: "Demo visit" });
  const pay = { bookingId: b.id, method: "CASH", amount: 1000, status: "PAID" };
  const payments = () => get("/demo/payments", { bookingId: b.id });
  await reject(post("/payments", { ...pay, amount: 0.001 }), 422);
  await concurrent(() => post("/payments", pay, { "Idempotency-Key": "demo-test" }));
  const cash = (await payments())[0];
  const registry = "/invoices/registry",
    invoice = registry + "/" + b.id;
  const partial = await get(invoice);
  ok(
    partial.status === "PARTIALLY_PAID" &&
      partial.totalPaid === 1000 &&
      partial.amount === 1499 &&
      partial.items[0].total === 1499,
    "partial invoice",
  );
  const pdf = (await api.get(invoice + "/pdf", { responseType: "blob" })).data;
  ok(pdf.type === "application/pdf" && (await pdf.text()).includes("Balance    INR 499.00"), "partial PDF");
  await reject(get(registry, { dateFrom: tomorrow, dateTo: today }), 422);
  ok(cash.balance === 49900 && cash.stage === "WITH_HERO", "partial cash");
  await reject(post("/demo/payments/" + cash.id + "/settle"), 409);
  await reject(post("/payments", { ...pay, amount: 499.01 }), 409);
  const online = await post("/payments", { ...pay, method: "UPI", amount: 499, reference: "demo-upi" });
  await reject(post("/payments", { ...pay, method: "UPI", amount: 499, reference: "demo-upi" }), 409);
  const settle = "/demo/payments/" + online.id + "/settle";
  await concurrent(() => post(settle));
  ok(
    (await get(path)).paymentStatus === "PAID" && (await payments()).every((p) => p.balance === 0),
    "payment total",
  );
  await login(5);
  ok((await payments()).length === 0, "payment scope");
  await login(7);
  await reject(get("/demo/payments"), 403);
  await login(1);
  const handover = "/demo/cash/" + cash.id;
  const pending = async () =>
    Math.round(
      (await get("/cash-collection/pending", { from: today, to: today, hubId: 1 })).totalPending * 100,
    );
  const before = await pending();
  const summary = await get("/cash-collection/summary", { bookingId: b.id });
  ok(
    summary.totals.total === 1499 && summary.totals.cash === 1000 && summary.totals.online === 499,
    "daily total",
  );
  await reject(post(handover + "/verify"), 409);
  await reject(post("/demo/cash/" + online.id + "/collect"), 409);
  await login(5);
  await reject(post(handover + "/collect"), 403);
  await reject(get("/cash-collection/pending/" + heroId), 404);
  await login(2);
  ok(
    (await get("/cash-collection/pending/" + heroId)).some((x) => x.id === b.id && x.owed === 1000),
    "hero outstanding",
  );
  await concurrent(() => post(handover + "/collect"));
  ok((await pending()) === before - 100000, "Home updated once");
  const group = { heroId, bookingIds: [b.id] };
  await reject(post("/cash-collection/settle", group), 409);
  await post(handover + "/verify");
  await reject(post(handover + "/verify"), 409);
  await concurrent(() => post("/cash-collection/settle", group));
  ok(
    (await payments()).every((p) => p.settled) &&
      (await get(path)).payments.every((p) => p.notes === "SETTLED"),
    "booking reconciliation",
  );
  await login(1);
  const full = await get(invoice);
  ok(
    full.totalPaid === full.amount && full.transactions.length === 2 && full.status === "PAID",
    "invoice totals",
  );
  ok(
    (await get(registry, { search: full.invoiceNumber, bookingId: b.id, status: "PAID" })).total === 1,
    "invoice lookup",
  );
  await login(5);
  await reject(get(invoice), 404);
  await login(4);
  await reject(get(registry), 403);
  await login(1);
  const expense = {
    cityId: 1,
    bookingId: b.id,
    expenseDate: today,
    category: "Travel",
    amount: 125.45,
    note: "Demo receipt",
  };
  const claim = await post("/expenses", expense);
  const claimPath = "/expenses/" + claim.id;
  await reject(post("/expenses", { ...expense, cityId: 2 }), 422);
  await reject(post("/expenses", { ...expense, amount: -10 }), 422);
  await patch("/demo" + claimPath + "/edit", { version: 1, amount: 126.25 });
  await reject(patch("/demo" + claimPath + "/edit", { version: 1, amount: 8 }), 409);
  await login(5);
  await reject(patch(claimPath + "/approve"), 404);
  ok(!(await get("/expenses", { cityId: 1 })).total, "claim scope");
  await login(7);
  await reject(get("/expenses"), 403);
  await login(2);
  await reject(patch(claimPath + "/approve", { version: 1 }), 409);
  await concurrent(() => patch(claimPath + "/approve", { version: 2 }));
  await concurrent(() => patch("/demo" + claimPath + "/paid"));
  const claims = await get("/expenses", {
    from: today,
    to: today,
    search: "Demo receipt",
    category: "Travel",
    paymentStatus: "PAID",
  });
  ok(
    claims.total === 1 && claims.items[0].booking.id === b.id && claims.totals.APPROVED.amount === 126.25,
    "expense summary",
  );
  ok(
    (await get("/expenses/breakdown", { from: today, to: today })).byCategory.some(
      (c) => c.label === "Travel" && c.approved === 126.25,
    ),
    "expense report",
  );
  const r = await post("/expenses", expense);
  await patch("/expenses/" + r.id + "/reject", { reason: "Wrong date" });
  await reject(patch("/demo/expenses/" + r.id + "/paid"), 409);
  const withdrawn = await post("/expenses", expense);
  await patch("/expenses/me/" + withdrawn.id + "/cancel");
  await login(1);
  const advances = "/demo/staff-advances";
  const request = { subjectType: "EMPLOYEE", subjectId: 1, amount: 500.45, reason: "Staff test" };
  await reject(post(advances, { ...request, amount: -3 }, { "Idempotency-Key": "bad" }), 422);
  await login(5);
  await reject(post(advances, request, { "Idempotency-Key": "outside" }), 404);
  await login(4);
  await concurrent(() => post(advances, request, { "Idempotency-Key": "employee-test" }));
  const a = (await get(advances, { search: "Staff test", type: "EMPLOYEE" })).rows[0],
    ad = advances + "/" + a.id;
  await reject(patch(ad, { status: "APPROVED" }), 403);
  await login(1);
  await reject(patch(ad, { status: "DISBURSED" }), 409);
  await patch(ad, { status: "APPROVED" });
  await concurrent(() => patch(ad, { status: "DISBURSED" }));
  const payroll = async () => (await get("/payroll/employees")).find((e) => e.id === 1);
  ok(
    (await payroll()).outstandingAdvancePaise === 50045 && (await payroll()).monthlySalary === 54000,
    "payroll unchanged",
  );
  const hero = await post(
    advances,
    { ...request, subjectType: "HERO", subjectId: heroId },
    { "Idempotency-Key": "hero-test" },
  );
  await reject(patch(advances + "/" + hero.id, { status: "REJECTED" }), 422);
  await patch(advances + "/" + hero.id, { status: "REJECTED", note: "Test rejection" });
  await login(7);
  await reject(get(advances), 403);
  await login(1);
  const second = await post("/bookings", {
    customerId: 1,
    cityId: 1,
    items: [{ serviceId: 1 }],
    scheduledDate: tomorrow,
    scheduledFromTime: "13:00",
  });
  const micro = { ...pay, bookingId: second.id, amount: 0.01 };
  await concurrent(() => post("/payments", micro, { "Idempotency-Key": "repeat-one-paisa" }));
  const receipt = (await get("/demo/payments", { bookingId: second.id }))[0];
  ok(
    receipt.received === 1 && receipt.balance === 149899 && receipt.holderId === null,
    "idempotency independent of overpayment",
  );
  await reject(post("/demo/cash/" + receipt.id + "/collect"), 409);
  await concurrent(() => post("/payments", { ...micro, amount: 12.34, version: receipt.version }));
  await concurrent(() => post("/payments", { ...micro, amount: 25.5, reference: "Duplicated-reference" }));
  const unpaid = await get("/demo/payments", { bookingId: second.id });
  ok(unpaid.length === 3 && unpaid[0].balance === 146115, "duplicate reference and stale booking");
  const bad = await withDataset((db, gen, change) => {
    db.invoices[0].amountPaise += 1;
    change();
  }).catch((e) => e.code);
  ok(bad === "CORRUPT" && (await get(invoice)).totalPaid === 1499, "inconsistent invoice rolled back");
  return { path, bookingId: b.id };
}
export async function financeReload({ path, bookingId }) {
  const { api } = window.lab;
  const get = async (url, params) => (await api.get(url, { params })).data.data;
  if (
    !(await get("/demo/staff-advances", { status: "DISBURSED" })).rows.some(
      (a) => a.outstanding === 50045 && a.history.length === 3,
    )
  )
    throw Error("advance persistence");
  if ((await get("/expenses", { search: "Demo receipt", paymentStatus: "PAID" })).total !== 1)
    throw Error("expense persistence");
  if ((await get("/invoices/registry/" + bookingId)).totalPaid !== 1499) throw Error("invoice persistence");
  if (
    (await get(path)).paymentStatus !== "PAID" ||
    !(await get("/demo/payments", { bookingId })).every((p) => p.settled)
  )
    throw Error("payment persistence");
  await window.lab.resetDataset();
  if (
    !(await window.lab.withDataset(
      (db) =>
        db.schema === 6 &&
        db.bookings.length === 500 &&
        db.staffAdvances.length === 12 &&
        db.expenses.length === 45 &&
        !db.payments.some((p) => p.key),
    ))
  )
    throw Error("Financial reset");
}
