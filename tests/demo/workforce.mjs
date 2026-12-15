export async function workforce() {
  const { api, auth, indiaDay, shift, resetDataset } = window.lab;
  const check = (v, label) => {
    if (!v) throw Error(label);
  };
  const request = async (method, url, data, params) =>
    (await api.request({ url, method, data, params })).data.data;
  const read = (url, params) => request("GET", url, undefined, params);
  const post = (url, data) => request("POST", url, data);
  const patch = (url, data) => request("PATCH", url, data);
  const reject = async (call, status) =>
    check(
      await call.then(
        () => false,
        (e) => e.response?.status === status,
      ),
      "expected " + status,
    );
  const login = async (profileId) => {
    const result = await post("/auth/dashboard/login", { profileId });
    auth().setAuth(result.user, result.accessToken, "");
  };
  await resetDataset();
  await login(1);
  const today = indiaDay(),
    yesterday = shift(today, -1),
    tomorrow = shift(today, 1);
  const payload = {
    username: "fictional",
    name: "Demo Staff",
    role: "SUPERVISOR",
    department: "Operations",
    hubId: 1,
    joiningDate: yesterday,
  };
  const e = await post("/employees", payload),
    path = "/employees/" + e.id;
  await reject(post("/employees", payload), 409);
  await reject(post("/employees", { ...payload, username: "abc", role: "BAD" }), 422);
  await request("PUT", path, { name: "Test Person", version: 1 });
  await reject(request("PUT", path, { name: "Stale", version: 1 }), 409);
  check(
    (await read("/employees", { search: "test person", department: "Operations", hubId: 1 })).total === 1,
    "staff filter",
  );
  await patch(path + "/toggle");
  check(!(await read(path)).isActive, "disabled");
  await patch(path + "/toggle");
  await reject(patch("/employees/1/toggle"), 403);
  await login(5);
  await reject(read(path), 404);
  await reject(post("/employees", payload), 403);
  check((await read("/employees", { hubId: 1 })).total === 0, "staff scope");
  await login(7);
  await reject(read("/employees"), 403);
  await login(1);
  await request("PUT", "/employees/10", { name: "Edited Staff" });
  check(
    (await read("/hra/attendance", { userId: 10 })).records.every((row) => row.user.name === "Edited Staff"),
    "staff name on attendance",
  );
  const clock = "/hra/attendance";
  const initialMonth = await read("/hra/me/attendance");
  check(
    initialMonth.days.find((day) => day.date === today).outcome === "NOT_CHECKED_IN" &&
      initialMonth.summary.absent ===
        initialMonth.days.filter((day) => day.outcome === "ABSENT_MARKED").length,
    "unrecorded day counted as absent",
  );
  await reject(patch(clock + "/check-out"), 409);
  await post(clock + "/check-in", {});
  await reject(post(clock + "/check-in", {}), 409);
  const closed = await patch(clock + "/check-out", {});
  check(
    closed.checkOutAt && (await read(clock, { userId: 1, fromDate: today, toDate: today })).total === 1,
    "punch",
  );
  const correction = clock + "/" + closed.id + "/day";
  await reject(patch(correction, { dayOverride: "LATE", note: "invalid" }), 422);
  await patch(correction, { dayOverride: "HALF_DAY", note: "Demo correction" });
  check(
    (await read("/hra/me/attendance")).days.find((d) => d.date === today).outcome === "HALF_DAY",
    "personal correction",
  );
  check((await read("/employees/1")).attendance[0].status === "HALF_DAY", "employee history");
  await login(5);
  await reject(read(clock + "/staff/1/month"), 404);
  check((await read(clock, { userId: 1 })).total === 0, "attendance scope");
  await reject(patch(correction, { dayOverride: "ABSENT", note: "denied" }), 403);
  await login(7);
  await reject(read(clock), 403);
  await login(1);
  const mine = "/hra/me/leaves",
    team = "/hra/leaves",
    leave = { type: "CASUAL", reason: "Vacation", fromDate: today, toDate: today };
  await login(2);
  const first = await post(mine, leave);
  await reject(post(mine, { ...leave, isHalfDay: true }), 501);
  await reject(post(mine, leave), 409);
  await reject(post(mine, { ...leave, toDate: yesterday }), 422);
  const decide = team + "/" + first.id + "/review";
  await reject(patch(decide, { status: "APPROVED" }), 403);
  await login(5);
  check((await read(team, { userId: 2 })).total === 0, "leave scope");
  await login(4);
  check((await read(team, { status: "PENDING", userId: 2 })).total === 1, "queue");
  await patch(decide, { status: "APPROVED" });
  await reject(patch(decide, { status: "REJECTED" }), 409);
  await login(2);
  await reject(post(clock + "/check-in", {}), 409);
  check((await read(clock + "/today")).status === "ON_LEAVE", "availability");
  check((await read("/hra/me/leave-balances"))[0].used === 1, "balances");
  const upcoming = { ...leave, fromDate: tomorrow, toDate: tomorrow };
  const second = await post(mine, upcoming);
  await patch(mine + "/" + second.id + "/cancel");
  const third = await post(mine, upcoming);
  await login(1);
  await patch(team + "/" + third.id + "/review", { status: "REJECTED" });
  check((await read(team, { status: "REJECTED" })).total === 1, "rejection");
  const capacity = "/capacity-groups/daily",
    day = { hubId: 1, fromDate: tomorrow, toDate: tomorrow };
  await reject(read(capacity, { ...day, toDate: yesterday }), 422);
  const job = await post("/bookings", {
    customerId: 1,
    cityId: 1,
    items: [{ serviceId: 4 }],
    scheduledDate: tomorrow,
    scheduledFromTime: "11:00",
  });
  const plan = async () => (await read(capacity, day)).daily[0];
  const before = await plan(),
    heroId = before.queue.find((b) => b.id === job.id).eligible[0];
  const free = (r) => r.heroes.find((h) => h.id === heroId).free.length;
  const jobPath = "/bookings/" + job.id;
  await patch(jobPath + "/assign", { heroId, version: 1 });
  check(free(before) - free(await plan()) === 1, "capacity after assignment");
  await login(5);
  check((await read(capacity, day)).daily.length === 0, "capacity scope");
  await login(4);
  await reject(read(capacity, day), 403);
  await login(1);
  const performance = "/hero-performance/admin",
    period = { fromDate: today, toDate: today, heroId };
  const stats = async () => (await read(performance, period)).records[0];
  const initial = await stats();
  await patch(jobPath + "/work-status", { status: "COMPLETED", reason: "Confirmed" });
  const after = await stats();
  check(
    after.revenue === initial.revenue + 3699 &&
      after.projected === 100 &&
      after.booking.completedCount === initial.booking.completedCount + 1,
    "daily tier",
  );
  const cancel = await post("/bookings", {
    customerId: 1,
    cityId: 1,
    items: [{ serviceId: 4 }],
    scheduledDate: tomorrow,
    scheduledFromTime: "12:00",
  });
  await patch("/bookings/" + cancel.id + "/assign", { heroId, version: 1 });
  await patch("/bookings/" + cancel.id + "/cancel", { reason: "Requested" });
  check((await stats()).booking.cancelledCount === initial.booking.cancelledCount + 1, "cancelled");
  await reject(read(performance, { month: 13 }), 422);
  await login(5);
  check((await read(performance, { hubId: 1 })).summary.heroes === 0, "performance scope");
  await login(7);
  await reject(read(performance), 403);
  await login(1);
  const pay = "/payroll/EMPLOYEE/" + e.id,
    master = "/incentive-rules/master";
  await patch("/payroll/HERO/1/salary", { monthlySalary: 26000 });
  check(
    (await read("/payroll/heroes", { hubId: 1 })).some((h) => h.id === 1 && h.monthlySalary === 26000),
    "Hero pay setting",
  );
  await patch(pay + "/salary", { monthlySalary: 31500 });
  await reject(patch(pay + "/salary", { monthlySalary: -1 }), 422);
  check(
    (await read("/payroll/employees", { hubId: 1 })).some(
      (a) => a.id === e.id && a.name === "Test Person" && a.monthlySalary === 31500,
    ),
    "salary",
  );
  const comp = await post(pay + "/components", { name: "Travel", amount: 500, type: "ALLOWANCE" });
  const component = "/payroll/components/" + comp.id;
  await patch(component, { amount: 650 });
  check((await read(pay + "/components"))[0].amount === 650, "manual component");
  await request("DELETE", component);
  check((await read(pay + "/components")).length === 0, "component removed");
  await request("PUT", master, { enabled: false });
  check((await stats()).projected === 0, "disabled incentives");
  await request("PUT", master, { enabled: true });
  await reject(post(pay + "/generate", { month: 1, year: 2026 }), 501);
  await login(4);
  check(
    (await read("/payroll/heroes", { hubId: 1 })).every((h) => h.hub.id === 1),
    "payroll hub",
  );
  await reject(patch(pay + "/salary", { monthlySalary: 100 }), 403);
  await login(5);
  await reject(read("/payroll/employees"), 403);
  await login(1);
  return { path, day, heroId, jobPath, period };
}
export async function workforceReload({ path, day, heroId, jobPath, period }) {
  const { api } = window.lab;
  if ((await api.get("/hra/attendance/today")).data.data.status !== "HALF_DAY")
    throw Error("punch persistence");
  if ((await api.get("/hra/leaves", { params: { status: "APPROVED" } })).data.data.total !== 1)
    throw Error("leave persistence");
  if (
    !(await api.get("/capacity-groups/daily", { params: day })).data.data.daily[0].heroes
      .find((h) => h.id === heroId)
      .work.some((b) => "/bookings/" + b.id === jobPath)
  )
    throw Error("capacity persistence");
  if ((await api.get("/hero-performance/admin", { params: period })).data.data.records[0].revenue < 3699)
    throw Error("performance persistence");
  if (
    !(await api.get("/payroll/employees")).data.data.some(
      (e) => e.username === "fictional" && e.monthlySalary === 31500,
    )
  )
    throw Error("Payroll persistence");
  if ((await api.get(path)).data.data.name !== "Test Person") throw Error("Staff persistence");
}
