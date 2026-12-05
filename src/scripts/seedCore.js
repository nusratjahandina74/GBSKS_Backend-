// Seed the CENTRAL (core) database for the GBSKS Enterprise platform.
//
// Idempotent and RE-RUNNABLE: it only inserts what is missing and syncs the
// permission catalogue, so it never clobbers roles/org edits made from the
// Super Admin panel. It NEVER touches the school database (owner constraint 1).
//
// Usage:
//   npm run seed:core
//   SA_NAME="Root" SA_EMAIL="root@example.com" SA_PASSWORD='Str0ng-Pass-123' npm run seed:core
import "../config/env.js";
import { awaitConnection, closeConnections } from "../config/connections.js";
import {
  Organization,
  Branch,
  Project,
  Identity,
  Role,
  Permission,
} from "../modules/core/models/index.js";
import { CORE_PERMISSIONS, CORE_ROLES, DEFAULT_PROJECTS, DEFAULT_ORGANIZATION } from "../modules/core/catalog.js";
import { validatePassword } from "../utils/password.js";

const log = (msg) => console.log(`[seed:core] ${msg}`);

const seedOrganization = async () => {
  const existing = await Organization.findOne({});
  if (existing) {
    log("organization already present — left untouched.");
    return existing;
  }
  const org = await Organization.create(DEFAULT_ORGANIZATION);
  log(`organization seeded: ${org.shortName}`);
  return org;
};

const seedProjects = async () => {
  for (const project of DEFAULT_PROJECTS) {
    // Name/description are kept in sync (they drive the public programme labels);
    // the enabled/disabled toggle is preserved so an admin's choice survives.
    await Project.updateOne(
      { key: project.key },
      {
        $set: { name: project.name, description: project.description, order: project.order },
        $setOnInsert: { key: project.key, isEnabled: true },
      },
      { upsert: true },
    );
  }
  log(`projects synced: ${DEFAULT_PROJECTS.map((p) => p.key).join(", ")}`);
};

const seedPermissions = async () => {
  for (const perm of CORE_PERMISSIONS) {
    await Permission.updateOne(
      { key: perm.key },
      { $set: { module: perm.module, action: perm.action, label: perm.label, order: perm.order, project: perm.project || "core" } },
      { upsert: true },
    );
  }
  log(`permission catalogue synced: ${CORE_PERMISSIONS.length} keys`);
};

const seedRoles = async () => {
  for (const role of CORE_ROLES) {
    // $setOnInsert only: if an admin has customised a role we must not reset it.
    await Role.updateOne({ key: role.key }, { $setOnInsert: role }, { upsert: true });
  }
  log(`roles synced: ${CORE_ROLES.map((r) => r.key).join(", ")}`);
};

const seedHeadOffice = async () => {
  const existing = await Branch.findOne({ code: "HEAD" });
  if (existing) {
    log("head-office branch already present — left untouched.");
    return existing;
  }
  const branch = await Branch.create({
    code: "HEAD",
    name: "Head Office",
    type: "head-office",
    enabledProjects: ["school", "training", "medical"],
    isActive: true,
    order: 0,
  });
  log("head-office branch seeded (code: HEAD).");
  return branch;
};

const seedSuperAdmin = async () => {
  const { SA_NAME, SA_EMAIL, SA_PASSWORD } = process.env;
  if (!SA_EMAIL || !SA_PASSWORD) {
    log("SA_EMAIL / SA_PASSWORD not set — skipping Super Admin creation.");
    return;
  }
  const problem = validatePassword(SA_PASSWORD);
  if (problem) {
    throw new Error(`SA_PASSWORD rejected: ${problem}`);
  }
  const email = SA_EMAIL.trim().toLowerCase();
  if (await Identity.findOne({ email })) {
    log(`super admin ${email} already exists — left untouched.`);
    return;
  }
  await Identity.create({
    name: SA_NAME || "Super Admin",
    email,
    password: SA_PASSWORD,
    role: "superadmin",
    project: "core",
    branchId: null,
    isSuperAdmin: true,
    isActive: true,
    isSuspended: false,
    emailVerified: true,
    mustChangePassword: true,
  });
  log(`super admin seeded: ${email}`);
};

const run = async () => {
  await awaitConnection("core");
  await seedOrganization();
  await seedProjects();
  await seedPermissions();
  await seedRoles();
  await seedHeadOffice();
  await seedSuperAdmin();
  log("done.");
};

run()
  .then(async () => {
    await closeConnections();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[seed:core] FAILED:", err.message);
    await closeConnections().catch(() => {});
    process.exit(1);
  });
