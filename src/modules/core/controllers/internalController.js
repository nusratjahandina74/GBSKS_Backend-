import { getConnection } from "../../../config/connections.js";

// ---------------------------------------------------------------------------
// Cross-service internal API (server-to-server only).
//
// Lets the GBSKS Core backend pull LIVE stats and targeted notices from the
// School (GFMSC), Training (PHCTP) and Medical (PHCP) backends without a user
// session. Every call must present the shared X-Internal-Secret header (see
// routes/internal.js).
//
// APP_DOMAIN tells THIS backend which of the four logical databases it owns:
//   core (GBSKS) | school (GFMSC) | training (PHCTP) | medical (PHCP)
// The stats returned therefore always describe the app's own data only.
// ---------------------------------------------------------------------------

const DOMAIN = String(process.env.APP_DOMAIN || "core").toLowerCase();

const COLLECTIONS = {
  core: { label: "GBSKS Core", users: "identities", students: null, teachers: "identities", revenue: "donations" },
  school: { label: "GFMSC School", users: "users", students: "students", teachers: "teachers", revenue: "payments" },
  training: { label: "PHCTP Training", users: "trainers", students: "trainees", teachers: "trainers", revenue: "feepayments" },
  medical: { label: "PHCP Medical", users: "patients", students: "patients", teachers: "doctors", revenue: "payments" },
};

const connFor = () => getConnection(DOMAIN === "core" ? "core" : DOMAIN);

const count = async (conn, name, filter = {}) => {
  if (!name || !conn?.db) return 0;
  try {
    return await conn.db.collection(name).countDocuments(filter);
  } catch {
    return 0;
  }
};

const sumAmount = async (conn, name, filter = {}) => {
  if (!name || !conn?.db) return 0;
  try {
    const [row] = await conn.db
      .collection(name)
      .aggregate([{ $match: filter }, { $group: { _id: null, total: { $sum: "$amount" } } }])
      .toArray();
    return row?.total || 0;
  } catch {
    return 0;
  }
};

export const getStats = async (_req, res) => {
  const map = COLLECTIONS[DOMAIN] || COLLECTIONS.core;
  const conn = connFor();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const [admins, students, teachers, revenue, branches, notices] = await Promise.all([
    count(conn, map.users),
    count(conn, map.students),
    count(conn, map.teachers),
    sumAmount(conn, map.revenue),
    count(conn, "branches"),
    count(conn, "notices"),
  ]);

  // Granular, domain-specific counts the GBSKS Super Admin dashboard reads
  // directly so every KPI shows a REAL number instead of 0.
  let extra = {};
  if (DOMAIN === "school") {
    const [guardians, schools, feeCollected] = await Promise.all([
      count(conn, "guardians"),
      count(conn, "schools"),
      sumAmount(conn, "feepayments", { status: "SUCCESS" }),
    ]);
    extra = { guardians, schools, branches: schools, feeCollected, revenue: feeCollected };
  } else if (DOMAIN === "training") {
    const [courses, batches, activeBatches, trainees, feeCollected] = await Promise.all([
      count(conn, "courses", { isActive: true }),
      count(conn, "batches"),
      count(conn, "batches", { status: { $nin: ["completed", "cancelled"] } }),
      count(conn, "trainees"),
      sumAmount(conn, "feepayments", { isActive: true }),
    ]);
    extra = { courses, batches, activeBatches, trainees, students: trainees, feeCollected };
  } else if (DOMAIN === "medical") {
    const [patients, patientsToday, appointmentsToday, doctors, labTests, collected] = await Promise.all([
      count(conn, "patients"),
      count(conn, "patients", { createdAt: { $gte: today } }),
      count(conn, "appointments", { date: { $gte: today } }),
      count(conn, "doctors", { status: "active" }),
      count(conn, "labtests"),
      sumAmount(conn, "payments", { isActive: true }),
    ]);
    extra = { patients, patientsToday, appointmentsToday, doctors, labTests, collected, students: patients };
  }

  return res.status(200).json({
    success: true,
    domain: DOMAIN,
    label: map.label,
    stats: {
      admins,
      students,
      teachers,
      // Domain-specific aliases the Super Admin dashboard reads directly.
      trainees: DOMAIN === "training" ? students : 0,
      patients: DOMAIN === "medical" ? students : 0,
      branches,
      notices,
      revenue,
      ...extra,
    },
    generatedAt: new Date().toISOString(),
  });
};

export const getNotices = async (req, res) => {
  const conn = connFor();
  const limit = Math.min(Number(req.query.limit) || 5, 20);
  let items = [];
  try {
    items = await conn.db
      .collection("notices")
      .find({}, { projection: { title: 1, message: 1, createdAt: 1, audience: 1 } })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
  } catch {
    items = [];
  }
  return res.status(200).json({ success: true, domain: DOMAIN, items });
};

export const health = (_req, res) =>
  res.status(200).json({ success: true, domain: DOMAIN, uptime: process.uptime() });
