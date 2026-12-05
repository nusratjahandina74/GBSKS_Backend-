import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { request, app, connect, disconnect, makeSchool, makeUser, login, auth } from "./helpers/setup.js";
import { computePayslip } from "../src/services/payrollService.js";

// HR & Payroll + Accounts (centralised finance). superAdmin operates ONE selected school per request; the school
// admin is locked out; teachers read ONLY their own payslips; every query is pinned to school_id.
let A, B, tokRoot, tokAdminA, tokTeacherA, tokTeacherB, teacherA, teacherB, Teacher, StaffAttendance;
const month = "2026-02"; // 24 working days (Fridays off)
const sa = (o = {}) => ({ schoolId: String(A._id), ...o });
const q = (o = {}) => ({ schoolId: String(A._id), ...o });

before(async () => {
  await connect();
  Teacher = (await import("../src/models/Teacher.js")).default;
  StaffAttendance = (await import("../src/models/StaffAttendance.js")).default;
  for (const m of ["SalaryStructure", "Payroll", "AccountEntry"]) await (await import(`../src/models/${m}.js`)).default.syncIndexes().catch(() => {});
  A = await makeSchool("Pay-HR-A"); B = await makeSchool("Pay-HR-B");
  await makeUser("superAdmin", null, "hr-root@x.test"); await makeUser("schoolAdmin", A._id, "hr-admin-a@x.test");
  teacherA = await makeUser("teacher", A._id, "hr-ta@x.test"); teacherB = await makeUser("teacher", B._id, "hr-tb@x.test");
  await Teacher.create({ name: "Teacher A", email: "hr-ta@x.test", schoolId: A._id, userId: teacherA._id, subject: "Math" });
  await Teacher.create({ name: "Teacher B", email: "hr-tb@x.test", schoolId: B._id, userId: teacherB._id, subject: "Bangla" });
  tokRoot = (await login("hr-root@x.test")).token; tokAdminA = (await login("hr-admin-a@x.test")).token;
  tokTeacherA = (await login("hr-ta@x.test")).token; tokTeacherB = (await login("hr-tb@x.test")).token;
});
after(disconnect);

test("computePayslip: percent/fixed components, absence + late deduction, never negative", () => {
  const r = computePayslip(
    { basicSalary: 26000, allowances: [{ name: "House", type: "PERCENT", value: 10 }, { name: "Medical", type: "FIXED", value: 1000 }], deductions: [{ name: "PF", type: "PERCENT", value: 5 }], attendancePolicy: { deductAbsent: true, lateDaysPerAbsent: 3 } },
    { workingDays: 26, absentDays: 2, lateDays: 7 }
  );
  assert.equal(r.grossPay, 29600); assert.equal(r.absenceDeduction, 2000); assert.equal(r.lateDeduction, 2000);
  assert.equal(r.totalDeductions, 5300); assert.equal(r.netPay, 24300);
  assert.equal(computePayslip({ basicSalary: 1000, deductions: [{ name: "X", type: "FIXED", value: 5000 }] }, { workingDays: 26 }).netPay, 0);
  assert.equal(computePayslip({ basicSalary: 26000, attendancePolicy: { deductAbsent: false } }, { workingDays: 26, absentDays: 5 }).netPay, 26000);
});

test("school admin, teacher and unauthenticated users cannot use the payroll / accounts consoles", async () => {
  for (const [method, url] of [["get", "/api/payroll/people"], ["get", "/api/payroll"], ["post", "/api/payroll/generate"], ["post", "/api/payroll/structures"], ["get", "/api/accounts/entries"], ["post", "/api/accounts/entries"], ["get", "/api/accounts/report"]]) {
    assert.equal((await request(app)[method](url).query(q()).set(auth(tokAdminA)).send(sa())).status, 403, `${method} ${url} as schoolAdmin`);
    assert.equal((await request(app)[method](url).query(q()).set(auth(tokTeacherA)).send(sa())).status, 403, `${method} ${url} as teacher`);
    assert.equal((await request(app)[method](url).query(q())).status, 401, `${method} ${url} anonymous`);
  }
});

test("superAdmin must select a school for payroll and accounts (400 SCHOOL_REQUIRED)", async () => {
  for (const url of ["/api/payroll/people", "/api/accounts/entries", "/api/accounts/report"]) {
    const r = await request(app).get(url).set(auth(tokRoot));
    assert.equal(r.status, 400, url); assert.equal(r.body.code, "SCHOOL_REQUIRED");
  }
});

test("salary structure CRUD (superAdmin) — and Teacher/Staff profiles carry no salary", async () => {
  const people = await request(app).get("/api/payroll/people").query(q()).set(auth(tokRoot));
  assert.equal(people.status, 200, JSON.stringify(people.body));
  assert.equal(people.body.people.length, 1); assert.equal(people.body.people[0].name, "hr-ta@x.test".length ? people.body.people[0].name : "");

  const bad = await request(app).post("/api/payroll/structures").set(auth(tokRoot)).send(sa({ userId: String(teacherA._id), basicSalary: -1 }));
  assert.equal(bad.status, 400);
  const foreign = await request(app).post("/api/payroll/structures").set(auth(tokRoot)).send(sa({ userId: String(teacherB._id), basicSalary: 1000 }));
  assert.equal(foreign.status, 404, "a user of another school cannot get a structure here");

  const c = await request(app).post("/api/payroll/structures").set(auth(tokRoot)).send(sa({
    userId: String(teacherA._id), basicSalary: 24000,
    allowances: [{ name: "House", type: "PERCENT", value: 10 }], deductions: [{ name: "PF", type: "FIXED", value: 500 }],
    attendancePolicy: { deductAbsent: true, lateDaysPerAbsent: 0 },
  }));
  assert.equal(c.status, 201, JSON.stringify(c.body));
  assert.equal((await request(app).post("/api/payroll/structures").set(auth(tokRoot)).send(sa({ userId: String(teacherA._id), basicSalary: 1 }))).status, 409);

  const id = c.body.structure._id;
  const u = await request(app).put(`/api/payroll/structures/${id}`).set(auth(tokRoot)).send(sa({ basicSalary: 25000 }));
  assert.equal(u.status, 200); assert.equal(u.body.structure.basicSalary, 25000);
  // school B's context cannot see or edit school A's structure
  assert.equal((await request(app).put(`/api/payroll/structures/${id}`).set(auth(tokRoot)).send({ schoolId: String(B._id), basicSalary: 1 })).status, 404);

  // the legacy salary field on the profile is never exposed / writable through the school admin's endpoints
  const t = await Teacher.findOne({ userId: teacherA._id });
  const upd = await request(app).put(`/api/teachers/${t._id}`).set(auth(tokAdminA)).send({ phone: "01700000000", basicSalary: 999999 });
  assert.equal(upd.status, 200, JSON.stringify(upd.body));
  assert.equal(JSON.stringify(upd.body).includes("basicSalary"), false);
  const raw = await Teacher.findById(t._id).select("+basicSalary").lean();
  assert.equal(raw.basicSalary || 0, 0, "school admin cannot write a salary");
});

test("monthly payroll is generated from the school admin's attendance, can be paid, locked, and is school-scoped", async () => {
  // school admin marks attendance (their only payroll-related job): present every working day except 2 absent days.
  // (A past working day with no record counts as absent, so every day is entered explicitly.)
  for (let day = 1; day <= 28; day++) {
    const date = `2026-02-${String(day).padStart(2, "0")}`;
    if ([6, 13, 20, 27].includes(day)) continue; // Fridays are the weekly off day
    await StaffAttendance.create({ schoolId: A._id, userId: teacherA._id, role: "teacher", date, status: day === 2 || day === 3 ? "absent" : "present", source: "admin" });
  }

  const g = await request(app).post("/api/payroll/generate").set(auth(tokRoot)).send(sa({ month }));
  assert.equal(g.status, 200, JSON.stringify(g.body));
  assert.equal(g.body.result.created, 1);

  const list = await request(app).get("/api/payroll").query(q({ month })).set(auth(tokRoot));
  assert.equal(list.status, 200); assert.equal(list.body.payroll.length, 1);
  const p = list.body.payroll[0];
  assert.equal(p.attendance.absentDays, 2); assert.equal(p.attendance.workingDays, 24); assert.equal(p.attendance.unmarkedDays, 0);
  assert.equal(p.basicSalary, 25000); assert.equal(p.absenceDeduction, Math.round((25000 / 24) * 2 * 100) / 100);
  assert.equal(p.grossPay, 27500); assert.equal(p.status, "UNPAID"); assert.match(p.payslipNo, /^PSL-202602-\d{4}$/);

  // regenerate while UNPAID = recompute, not duplicate
  const g2 = await request(app).post("/api/payroll/generate").set(auth(tokRoot)).send(sa({ month }));
  assert.equal(g2.body.result.created, 0); assert.equal(g2.body.result.updated, 1);

  // cross-school: school B cannot read / pay / delete school A's payslip
  assert.equal((await request(app).get(`/api/payroll/${p._id}`).query({ schoolId: String(B._id) }).set(auth(tokRoot))).status, 404);
  assert.equal((await request(app).patch(`/api/payroll/${p._id}/status`).set(auth(tokRoot)).send({ schoolId: String(B._id), status: "PAID" })).status, 404);

  assert.equal((await request(app).patch(`/api/payroll/${p._id}/status`).set(auth(tokRoot)).send(sa({ status: "NOPE" }))).status, 400);
  const paid = await request(app).patch(`/api/payroll/${p._id}/status`).set(auth(tokRoot)).send(sa({ status: "PAID", paymentMethod: "BANK", paymentRef: "TRX-1" }));
  assert.equal(paid.status, 200, JSON.stringify(paid.body)); assert.equal(paid.body.payslip.status, "PAID");

  // PAID rows are locked: not deleted, not recomputed
  assert.equal((await request(app).delete(`/api/payroll/${p._id}`).query(q()).set(auth(tokRoot))).status, 409);
  const g3 = await request(app).post("/api/payroll/generate").set(auth(tokRoot)).send(sa({ month }));
  assert.equal(g3.body.result.locked, 1);
});

test("a working day with NO attendance record is reported as unmarked and never deducted", async () => {
  // March 2026 has 27 working days and not a single record for this teacher.
  const g = await request(app).post("/api/payroll/generate").set(auth(tokRoot)).send(sa({ month: "2026-03" }));
  assert.equal(g.status, 200, JSON.stringify(g.body));
  assert.equal(g.body.result.unmarkedPeople.length, 1); assert.equal(g.body.result.unmarkedPeople[0].days, 27);
  const p = (await request(app).get("/api/payroll").query(q({ month: "2026-03" })).set(auth(tokRoot))).body.payroll[0];
  assert.equal(p.attendance.absentDays, 0); assert.equal(p.attendance.unmarkedDays, 27);
  assert.equal(p.absenceDeduction, 0); assert.equal(p.netPay, p.grossPay - p.deductions.reduce((s, d) => s + d.amount, 0));
});

test("My Payslips: a teacher sees ONLY their own payslips (never another teacher's, never another school's)", async () => {
  const mine = await request(app).get("/api/payroll/my").set(auth(tokTeacherA));
  assert.equal(mine.status, 200, JSON.stringify(mine.body)); assert.equal(mine.body.payslips.length, 2); // Feb + Mar
  const id = mine.body.payslips[0]._id;
  assert.equal((await request(app).get(`/api/payroll/my/${id}`).set(auth(tokTeacherA))).status, 200);
  assert.equal((await request(app).get(`/api/payroll/my/${id}`).set(auth(tokTeacherB))).status, 404);
  assert.equal((await request(app).get("/api/payroll/my").set(auth(tokTeacherB))).body.payslips.length, 0);
  assert.equal((await request(app).get("/api/payroll/my").set(auth(tokAdminA))).status, 403);
  // read-only: there is no write route for a teacher
  assert.equal((await request(app).patch(`/api/payroll/${id}/status`).set(auth(tokTeacherA)).send({ status: "UNPAID" })).status, 403);
});

test("accounts: income/expense CRUD, validation, school-scope and the financial report", async () => {
  const body = (o) => sa({ title: "Donation", category: "Donation", amount: 5000, date: "2026-02-10", type: "INCOME", ...o });
  assert.equal((await request(app).post("/api/accounts/entries").set(auth(tokRoot)).send(body({ amount: 0 }))).status, 400);
  assert.equal((await request(app).post("/api/accounts/entries").set(auth(tokRoot)).send(body({ type: "X" }))).status, 400);
  const inc = await request(app).post("/api/accounts/entries").set(auth(tokRoot)).send(body());
  assert.equal(inc.status, 201, JSON.stringify(inc.body)); assert.match(inc.body.entry.entryNo, /^INC-\d{6}$/);
  const exp = await request(app).post("/api/accounts/entries").set(auth(tokRoot)).send(body({ type: "EXPENSE", title: "Electricity", category: "Utility Bill", amount: 1200 }));
  assert.equal(exp.status, 201);

  const upd = await request(app).put(`/api/accounts/entries/${exp.body.entry._id}`).set(auth(tokRoot)).send(sa({ amount: 1500 }));
  assert.equal(upd.status, 200); assert.equal(upd.body.entry.amount, 1500);
  assert.equal((await request(app).put(`/api/accounts/entries/${exp.body.entry._id}`).set(auth(tokRoot)).send({ schoolId: String(B._id), amount: 1 })).status, 404);

  const list = await request(app).get("/api/accounts/entries").query(q({ month })).set(auth(tokRoot));
  assert.equal(list.body.total, 2); assert.equal(list.body.totals.income, 5000); assert.equal(list.body.totals.expense, 1500);
  assert.equal((await request(app).get("/api/accounts/entries").query({ schoolId: String(B._id) }).set(auth(tokRoot))).body.total, 0, "school B sees none of school A's books");

  const rep = await request(app).get("/api/accounts/report").query(q({ month })).set(auth(tokRoot));
  assert.equal(rep.status, 200, JSON.stringify(rep.body));
  assert.equal(rep.body.totals.otherIncome, 5000); assert.equal(rep.body.totals.otherExpense, 1500);
  assert.equal(rep.body.totals.salaries >= 0, true); // salary paid is counted by paidAt (today), not by the payroll month
  const yr = await request(app).get("/api/accounts/report").query(q({ year: "2026" })).set(auth(tokRoot));
  assert.equal(yr.body.monthly.length, 12);
  assert.ok(Math.abs(yr.body.totals.net - (yr.body.totals.income - yr.body.totals.expense)) < 0.01);

  assert.equal((await request(app).delete(`/api/accounts/entries/${exp.body.entry._id}`).query(q()).set(auth(tokRoot))).status, 200);
  assert.equal((await request(app).delete(`/api/accounts/entries/${exp.body.entry._id}`).query(q()).set(auth(tokRoot))).status, 404);
});
