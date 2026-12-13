import mongoose from "mongoose";
import axios from "axios";
import { Branch, Identity, Role, Donation, PublicApplication } from "../models/index.js";
import { Course, Batch, Trainee, Certificate, FeePayment } from "../../training/models/index.js";
import { Patient, Doctor, Appointment, Bill, Payment, PurchaseOrder, LabTest } from "../../medical/models/index.js";
import Student from "../../../models/Student.js";
import School from "../../../models/School.js";
import Teacher from "../../../models/Teacher.js";
import Guardian from "../../../models/Guardian.js";
import SchoolFeePayment from "../../../models/FeePayment.js";
import User from "../../../models/User.js";
import { startSession } from "../../../utils/authTokens.js";
import { env } from "../../../config/env.js";
import { contains } from "../utils/helpers.js";

// ---------------------------------------------------------------------------
// Consolidated cross-database analytics for the Super Admin / Branch Admin
// dashboard. One parallel fan-out across all four logical databases.
//
// Branch isolation: the training & medical models are scoped AUTOMATICALLY by
// the branchScopePlugin (resolveProject has already installed the request
// context). Core collections are filtered manually so a branch admin only ever
// sees their own branch's aggregates.
// ---------------------------------------------------------------------------

// The legacy GFMSC school DB stores the School Admin role in several shapes
// across installations ("SchoolAdmin", "schooladmin", "school_admin", "admin").
// Match them all case-insensitively so every School Admin — e.g.
// Fakir Taufique Ahmed / fakirtaufique@gmail.com — surfaces on the Schools table
// and in Users & Staff instead of showing "No admin".
const SCHOOL_ADMIN_ROLE = { $in: [/^school[\s_]*admin$/i, /^admin$/i] };

const sumBy = async (model, field, base = {}) => {
  const rows = await model.aggregate([{ $match: base }, { $group: { _id: null, total: { $sum: `$${field}` } } }]);
  return rows?.[0]?.total || 0;
};

const safeCount = (model, filter = {}) => model.countDocuments(filter).catch(() => 0);

// ---------------------------------------------------------------------------
// Cross-project LIVE stats (server-to-server federation).
//
// This Core deployment does NOT own the school / training / medical databases,
// so those models degrade to inert stubs that always report 0. To surface real
// numbers the dashboard pulls a lightweight summary from each sibling backend
// over its internal API (/api/internal/stats), authenticated with the shared
// X-Internal-Secret. All configured backends are queried in PARALLEL with a
// hard 6s timeout; any backend that is asleep/down simply contributes nothing
// and the locally-computed value is kept.
// ---------------------------------------------------------------------------
const REMOTE_TIMEOUT_MS = 6000;

const REMOTE_TARGETS = () =>
  [
    { key: "school", url: process.env.SCHOOL_BACKEND_URL },
    { key: "training", url: process.env.TRAINING_BACKEND_URL },
    { key: "medical", url: process.env.MEDICAL_BACKEND_URL },
  ].filter((r) => r.url);

// Map the unauthenticated /api/public/home `stats` block onto the internal
// stats shape so a backend whose internal API is cold/unauthorised still
// contributes real live numbers (students / trainees / patients / branches).
const publicStatsToInternal = (key, s = {}) => {
  const branches = Number(s.branches) || 0;
  if (key === "school") {
    return {
      schools: branches, branches,
      students: Number(s.students) || 0,
      teachers: Number(s.staff) || 0,
      guardians: Number(s.guardians) || 0,
    };
  }
  if (key === "training") {
    return { branches, trainees: Number(s.trainees) || 0, students: Number(s.trainees) || 0 };
  }
  return { branches, patients: Number(s.patients) || 0, students: Number(s.patients) || 0 };
};

const fetchRemoteStats = async () => {
  const targets = REMOTE_TARGETS();
  if (targets.length === 0) return {};
  const settled = await Promise.allSettled(
    targets.map(async (t) => {
      const base = String(t.url).replace(/\/+$/, "");
      const headers = { "X-Internal-Secret": process.env.INTERNAL_API_SECRET || "" };
      // Primary: the authenticated internal stats endpoint (granular counts).
      try {
        const { data } = await axios.get(`${base}/api/internal/stats`, { headers, timeout: REMOTE_TIMEOUT_MS });
        const stats = data?.stats || {};
        if (Object.values(stats).some((v) => Number(v) > 0)) return { key: t.key, stats };
      } catch {
        // fall through to the public fallback below
      }
      // Fallback: the public home aggregate needs no secret, so a backend
      // whose internal API is waking/asleep still yields real live numbers.
      try {
        const { data } = await axios.get(`${base}/api/public/home`, { timeout: REMOTE_TIMEOUT_MS });
        return { key: t.key, stats: publicStatsToInternal(t.key, data?.stats || {}) };
      } catch {
        return { key: t.key, stats: {} };
      }
    }),
  );
  const map = {};
  for (const r of settled) {
    if (r.status === "fulfilled" && r.value) map[r.value.key] = r.value.stats;
  }
  return map;
};

// Prefer a live remote figure when its backend answered; otherwise fall back to
// the value computed from the local database.
const pick = (v, fallback) => (v === undefined || v === null ? fallback : Number(v) || 0);

// True when at least one configured sibling backend (school / training /
// medical) did not answer with real numbers — i.e. it is probably still waking
// up from a cold start. The dashboard sends this flag so the frontend can retry
// automatically instead of leaving the Super Admin staring at zeros.
const isWarming = (remote = {}) =>
  REMOTE_TARGETS().some((t) => !remote[t.key] || Object.keys(remote[t.key]).length === 0);

export const overview = async (req, res) => {
  try {
    const isSuper = Boolean(req.isSuperAdmin);
    const coreFilter = isSuper ? (req.branchId ? { branchId: req.branchId } : {}) : { branchId: req.coreUser.branchId };
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      branches,
      identities,
      roles,
      courses,
      batches,
      activeBatches,
      trainees,
      certificates,
      trainingFee,
      patients,
      doctors,
      appointments,
      todayAppointments,
      labTests,
      bills,
      medicalPaid,
      schools,
      students,
      teachers,
      guardians,
      schoolFee,
      donationTotal,
      pendingApprovals,
    ] = await Promise.all([
      isSuper ? safeCount(Branch, { isActive: true }) : Promise.resolve(1),
      safeCount(Identity, { ...coreFilter, isActive: true }),
      safeCount(Role, { isActive: true }),
      safeCount(Course, { isActive: true }),
      safeCount(Batch),
      isSuper ? safeCount(Batch, { status: { $nin: ["completed", "cancelled"] } }) : Promise.resolve(0),
      safeCount(Trainee),
      safeCount(Certificate),
      sumBy(FeePayment, "amount", { isActive: true }),
      safeCount(Patient),
      safeCount(Doctor),
      safeCount(Appointment),
      isSuper ? safeCount(Appointment, { date: { $gte: today } }) : Promise.resolve(0),
      safeCount(LabTest),
      safeCount(Bill),
      sumBy(Payment, "amount", { isActive: true }),
      isSuper ? safeCount(School) : Promise.resolve(0),
      isSuper ? safeCount(Student) : Promise.resolve(0),
      isSuper ? safeCount(Teacher) : Promise.resolve(0),
      isSuper ? safeCount(Guardian) : Promise.resolve(0),
      isSuper ? sumBy(SchoolFeePayment, "amount", { status: "SUCCESS" }) : Promise.resolve(0),
      sumBy(Donation, "amount", { isActive: true, status: "confirmed" }),
      Donation.countDocuments({ isActive: true, status: "pending", method: { $regex: /bkash|nagad/i } }).catch(() => 0),
    ]);

    // Merge live cross-project figures from the sibling backends (prefer the
    // remote value when that backend answered the internal stats call).
    const remote = await fetchRemoteStats();
    const rs = remote.school || {};
    const rt = remote.training || {};
    const rm = remote.medical || {};

    return res.status(200).json({
      success: true,
      scope: isSuper ? (req.branchId ? "branch" : "all-branches") : "branch",
      branchId: req.branchId || req.coreUser?.branchId || null,
      core: { branches, identities, roles },
      training: {
        courses: pick(rt.courses, courses),
        batches: pick(rt.batches, batches),
        activeBatches: pick(rt.activeBatches, activeBatches),
        trainees: pick(rt.trainees, trainees),
        certificates,
        feeCollected: pick(rt.feeCollected, trainingFee),
      },
      medical: {
        patients: pick(rm.patients, patients),
        doctors: pick(rm.doctors, doctors),
        appointments: pick(rm.appointments, appointments),
        todayAppointments: pick(rm.appointmentsToday, todayAppointments),
        labTests: pick(rm.labTests, labTests),
        bills,
        amountCollected: pick(rm.collected, medicalPaid),
      },
      school: {
        schools: pick(rs.schools, schools),
        students: pick(rs.students, students),
        teachers: pick(rs.teachers, teachers),
        guardians: pick(rs.guardians, guardians),
        feeCollected: pick(rs.feeCollection ?? rs.feeCollected, schoolFee),
      },
      donations: { total: donationTotal, pendingApprovals },
    });
  } catch (err) {
    console.error("[core:analyticsOverview]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

// ---------------------------------------------------------------------------
// Rich dashboard payload (Super Admin home). ADDITIVE — the overview endpoint
// above is left untouched. Returns the four top KPIs, a 6-month income vs
// expense trend, branch-wise activity and the Quick Action Center lists
// (pending bKash/Nagad donations + recent online applications).
// ---------------------------------------------------------------------------

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

// Ordered list of the last `count` calendar months as "YYYY-MM" keys.
const monthKeys = (count) => {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  d.setMonth(d.getMonth() - (count - 1));
  const keys = [];
  for (let i = 0; i < count; i += 1) {
    keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    d.setMonth(d.getMonth() + 1);
  }
  return keys;
};

// Sum a numeric field grouped by {year, month}. Branch isolation is applied
// automatically by the branchScopePlugin's aggregate hook.
const monthTotals = async (model, { dateField, sumField, match = {}, since }) => {
  const rows = await model.aggregate([
    { $match: { ...match, [dateField]: { $gte: since } } },
    { $group: { _id: { y: { $year: `$${dateField}` }, m: { $month: `$${dateField}` } }, total: { $sum: `$${sumField}` } } },
  ]);
  const map = {};
  for (const r of rows) map[`${r._id.y}-${String(r._id.m).padStart(2, "0")}`] = r.total || 0;
  return map;
};

const countByBranch = async (model) => {
  const rows = await model.aggregate([{ $group: { _id: "$branchId", count: { $sum: 1 } } }]);
  const map = {};
  for (const r of rows) map[String(r._id)] = r.count || 0;
  return map;
};

export const dashboard = async (req, res) => {
  try {
    const isSuper = Boolean(req.isSuperAdmin);
    const MONTHS = 6;
    const keys = monthKeys(MONTHS);
    const since = new Date(`${keys[0]}-01T00:00:00`);
    const today = startOfToday();

    const [
      donationIncome,
      trainingIncome,
      medicalIncome,
      expense,
      donationTotal,
      trainingTotal,
      medicalTotal,
      schoolStudents,
      activeTrainees,
      todayPatients,
      branchDocs,
      traineeByBranch,
      patientByBranch,
      pendingDonations,
      recentApplications,
    ] = await Promise.all([
      monthTotals(Donation, { dateField: "createdAt", sumField: "amount", match: { isActive: true, status: "confirmed" }, since }),
      monthTotals(FeePayment, { dateField: "paidAt", sumField: "amount", match: { isActive: true }, since }),
      monthTotals(Payment, { dateField: "paidAt", sumField: "amount", match: { isActive: true }, since }),
      monthTotals(PurchaseOrder, { dateField: "createdAt", sumField: "total", match: { isActive: true, status: { $ne: "cancelled" } }, since }),
      sumBy(Donation, "amount", { isActive: true, status: "confirmed" }),
      sumBy(FeePayment, "amount", { isActive: true }),
      sumBy(Payment, "amount", { isActive: true }),
      isSuper ? Student.estimatedDocumentCount().catch(() => 0) : Promise.resolve(0),
      safeCount(Trainee, { status: "active" }),
      safeCount(Patient, { createdAt: { $gte: today } }),
      Branch.find(isSuper ? { isActive: true } : { _id: req.coreUser?.branchId, isActive: true })
        .sort({ order: 1, name: 1 })
        .limit(20)
        .lean(),
      countByBranch(Trainee),
      countByBranch(Patient),
      Donation.find({ isActive: true, status: "pending", method: { $regex: /bkash|nagad/i } })
        .sort({ createdAt: -1 })
        .limit(6)
        .select("donorName amount method trxRef receiptNo createdAt")
        .lean(),
      PublicApplication.find({ isActive: true })
        .sort({ createdAt: -1 })
        .limit(6)
        .select("type name phone projectKey status createdAt")
        .lean(),
    ]);

    // Cross-database KPI blocks for the unified Super Admin home. Every figure
    // is pulled live from its own database (school / training / medical / core).
    const [
      schoolsCount,
      teachersCount,
      guardiansCount,
      schoolFeeCollected,
      coursesCount,
      activeBatches,
      traineesCount,
      trainingFeeCollected,
      patientsCount,
      todayAppointments,
      activeDoctors,
      labTestsCount,
      medicalCollected,
      donationsConfirmed,
      pendingApprovals,
    ] = await Promise.all([
      isSuper ? safeCount(School) : Promise.resolve(0),
      isSuper ? safeCount(Teacher) : Promise.resolve(0),
      isSuper ? safeCount(Guardian) : Promise.resolve(0),
      isSuper ? sumBy(SchoolFeePayment, "amount", { status: "SUCCESS" }) : Promise.resolve(0),
      safeCount(Course, { isActive: true }),
      safeCount(Batch, { status: { $nin: ["completed", "cancelled"] } }),
      safeCount(Trainee),
      sumBy(FeePayment, "amount", { isActive: true }),
      safeCount(Patient),
      safeCount(Appointment, { date: { $gte: today } }),
      safeCount(Doctor, { status: "active" }),
      safeCount(LabTest),
      sumBy(Payment, "amount", { isActive: true }),
      sumBy(Donation, "amount", { isActive: true, status: "confirmed" }),
      Donation.countDocuments({ isActive: true, status: "pending", method: { $regex: /bkash|nagad/i } }).catch(() => 0),
    ]);

    const monthly = keys.map((k) => ({
      month: k,
      income: Math.round((donationIncome[k] || 0) + (trainingIncome[k] || 0) + (medicalIncome[k] || 0)),
      expense: Math.round(expense[k] || 0),
    }));

    const branches = branchDocs
      .map((b) => {
        const trainees = traineeByBranch[String(b._id)] || 0;
        const patients = patientByBranch[String(b._id)] || 0;
        return { id: b._id, name: b.name, code: b.code, division: b.division, trainees, patients, activity: trainees + patients };
      })
      .sort((a, b) => b.activity - a.activity)
      .slice(0, 8);

    // Merge live cross-project figures from the sibling backends so every KPI
    // and project block shows a REAL number instead of the inert-stub 0.
    const remote = await fetchRemoteStats();
    const rs = remote.school || {};
    const rt = remote.training || {};
    const rm = remote.medical || {};

    const liveSchoolStudents = pick(rs.students, schoolStudents);
    const liveSchoolFee = pick(rs.feeCollection ?? rs.feeCollected, schoolFeeCollected);
    const liveTrainingFee = pick(rt.feeCollected, trainingFeeCollected);
    const liveMedicalCollected = pick(rm.collected, medicalCollected);
    const liveTrainees = pick(rt.trainees, traineesCount);
    const liveActiveTrainees = pick(rt.trainees, activeTrainees);

    return res.status(200).json({
      success: true,
      warming: isWarming(remote),
      scope: isSuper ? (req.branchId ? "branch" : "all-branches") : "branch",
      branchId: req.branchId || req.coreUser?.branchId || null,
      kpis: {
        revenue: Math.round(donationTotal + liveTrainingFee + liveMedicalCollected),
        schoolStudents: liveSchoolStudents,
        activeTrainees: liveActiveTrainees,
        todayPatients: pick(rm.patientsToday, todayPatients),
        schoolFeeCollected: liveSchoolFee,
        totalDonations: donationsConfirmed,
        pendingApprovals,
      },
      blocks: {
        school: {
          schools: pick(rs.schools, schoolsCount),
          students: liveSchoolStudents,
          teachers: pick(rs.teachers, teachersCount),
          guardians: pick(rs.guardians, guardiansCount),
          feeCollected: liveSchoolFee,
        },
        training: {
          courses: pick(rt.courses, coursesCount),
          activeBatches: pick(rt.activeBatches, activeBatches),
          trainees: liveTrainees,
          feeCollected: liveTrainingFee,
        },
        medical: {
          patients: pick(rm.patients, patientsCount),
          todayAppointments: pick(rm.appointmentsToday, todayAppointments),
          doctors: pick(rm.doctors, activeDoctors),
          labTests: pick(rm.labTests, labTestsCount),
          collected: liveMedicalCollected,
        },
        donations: { total: donationsConfirmed, pendingApprovals },
      },
      monthly,
      branches,
      pendingDonations,
      recentApplications,
    });
  } catch (err) {
    console.error("[core:analyticsDashboard]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

// ---------------------------------------------------------------------------
// School bridge (Super Admin). The EXISTING school database (the default
// mongoose connection) keeps its own tenant schools and its federated
// school-role logins (Teacher / Student / Guardian — see the Identity model
// note about decision D1). These endpoints surface that live data inside the
// enterprise console so a single Super Admin login can see every school's
// numbers and switch/manage any of them without a second account.
// ---------------------------------------------------------------------------

// Count documents grouped by schoolId and key the result by the id string.
const countsBySchool = async (model, field = "schoolId") => {
  const rows = await model.aggregate([{ $group: { _id: `$${field}`, count: { $sum: 1 } } }]);
  const map = {};
  for (const r of rows) map[String(r._id)] = r.count || 0;
  return map;
};

export const listSchools = async (_req, res) => {
  try {
    const [schools, studentCounts, teacherCounts, guardianCounts, adminRows] = await Promise.all([
      School.find({})
        .select("name email phone address isActive schoolNo subdomain plan createdAt")
        .sort({ name: 1 })
        .lean(),
      countsBySchool(Student),
      countsBySchool(Teacher),
      countsBySchool(Guardian),
      // School Admins live in the school DB User collection (role = SchoolAdmin).
      // Group them per school so each school row shows who administers it.
      User.aggregate([
        { $match: { role: SCHOOL_ADMIN_ROLE } },
        { $group: { _id: "$schoolId", names: { $push: "$name" }, emails: { $push: "$email" } } },
      ]),
    ]);

    const adminMap = {};
    for (const r of adminRows) adminMap[String(r._id)] = { names: r.names || [], emails: r.emails || [] };

    const items = schools.map((s) => {
      const admins = adminMap[String(s._id)] || { names: [], emails: [] };
      return {
        _id: s._id,
        name: s.name,
        code: s.subdomain || (s.schoolNo ? `SCH-${s.schoolNo}` : ""),
        email: s.email || "",
        phone: s.phone || "",
        address: s.address || "",
        isActive: s.isActive !== false,
        plan: s.plan || "FREE",
        students: studentCounts[String(s._id)] || 0,
        teachers: teacherCounts[String(s._id)] || 0,
        guardians: guardianCounts[String(s._id)] || 0,
        admins: admins.names,
        adminEmails: admins.emails,
        adminCount: admins.names.length,
      };
    });

    const totals = items.reduce(
      (acc, s) => {
        acc.schools += 1;
        acc.students += s.students;
        acc.teachers += s.teachers;
        acc.guardians += s.guardians;
        acc.admins += s.adminCount;
        return acc;
      },
      { schools: 0, students: 0, teachers: 0, guardians: 0, admins: 0 },
    );

    return res.status(200).json({ success: true, totals, items });
  } catch (err) {
    console.error("[core:listSchools]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

// The federated school-role accounts live in the school DB. Normalise them into
// the same shape the identity list uses so both can render side by side.
// School Admins are the school database `User` documents whose role is any
// spelling of School Admin (e.g. "SchoolAdmin" / fakirtaufique@gmail.com) — they
// are surfaced here alongside teachers, students and guardians.
const SCHOOL_ROLE_MODELS = { teacher: Teacher, student: Student, guardian: Guardian };
const SCHOOL_ROLE_LABELS = { schooladmin: "School Admin", teacher: "Teacher", student: "Student", guardian: "Guardian" };
const isAdminRole = (role) => /^school[\s_]*admin$/i.test(role) || role === "admin";

export const listSchoolUsers = async (req, res) => {
  try {
    const role = String(req.query.role || "").toLowerCase();
    const adminRole = isAdminRole(role);
    const model = adminRole ? User : SCHOOL_ROLE_MODELS[role];
    if (!model) {
      return res.status(400).json({ success: false, message: "A supported school role (schooladmin | teacher | student | guardian) is required." });
    }

    const filter = adminRole ? { role: SCHOOL_ADMIN_ROLE } : {};
    // schoolId arrives as a query string; the school DB stores it as an ObjectId,
    // so cast explicitly to guarantee ObjectId-vs-ObjectId matching (otherwise
    // admins like fakirtaufique@gmail.com silently fail to match their school).
    if (req.query.schoolId) {
      const sid = String(req.query.schoolId);
      filter.schoolId = mongoose.isValidObjectId(sid) ? new mongoose.Types.ObjectId(sid) : sid;
    }

    const q = String(req.query.q || "").trim();
    if (q) {
      const rx = contains(q);
      const fields = role === "student" ? ["studentName", "studentId", "email", "fathersName"] : ["name", "email", "phone"];
      filter.$or = fields.map((f) => ({ [f]: rx }));
    }

    const rows = await model.find(filter).sort({ createdAt: -1 }).limit(500).lean();

    const items = rows.map((r) => {
      const suspended = r.isSuspended === true || r.isActive === false;
      const base = {
        _id: r._id,
        role: adminRole ? "schooladmin" : role,
        roleLabel: SCHOOL_ROLE_LABELS[adminRole ? "schooladmin" : role],
        project: "school",
        schoolId: r.schoolId || null,
        isActive: !suspended,
        isSuspended: suspended,
        source: "school",
        createdAt: r.createdAt || null,
      };
      if (adminRole) {
        return { ...base, name: r.name, email: r.email || "", phone: r.phone || "", meta: "Administrator" };
      }
      if (role === "student") {
        return { ...base, name: r.studentName, email: r.email || "", phone: r.fathersPhone || "", meta: r.studentId || "" };
      }
      return { ...base, name: r.name, email: r.email || "", phone: r.phone || "", meta: r.subject || "" };
    });

    return res.status(200).json({ success: true, items });
  } catch (err) {
    console.error("[core:listSchoolUsers]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

// ---------------------------------------------------------------------------
// Per-school drill-down (Super Admin "Schools Management"). Reads the existing
// school database directly so one school can be inspected inside /core.
// ---------------------------------------------------------------------------
const CLASS_ORDER = [
  "Play", "KG", "Nursery",
  "Class 1", "Class 2", "Class 3", "Class 4", "Class 5",
  "Class 6", "Class 7", "Class 8", "Class 9", "Class 10",
];

export const schoolSummary = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid school id." });
    }
    const school = await School.findById(id)
      .select("name email phone address isActive schoolNo subdomain plan createdAt")
      .lean();
    if (!school) return res.status(404).json({ success: false, message: "School not found." });

    const oid = new mongoose.Types.ObjectId(String(id));
    const [students, teachers, guardians, classAgg, feeAgg, studentList, teacherList, adminList] = await Promise.all([
      safeCount(Student, { schoolId: oid }),
      safeCount(Teacher, { schoolId: oid }),
      safeCount(Guardian, { schoolId: oid }),
      Student.aggregate([
        { $match: { schoolId: oid } },
        { $group: { _id: "$className", students: { $sum: 1 } } },
      ]),
      SchoolFeePayment.aggregate([
        { $match: { schoolId: oid, status: "SUCCESS" } },
        { $group: { _id: null, total: { $sum: "$amount" }, receipts: { $sum: 1 } } },
      ]),
      Student.find({ schoolId: oid })
        .select("studentName studentId className section classRoll fathersPhone isSuspended")
        .sort({ className: 1, classRoll: 1 })
        .limit(200)
        .lean(),
      Teacher.find({ schoolId: oid }).select("name email phone subject isActive").limit(200).lean(),
      // School Admins (school DB User role = any School Admin spelling) for this school.
      User.find({ schoolId: oid, role: SCHOOL_ADMIN_ROLE }).select("name email phone isActive isSuspended").limit(50).lean(),
    ]);

    const classMap = {};
    for (const c of classAgg) classMap[c._id] = c.students || 0;
    const classes = CLASS_ORDER.map((name) => ({ className: name, students: classMap[name] || 0 }));

    return res.status(200).json({
      success: true,
      school: {
        _id: school._id,
        name: school.name,
        code: school.subdomain || (school.schoolNo ? `SCH-${school.schoolNo}` : ""),
        email: school.email || "",
        phone: school.phone || "",
        address: school.address || "",
        plan: school.plan || "FREE",
        isActive: school.isActive !== false,
        createdAt: school.createdAt || null,
      },
      totals: {
        students,
        teachers,
        guardians,
        admins: adminList.length,
        feeCollected: feeAgg[0]?.total || 0,
        receipts: feeAgg[0]?.receipts || 0,
      },
      classes,
      admins: adminList.map((a) => ({
        _id: a._id,
        name: a.name,
        email: a.email || "",
        phone: a.phone || "",
        isActive: a.isActive !== false && a.isSuspended !== true,
      })),
      students: studentList.map((s) => ({
        _id: s._id,
        name: s.studentName,
        studentId: s.studentId,
        className: s.className,
        section: s.section,
        roll: s.classRoll,
        guardianPhone: s.fathersPhone || "",
        isSuspended: s.isSuspended === true,
      })),
      teachers: teacherList.map((t) => ({
        _id: t._id,
        name: t.name,
        email: t.email || "",
        phone: t.phone || "",
        subject: t.subject || "",
        isActive: t.isActive !== false,
      })),
    });
  } catch (err) {
    console.error("[core:schoolSummary]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

// ---------------------------------------------------------------------------
// One-click hand-off into the legacy school portal. There is no SSO today, so
// the Super Admin's core session is exchanged for a real school-side session
// (signed with the school JWT secret + a persisted AuthSession row), exactly as
// if the platform owner had logged in there. School files/routes are untouched
// — this only REUSES the existing auth helpers.
// ---------------------------------------------------------------------------
const REFRESH_COOKIE = "refreshToken";
const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: env.isProd,
  sameSite: env.isProd ? "none" : "lax",
  maxAge: env.REFRESH_TOKEN_TTL_MS,
  path: "/api/auth",
});

export const schoolSSO = async (req, res) => {
  try {
    if (!req.isSuperAdmin) {
      return res.status(403).json({ success: false, message: "Only the Super Admin may open the school module.", code: "FORBIDDEN" });
    }

    // Prefer the school-side account matching the core Super Admin's email;
    // otherwise fall back to the legacy platform owner (role superAdmin).
    const identity = await Identity.findById(req.coreUser.userId).select("email name").lean();
    let account = identity?.email ? await User.findOne({ email: String(identity.email).toLowerCase() }) : null;
    if (!account) account = await User.findOne({ role: "superAdmin" });
    if (!account) {
      return res.status(404).json({
        success: false,
        message: "No school-side Super Admin account exists yet. Create one in the School module, then retry.",
        code: "NO_SCHOOL_ACCOUNT",
      });
    }
    if (account.isSuspended) {
      return res.status(403).json({ success: false, message: "The school-side account is suspended.", code: "SUSPENDED" });
    }

    const { accessToken, refreshToken } = await startSession(account, "superAdmin", req);
    res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions());

    return res.status(200).json({
      success: true,
      token: accessToken,
      redirect: "/admin/dashboard",
      user: {
        id: account._id,
        role: "superAdmin",
        name: account.name,
        email: account.email,
        schoolId: account.schoolId || null,
      },
    });
  } catch (err) {
    console.error("[core:schoolSSO]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
