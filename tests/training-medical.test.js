import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { request, app, connect, disconnect, auth } from "./helpers/setup.js";
import { Identity, Role, Permission } from "../src/modules/core/models/index.js";
import { CORE_ROLES, CORE_PERMISSIONS } from "../src/modules/core/catalog.js";
import { CONNECTIONS, awaitConnection } from "../src/config/connections.js";
import { Trainee, Batch, Course, Certificate } from "../src/modules/training/models/index.js";
import { Patient, Bill, Discount, WelfareScheme } from "../src/modules/medical/models/index.js";

// Phase P2 — Training & Medical regression suite.
// Covers: branch-level isolation for both new projects (owner constraint 3),
// cross-project lockout, QR certificate/health-card verification and the welfare
// discount billing rules.

const PW = "Passw0rd-Test1";
let superTok, trainA, trainB, medA, medB, branchA, branchB;
const email = (s) => `${s}@p2.test`;
const login = async (mail, password = PW) => (await request(app).post("/api/core/auth/login").send({ email: mail, password })).body.token;
const mk = (body) => request(app).post("/api/core/identities").set(auth(superTok)).send(body);

before(async () => {
  await connect();
  await awaitConnection("core");
  await awaitConnection("training");
  await awaitConnection("medical");
  await Promise.all([
    CONNECTIONS.core.db.dropDatabase(),
    CONNECTIONS.training.db.dropDatabase(),
    CONNECTIONS.medical.db.dropDatabase(),
  ]);

  // DB-driven RBAC catalogue.
  await Permission.insertMany(CORE_PERMISSIONS.map((p) => ({ ...p, project: p.project || "core" })));
  await Role.insertMany(CORE_ROLES);

  await Identity.create({
    name: "Root", email: email("root"), password: PW, role: "superadmin",
    project: "core", isSuperAdmin: true, emailVerified: true, isActive: true, mustChangePassword: false,
  });
  superTok = await login(email("root"));

  const a = await request(app).post("/api/core/branches").set(auth(superTok)).send({ code: "PA", name: "Branch A", enabledProjects: ["training", "medical"] });
  const b = await request(app).post("/api/core/branches").set(auth(superTok)).send({ code: "PB", name: "Branch B", enabledProjects: ["training", "medical"] });
  branchA = a.body.branch;
  branchB = b.body.branch;

  const staff = [
    { name: "Train A", email: email("trainA"), role: "trainingadmin", project: "training", branchId: branchA._id },
    { name: "Train B", email: email("trainB"), role: "trainingadmin", project: "training", branchId: branchB._id },
    { name: "Med A", email: email("medA"), role: "medicaladmin", project: "medical", branchId: branchA._id },
    { name: "Med B", email: email("medB"), role: "medicaladmin", project: "medical", branchId: branchB._id },
  ];
  for (const s of staff) {
    const res = await mk({ ...s, password: PW });
    assert.equal(res.status, 201, JSON.stringify(res.body));
  }

  trainA = await login(email("trainA"));
  trainB = await login(email("trainB"));
  medA = await login(email("medA"));
  medB = await login(email("medB"));
});

after(async () => {
  await Promise.all([
    CONNECTIONS.core.db?.dropDatabase().catch(() => {}),
    CONNECTIONS.training.db?.dropDatabase().catch(() => {}),
    CONNECTIONS.medical.db?.dropDatabase().catch(() => {}),
  ]);
  await disconnect();
});

// ---------------------------------------------------------------------------
// Training
// ---------------------------------------------------------------------------

test("training: catalogue is global; branch data is branch-owned", async () => {
  // Global course catalogue — created once by the super admin, visible to all.
  const course = await request(app).post("/api/training/courses").set(auth(superTok)).send({ code: "COMP-01", title: "Computer Office Application" });
  assert.equal(course.status, 201, JSON.stringify(course.body));

  const a = await request(app).post("/api/training/trainees").set(auth(trainA)).send({ traineeNo: "TA-1", name: "Trainee A" });
  const b = await request(app).post("/api/training/trainees").set(auth(trainB)).send({ traineeNo: "TB-1", name: "Trainee B" });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(b.status, 201, JSON.stringify(b.body));
  assert.equal(String(a.body.item.branchId), String(branchA._id));
  assert.equal(String(b.body.item.branchId), String(branchB._id));
});

test("training: branch A never sees branch B trainees (list, read, forged branchId, create coercion)", async () => {
  const list = await request(app).get("/api/training/trainees").set(auth(trainA));
  assert.equal(list.status, 200, JSON.stringify(list.body));
  assert.ok(list.body.items.length >= 1);
  assert.ok(list.body.items.every((t) => String(t.branchId) === String(branchA._id)), "leaked a trainee from another branch");

  // Forged ?branchId=B must not cross over.
  const forged = await request(app).get(`/api/training/trainees?branchId=${branchB._id}`).set(auth(trainA));
  assert.ok(forged.body.items.every((t) => String(t.branchId) === String(branchA._id)), "client-supplied branchId escaped the scope");

  // Reading a branch B trainee by id must 404.
  const tb = await Trainee.findOne({ traineeNo: "TB-1" });
  const read = await request(app).get(`/api/training/trainees/${tb._id}`).set(auth(trainA));
  assert.equal(read.status, 404);

  // A forged branchId on create is ignored — the record lands in the caller's branch.
  const sneaky = await request(app).post("/api/training/trainees").set(auth(trainA)).send({ traineeNo: "TA-2", name: "Sneaky", branchId: branchB._id });
  assert.equal(sneaky.status, 201, JSON.stringify(sneaky.body));
  assert.equal(String(sneaky.body.item.branchId), String(branchA._id));
});

test("training: branchScopePlugin scopes counts/aggregates to the context branch", async () => {
  const { runWithContext } = await import("../src/utils/context.js");
  const scoped = await runWithContext({ project: "training", branchId: String(branchB._id), isSuperAdmin: false }, async () => Trainee.countDocuments({}));
  assert.equal(scoped, 1, "branch B should own exactly one trainee");
  const all = await Trainee.countDocuments({});
  assert.ok(all >= 2, "unscoped count should see every branch");
});

test("training: cross-project access is rejected (training admin cannot touch medical)", async () => {
  const res = await request(app).get("/api/medical/patients").set(auth(trainA));
  assert.equal(res.status, 403, JSON.stringify(res.body));
  assert.equal(res.body.code, "PROJECT_FORBIDDEN");
});

test("training: QR certificate can be issued and publicly verified", async () => {
  const course = await Course.findOne({ code: "COMP-01" }).lean();
  const batch = await request(app).post("/api/training/batches").set(auth(trainA)).send({ courseId: course._id, code: "BA-1" });
  assert.equal(batch.status, 201, JSON.stringify(batch.body));
  const trainee = await Trainee.findOne({ traineeNo: "TA-1" }).lean();

  const cert = await request(app).post("/api/training/certificates").set(auth(trainA)).send({ traineeId: trainee._id, batchId: batch.body.item._id });
  assert.equal(cert.status, 201, JSON.stringify(cert.body));
  assert.ok(cert.body.verifyPath, "expected a verifyPath");
  assert.ok(String(cert.body.item.serialNo).startsWith("GBSKS/CERT/"));

  // PUBLIC verification (no auth header at all).
  const token = cert.body.item.qrToken;
  const verify = await request(app).get(`/api/training/certificates/verify/${token}`);
  assert.equal(verify.status, 200, JSON.stringify(verify.body));
  assert.equal(verify.body.valid, true);
  assert.equal(verify.body.certificate.serialNo, cert.body.item.serialNo);

  // Tampering with the stored record invalidates the certificate.
  await Certificate.updateOne({ qrToken: token }, { $set: { serialNo: "TAMPERED" } });
  const bad = await request(app).get(`/api/training/certificates/verify/${token}`);
  assert.equal(bad.body.valid, false);

  // Branch B cannot read branch A's certificate by id.
  const certId = cert.body.item._id;
  const cross = await request(app).get(`/api/training/certificates/${certId}`).set(auth(trainB));
  assert.equal(cross.status, 404);
});

// ---------------------------------------------------------------------------
// Medical
// ---------------------------------------------------------------------------

test("medical: patients are branch-owned and isolated", async () => {
  const a = await request(app).post("/api/medical/patients").set(auth(medA)).send({ patientNo: "PA-1", name: "Patient A", category: "welfare" });
  const b = await request(app).post("/api/medical/patients").set(auth(medB)).send({ patientNo: "PB-1", name: "Patient B" });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(b.status, 201, JSON.stringify(b.body));

  const list = await request(app).get("/api/medical/patients").set(auth(medA));
  assert.ok(list.body.items.every((p) => String(p.branchId) === String(branchA._id)), "leaked a patient from another branch");

  const pb = await Patient.findOne({ patientNo: "PB-1" });
  const read = await request(app).get(`/api/medical/patients/${pb._id}`).set(auth(medA));
  assert.equal(read.status, 404);
});

test("medical: QR health card can be issued and publicly verified", async () => {
  const pa = await Patient.findOne({ patientNo: "PA-1" }).lean();
  const card = await request(app).post("/api/medical/health-cards").set(auth(medA)).send({ patientId: pa._id });
  assert.equal(card.status, 201, JSON.stringify(card.body));
  assert.ok(String(card.body.item.cardNo).startsWith("GBSKS/HC/"));

  const verify = await request(app).get(`/api/medical/health-cards/verify/${card.body.item.qrToken}`);
  assert.equal(verify.status, 200, JSON.stringify(verify.body));
  assert.equal(verify.body.valid, true);
  assert.equal(verify.body.card.holderName, "Patient A");
});

test("medical: welfare scheme discount is applied to a bill and reduces the net total", async () => {
  // Editable welfare scheme (global config).
  const schemeRes = await request(app).post("/api/medical/welfare-schemes").set(auth(superTok)).send({ code: "W50", name: "Welfare 50%", percent: 50, appliesTo: "welfare" });
  assert.equal(schemeRes.status, 201, JSON.stringify(schemeRes.body));
  const scheme = await WelfareScheme.findOne({ code: "W50" }).lean();

  const pa = await Patient.findOne({ patientNo: "PA-1" }).lean();
  const bill = await request(app).post("/api/medical/bills").set(auth(medA)).send({
    patientId: pa._id,
    schemeId: scheme._id,
    items: [
      { label: "Consultation", refType: "consultation", qty: 1, unitPrice: 500 },
      { label: "Lab: CBC", refType: "lab", qty: 1, unitPrice: 400 },
    ],
  });
  assert.equal(bill.status, 201, JSON.stringify(bill.body));
  assert.equal(bill.body.item.subtotal, 900);
  assert.equal(bill.body.item.discountTotal, 450); // 50% of 900
  assert.equal(bill.body.item.netTotal, 450);
  assert.equal(bill.body.item.status, "unpaid");

  // The discount is recorded as its own approvable row.
  const disc = await Discount.findOne({ billId: bill.body.item._id }).lean();
  assert.ok(disc, "expected a welfare discount row");
  assert.equal(disc.amount, 450);

  // A payment moves the bill to paid.
  const pay = await request(app).post("/api/medical/payments").set(auth(medA)).send({ billId: bill.body.item._id, amount: 450, method: "cash" });
  assert.equal(pay.status, 201, JSON.stringify(pay.body));
  assert.equal(pay.body.bill.status, "paid");
  assert.equal(pay.body.bill.dueTotal, 0);

  // Branch B cannot see branch A's bill.
  const cross = await request(app).get(`/api/medical/bills/${bill.body.item._id}`).set(auth(medB));
  assert.equal(cross.status, 404);

  // Sanity: the bill landed in branch A.
  const stored = await Bill.findById(bill.body.item._id).lean();
  assert.equal(String(stored.branchId), String(branchA._id));
});
