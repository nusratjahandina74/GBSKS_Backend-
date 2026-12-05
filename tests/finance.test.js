import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { request, app, connect, disconnect, makeSchool, makeUser, makeStudent, login, auth } from "./helpers/setup.js";

// Legacy /api/fees + /api/invoices endpoints. Centralised finance: ONLY the superAdmin may use them, always on ONE
// explicitly selected school (?schoolId=/body.schoolId); the school admin gets 403 and a missing school gets 400.
let A, B, stuA, tokAdminA, tokRoot, Invoice, Payment;
const mk = (o = {}) => Invoice.create({ schoolId: A._id, studentId: stuA._id, amount: 1000, dueDate: new Date(), month: "2026-01", type: "tuition", ...o });
const sa = (o = {}) => ({ schoolId: String(A._id), ...o });

before(async () => {
  await connect();
  Invoice = (await import("../src/models/Invoice.js")).default; Payment = (await import("../src/models/Payment.js")).default;
  A = await makeSchool("Fin-A"); B = await makeSchool("Fin-B");
  stuA = await makeStudent(A._id, { classRoll: 1 });
  await makeUser("schoolAdmin", A._id, "fa@x.test"); await makeUser("superAdmin", null, "fin-root@x.test");
  tokAdminA = (await login("fa@x.test")).token; tokRoot = (await login("fin-root@x.test")).token;
  await Invoice.syncIndexes().catch(() => {});
});
after(disconnect);

test("school admin is locked out of every fee / invoice write and read (403)", async () => {
  const inv = await mk({ month: "2025-12" });
  assert.equal((await request(app).patch(`/api/invoices/${inv._id}/status`).set(auth(tokAdminA)).send({ status: "paid" })).status, 403);
  assert.equal((await request(app).post("/api/fees/pay").set(auth(tokAdminA)).send({ studentId: String(stuA._id), month: "2025-12", amountPaid: 10 })).status, 403);
  assert.equal((await request(app).post("/api/fees/set").set(auth(tokAdminA)).send({ className: "Class 8", month: "2026-01", amount: 1 })).status, 403);
  assert.equal((await request(app).get("/api/invoices").set(auth(tokAdminA))).status, 403);
  assert.equal((await request(app).get("/api/fees-dues/invoices").set(auth(tokAdminA))).status, 403);
  assert.equal((await request(app).get("/api/fees-dues/fee-heads").set(auth(tokAdminA))).status, 403);
  assert.equal((await request(app).post("/api/fees-dues/payments/collect").set(auth(tokAdminA)).send({})).status, 403);
  assert.equal((await request(app).get("/api/fees-dues/config").set(auth(tokAdminA))).status, 403);
  assert.equal((await request(app).get("/api/fees-dues/saas/subscriptions").set(auth(tokRoot))).status, 404, "subscription plans are removed");
  assert.equal((await Invoice.findById(inv._id)).status, "pending");
});

test("superAdmin must select a school (400 SCHOOL_REQUIRED) and an unknown school is 404", async () => {
  const none = await request(app).get("/api/fees-dues/fee-heads").set(auth(tokRoot));
  assert.equal(none.status, 400); assert.equal(none.body.code, "SCHOOL_REQUIRED");
  assert.equal((await request(app).get("/api/fees-dues/fee-heads").query({ schoolId: "not-an-id" }).set(auth(tokRoot))).status, 400);
  assert.equal((await request(app).get("/api/fees-dues/fee-heads").query({ schoolId: "64b7f0f0f0f0f0f0f0f0f0f0" }).set(auth(tokRoot))).status, 404);
});

test("superAdmin on school B cannot touch school A's invoice (tenant context forces school_id)", async () => {
  const inv = await mk({ month: "2026-02" });
  const r = await request(app).patch(`/api/invoices/${inv._id}/status`).set(auth(tokRoot)).send({ status: "paid", schoolId: String(B._id) });
  assert.equal(r.status, 404);
  assert.equal((await Invoice.findById(inv._id)).status, "pending");
  const ok = await request(app).patch(`/api/invoices/${inv._id}/status`).set(auth(tokRoot)).send(sa({ status: "overdue" }));
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
});

test("C06: cannot attach a foreign paymentId, and a Payment-backed paid invoice cannot be re-opened", async () => {
  const inv = await mk({ month: "2026-03" });
  const foreign = await Payment.create({ schoolId: B._id, studentId: stuA._id, month: "2026-03", amountPaid: 1, method: "cash" });
  const bad = await request(app).patch(`/api/invoices/${inv._id}/status`).set(auth(tokRoot)).send(sa({ status: "paid", paymentId: String(foreign._id) }));
  assert.equal(bad.status, 400);
  const mine = await Payment.create({ schoolId: A._id, studentId: stuA._id, month: "2026-03", amountPaid: 1000, method: "cash" });
  assert.equal((await request(app).patch(`/api/invoices/${inv._id}/status`).set(auth(tokRoot)).send(sa({ status: "paid", paymentId: String(mine._id) }))).status, 200);
  assert.equal((await request(app).patch(`/api/invoices/${inv._id}/status`).set(auth(tokRoot)).send(sa({ status: "pending" }))).status, 409);
});

test("H05: manual payFee keeps Invoice and Payment in sync (partial then full)", async () => {
  const inv = await mk({ month: "2026-04" });
  const body = (amountPaid, extra = {}) => sa({ studentId: String(stuA._id), month: "2026-04", amountPaid, method: "cash", ...extra });
  const p1 = await request(app).post("/api/fees/pay").set(auth(tokRoot)).send(body(400));
  assert.equal(p1.status, 201, JSON.stringify(p1.body));
  let cur = await Invoice.findById(inv._id);
  assert.equal(cur.status, "pending"); assert.equal(cur.paidAmount, 400);
  assert.equal((await request(app).post("/api/fees/pay").set(auth(tokRoot)).send(body(700))).status, 400, "overpayment must be rejected");
  assert.equal((await request(app).post("/api/fees/pay").set(auth(tokRoot)).send(body(600))).status, 201);
  cur = await Invoice.findById(inv._id);
  assert.equal(cur.status, "paid"); assert.equal(cur.paidAmount, 1000); assert.ok(cur.paymentId);
  assert.equal(await Payment.countDocuments({ invoiceId: inv._id }), 2);
});

test("payFee validation: zero/negative/NaN amount and a student of another school are rejected", async () => {
  for (const amountPaid of [0, -5, "abc"]) {
    const r = await request(app).post("/api/fees/pay").set(auth(tokRoot)).send(sa({ studentId: String(stuA._id), month: "2026-04", amountPaid }));
    assert.equal(r.status, 400);
  }
  const foreign = await request(app).post("/api/fees/pay").set(auth(tokRoot)).send({ schoolId: String(B._id), studentId: String(stuA._id), month: "2026-04", amountPaid: 10 });
  assert.equal(foreign.status, 404);
});

test("H14: duplicate tuition invoice for the same student+month is blocked by the DB", async () => {
  await mk({ month: "2026-09" });
  await assert.rejects(() => mk({ month: "2026-09" }), /E11000|duplicate/i);
  await mk({ month: "2026-09", type: "exam" }); // other types may repeat
});
