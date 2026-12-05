import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { request, app, connect, disconnect, auth } from "./helpers/setup.js";
import { Organization, Branch, Identity, Role, Permission, CoreAuditLog } from "../src/modules/core/models/index.js";
import { CORE_ROLES, CORE_PERMISSIONS } from "../src/modules/core/catalog.js";
import { awaitConnection, CONNECTIONS } from "../src/config/connections.js";
import { runWithContext } from "../src/utils/context.js";

// Phase P1 — Core foundation regression suite.
// Covers: multi-DB wiring, federated identity gateway, DB-driven RBAC and the
// branch-level isolation guarantee (owner constraint 3).

const PW = "Passw0rd-Test1";
let superTok, branchA, branchB, bId;
const adminEmailA = "branch-a-admin@core.test";
const memberEmailB = "branch-b-member@core.test";

const coreLogin = async (email, password) => {
  const res = await request(app).post("/api/core/auth/login").send({ email, password });
  return { res, token: res.body.token };
};

before(async () => {
  await connect();
  await awaitConnection("core");
  await CONNECTIONS.core.db.dropDatabase();

  // Seed the DB-driven RBAC catalogue (roles + permissions live in the database).
  await Permission.insertMany(CORE_PERMISSIONS.map((p) => ({ ...p, project: "core" })));
  await Role.insertMany(CORE_ROLES);

  // The platform owner.
  await Identity.create({
    name: "Root", email: "root@core.test", password: PW, role: "superadmin",
    project: "core", isSuperAdmin: true, emailVerified: true, isActive: true, mustChangePassword: false,
  });

  superTok = (await coreLogin("root@core.test", PW)).token;
});

after(async () => {
  await CONNECTIONS.core.db?.dropDatabase().catch(() => {});
  await disconnect();
});

test("core health endpoint is public and reports every database", async () => {
  const res = await request(app).get("/api/core/health");
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.deepEqual(Object.keys(res.body.databases).sort(), ["core", "medical", "school", "training"]);
});

test("core identity can log in; response is tagged scope=core", async () => {
  const res = await request(app).post("/api/core/auth/login").send({ email: "root@core.test", password: PW });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.scope, "core");
  assert.equal(res.body.user.isSuperAdmin, true);
  assert.ok(res.body.token);
});

test("federated gateway: unknown email falls back to the UNCHANGED school login", async () => {
  const res = await request(app).post("/api/core/auth/login").send({ email: "nobody@school.test", password: PW });
  // The desk login rejects it — crucially it did NOT 500, proving the fallback path is wired,
  // and no core token was minted.
  assert.ok([400, 401, 403].includes(res.status), `got ${res.status}`);
  assert.ok(!res.body.token, "a failed login must not issue a token");
});

test("core routes require a valid token", async () => {
  assert.equal((await request(app).get("/api/core/auth/me")).status, 401);
  assert.equal((await request(app).get("/api/core/identities")).status, 401);
  const me = await request(app).get("/api/core/auth/me").set(auth(superTok));
  assert.equal(me.status, 200);
  assert.equal(me.body.user.isSuperAdmin, true);
});

test("organization defaults to Bangladeshi localization (BDT / ৳ / +880)", async () => {
  const res = await request(app).get("/api/core/organization").set(auth(superTok));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.organization.defaultCurrency, "BDT");
  assert.equal(res.body.organization.currencySymbol, "৳");
  assert.equal(res.body.organization.defaultPhonePrefix, "+880");
  assert.ok(await Organization.countDocuments().then((n) => n >= 1));
});

test("RBAC: a branch admin cannot create branches; a super admin can", async () => {
  const a = await request(app).post("/api/core/branches").set(auth(superTok)).send({ code: "A1", name: "Branch Alpha", enabledProjects: ["school"] });
  const b = await request(app).post("/api/core/branches").set(auth(superTok)).send({ code: "B1", name: "Branch Beta", enabledProjects: ["training"] });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(b.status, 201, JSON.stringify(b.body));
  branchA = a.body.branch;
  branchB = b.body.branch;

  // Provision a branch admin pinned to branch A + a member in branch B.
  const mk = (body) => request(app).post("/api/core/identities").set(auth(superTok)).send(body);
  const adminA = await mk({ name: "Admin A", email: adminEmailA, role: "branchadmin", project: "core", branchId: branchA._id, password: PW });
  const memberB = await mk({ name: "Member B", email: memberEmailB, role: "branchadmin", project: "core", branchId: branchB._id, password: PW });
  assert.equal(adminA.status, 201, JSON.stringify(adminA.body));
  assert.equal(memberB.status, 201, JSON.stringify(memberB.body));
  assert.equal(String(adminA.body.user.branchId), String(branchA._id));

  bId = (await coreLogin(adminEmailA, PW)).token;
  const forbidden = await request(app).post("/api/core/branches").set(auth(bId)).send({ code: "A2", name: "Should Fail" });
  assert.equal(forbidden.status, 403, JSON.stringify(forbidden.body));
  assert.equal(forbidden.body.code, "FORBIDDEN");
});

test("branch isolation: admin A only ever sees branch A identities", async () => {
  const res = await request(app).get("/api/core/identities").set(auth(bId));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  for (const item of res.body.items) assert.equal(String(item.branchId), String(branchA._id), "leaked an identity from another branch");

  // Even an explicit ?branchId=B cannot make A cross over.
  const forged = await request(app).get(`/api/core/identities?branchId=${branchB._id}`).set(auth(bId));
  assert.equal(forged.status, 200);
  assert.ok(forged.body.items.every((i) => String(i.branchId) === String(branchA._id)), "client-supplied branchId escaped the scope");
  assert.ok(!JSON.stringify(forged.body).includes(memberEmailB), "branch B member leaked into branch A's list");
});

test("branch isolation: admin A cannot READ a branch B identity by id", async () => {
  const memberB = await Identity.findOne({ email: memberEmailB });
  const res = await request(app).get(`/api/core/identities/${memberB._id}`).set(auth(bId));
  assert.equal(res.status, 404, JSON.stringify(res.body));
});

test("branch isolation: a forged branchId on create is ignored", async () => {
  const res = await request(app).post("/api/core/identities").set(auth(bId)).send({
    name: "Sneaky", email: "sneaky@core.test", role: "branchadmin", project: "core", branchId: branchB._id, password: PW,
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  assert.equal(String(res.body.user.branchId), String(branchA._id), "record must land in the caller's own branch");
});

test("super admin sees identities across all branches", async () => {
  const res = await request(app).get("/api/core/identities").set(auth(superTok));
  assert.equal(res.status, 200);
  const json = JSON.stringify(res.body);
  assert.ok(json.includes(adminEmailA) && json.includes(memberEmailB), "super admin should see both branches");
});

test("branchScopePlugin: inside a branch context, queries and filters are forced to that branch", async () => {
  // NOTE: the query must be awaited INSIDE runWithContext — the ALS context is what
  // the plugin reads when the query executes.
  const scoped = await runWithContext({ project: "core", branchId: String(branchA._id), isSuperAdmin: false }, async () => Identity.find({}).lean());
  assert.ok(scoped.length > 0);
  assert.ok(scoped.every((i) => String(i.branchId) === String(branchA._id)));

  // A forged filter naming branch B is overwritten by the context.
  const forged = await runWithContext({ project: "core", branchId: String(branchA._id), isSuperAdmin: false }, async () => Identity.find({ branchId: branchB._id }).lean());
  assert.ok(forged.every((i) => String(i.branchId) === String(branchA._id)));

  // No context (system/cron/superAdmin) => unscoped.
  const all = await Identity.find({}).lean();
  assert.ok(all.length >= scoped.length);
});

test("audit log is append-only", async () => {
  assert.ok(await CoreAuditLog.countDocuments().then((n) => n >= 1), "expected audit rows from the actions above");
  await assert.rejects(() => CoreAuditLog.updateOne({}, { $set: { summary: "tampered" } }), /append-only/);
});
