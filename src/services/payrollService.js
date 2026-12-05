import mongoose from "mongoose";
import SalaryStructure from "../models/SalaryStructure.js";
import Payroll from "../models/Payroll.js";
import Teacher from "../models/Teacher.js";
import Staff from "../models/Staff.js";
import User from "../models/User.js";
import { computeMonthlyAttendance } from "../controllers/staffAttendanceController.js";
import { nextSeq } from "../models/Counter.js";
import { round2 } from "../utils/feeNumbers.js";

// ---------------------------------------------------------------------------
// HR & Payroll domain service. Pure money maths + the monthly generator.
//
// Multi-tenancy: every call here runs inside the tenant context that
// middleware/schoolScope.js activates for the selected school, so the Mongoose
// tenant plugin forces `schoolId` on every query and new document. The explicit
// `schoolId` arguments are belt-and-braces (and keep scripts/tests honest).
// ---------------------------------------------------------------------------

export class PayrollError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
    this.expose = true;
  }
}

export const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// value of one allowance / deduction line for a given basic salary
export const componentAmount = (c, basic) =>
  round2(c.type === "PERCENT" ? (Number(basic) * Number(c.value || 0)) / 100 : Number(c.value || 0));

// Pure calculation: structure + attendance counters -> payslip numbers.
export const computePayslip = (structure, attendance) => {
  const basic = round2(structure.basicSalary || 0);
  const allowances = (structure.allowances || []).map((a) => ({ name: a.name, amount: componentAmount(a, basic) }));
  const deductions = (structure.deductions || []).map((d) => ({ name: d.name, amount: componentAmount(d, basic) }));

  const policy = structure.attendancePolicy || {};
  const working = Number(attendance.workingDays || 0);
  const perDay = working > 0 ? basic / working : 0;

  let absenceDeduction = 0;
  let lateDeduction = 0;
  if (policy.deductAbsent !== false) {
    absenceDeduction = round2(perDay * Number(attendance.absentDays || 0));
    const per = Number(policy.lateDaysPerAbsent || 0);
    if (per > 0) lateDeduction = round2(perDay * Math.floor(Number(attendance.lateDays || 0) / per));
  }

  const allowanceTotal = round2(allowances.reduce((s, a) => s + a.amount, 0));
  const fixedDeductionTotal = round2(deductions.reduce((s, d) => s + d.amount, 0));
  const grossPay = round2(basic + allowanceTotal);
  // A payslip can never go negative, and attendance penalties can never exceed what is earned.
  const totalDeductions = round2(Math.min(grossPay, fixedDeductionTotal + absenceDeduction + lateDeduction));
  const netPay = round2(Math.max(0, grossPay - totalDeductions));
  return { basicSalary: basic, allowances, deductions, absenceDeduction, lateDeduction, grossPay, totalDeductions, netPay };
};

const designationOf = (role, teacher, staff) => (role === "teacher" ? teacher?.subject || "Teacher" : staff?.designation || "Staff");

// Teachers + staff of the selected school with their (optional) structure — the
// Salary Structure Setup screen.
export const listPeopleWithStructures = async (schoolId, { role, search } = {}) => {
  const roles = role === "teacher" || role === "staff" ? [role] : ["teacher", "staff"];
  const users = await User.find({ schoolId, role: { $in: roles }, isActive: { $ne: false } }).select("name email role").sort({ name: 1 }).lean();
  const ids = users.map((u) => u._id);
  const [structures, teachers, staff] = await Promise.all([
    SalaryStructure.find({ schoolId, userId: { $in: ids } }).lean(),
    // basicSalary is a LEGACY field (select:false) — read it only to pre-fill a first-time structure.
    Teacher.find({ schoolId, userId: { $in: ids } }).select("userId subject +basicSalary").lean(),
    Staff.find({ schoolId, userId: { $in: ids } }).select("userId designation +basicSalary").lean(),
  ]);
  const sMap = new Map(structures.map((s) => [String(s.userId), s]));
  const tMap = new Map(teachers.map((t) => [String(t.userId), t]));
  const stMap = new Map(staff.map((t) => [String(t.userId), t]));
  const q = String(search || "").trim().toLowerCase();

  return users
    .map((u) => {
      const t = tMap.get(String(u._id));
      const st = stMap.get(String(u._id));
      return {
        userId: u._id,
        role: u.role,
        name: u.name,
        email: u.email,
        designation: designationOf(u.role, t, st),
        profileId: (t || st)?._id || null,
        legacyBasicSalary: Number((t || st)?.basicSalary || 0),
        structure: sMap.get(String(u._id)) || null,
      };
    })
    .filter((p) => !q || `${p.name} ${p.email} ${p.designation}`.toLowerCase().includes(q));
};

const nextPayslipNo = async (schoolId, month) => {
  const n = await nextSeq(`payslip:${schoolId}:${month}`);
  return `PSL-${month.replace("-", "")}-${String(n).padStart(4, "0")}`;
};

// Generates (or refreshes) the monthly payroll of the selected school from the
// salary structures and the attendance the SCHOOL ADMIN entered.
//   * PAID rows are never touched (locked).
//   * UNPAID rows are recomputed, so late attendance corrections flow through.
//   * People without an active structure are reported as `skipped`.
export const generateMonthlyPayroll = async (schoolId, month, actorId, { role } = {}) => {
  if (!MONTH_RE.test(String(month || ""))) throw new PayrollError(400, "A valid month (YYYY-MM) is required.");

  const [attendance, people] = await Promise.all([
    computeMonthlyAttendance(schoolId, month, role),
    listPeopleWithStructures(schoolId, { role }),
  ]);
  const attByUser = new Map(attendance.staff.map((a) => [String(a.userId), a]));
  const existing = await Payroll.find({ schoolId, month }).lean();
  const existingByUser = new Map(existing.map((p) => [String(p.userId), p]));

  const result = { month, created: 0, updated: 0, locked: 0, skipped: [], unmarkedPeople: [], workingDays: attendance.totalWorkingDays, monthComplete: attendance.elapsedWorkingDays >= attendance.totalWorkingDays };

  for (const p of people) {
    const st = p.structure;
    if (!st || st.isActive === false) { result.skipped.push({ userId: p.userId, name: p.name, reason: "No active salary structure" }); continue; }
    const prev = existingByUser.get(String(p.userId));
    if (prev?.status === "PAID") { result.locked++; continue; }

    const a = attByUser.get(String(p.userId));
    const att = {
      workingDays: attendance.totalWorkingDays,
      countedDays: a?.countedDays || 0,
      presentDays: a?.presentDays || 0,
      lateDays: a?.lateDays || 0,
      leaveDays: a?.leaveDays || 0,
      // Only CONFIRMED absences (a record exists) reduce pay. A working day nobody entered attendance for is
      // reported as `unmarkedDays` and is never deducted — the school admin must fix it, then payroll is refreshed.
      absentDays: Math.max(0, (a?.absentDays || 0) - (a?.unmarkedDays || 0)),
      unmarkedDays: a?.unmarkedDays || 0,
    };
    if (att.unmarkedDays > 0) result.unmarkedPeople.push({ userId: p.userId, name: p.name, days: att.unmarkedDays });
    const calc = computePayslip(st, att);
    const base = { name: p.name, designation: p.designation, email: p.email, role: p.role, attendance: att, ...calc };

    if (prev) {
      await Payroll.updateOne({ _id: prev._id, schoolId, status: "UNPAID" }, { $set: { ...base, generatedBy: actorId, generatedAt: new Date() } });
      result.updated++;
    } else {
      await Payroll.create({ schoolId, month, userId: p.userId, payslipNo: await nextPayslipNo(schoolId, month), generatedBy: actorId, ...base });
      result.created++;
    }
  }
  return result;
};

export const monthSummary = async (schoolId, month) => {
  const oid = new mongoose.Types.ObjectId(String(schoolId));
  const rows = await Payroll.aggregate([
    { $match: { schoolId: oid, month } },
    { $group: { _id: "$status", count: { $sum: 1 }, net: { $sum: "$netPay" }, gross: { $sum: "$grossPay" } } },
  ]);
  const get = (s) => rows.find((r) => r._id === s) || { count: 0, net: 0, gross: 0 };
  const paid = get("PAID");
  const unpaid = get("UNPAID");
  return {
    month,
    employees: paid.count + unpaid.count,
    totalGross: round2(paid.gross + unpaid.gross),
    totalNet: round2(paid.net + unpaid.net),
    paidCount: paid.count,
    paidAmount: round2(paid.net),
    unpaidCount: unpaid.count,
    unpaidAmount: round2(unpaid.net),
  };
};
