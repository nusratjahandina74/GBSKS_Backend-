import mongoose from "mongoose";
import SalaryStructure from "../models/SalaryStructure.js";
import Payroll from "../models/Payroll.js";
import User from "../models/User.js";
import { tenantIdFor } from "../utils/tenant.js";
import { audit } from "../utils/audit.js";
import { round2 } from "../utils/feeNumbers.js";
import { safeRegex } from "../utils/safeRegex.js";
import School from "../models/School.js";
import {
  PayrollError, MONTH_RE, listPeopleWithStructures, generateMonthlyPayroll, monthSummary, computePayslip,
} from "../services/payrollService.js";

// ---------------------------------------------------------------------------
// HR & Payroll — superAdmin console (behind requireSchoolScope: one selected
// school per request, enforced by the tenant context) + read-only "My Payslips".
// ---------------------------------------------------------------------------

const fail = (res, err, tag) => {
  if (err instanceof PayrollError) return res.status(err.status).json({ success: false, message: err.message, ...err.extra });
  if (err?.code === 11000) return res.status(409).json({ success: false, message: "A record with this unique value already exists." });
  console.error(`[payrollController.${tag}]`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};

const schoolOf = (req) => {
  const id = tenantIdFor(req, req.tenantId || req.query.schoolId || req.body?.schoolId);
  if (!id) throw new PayrollError(400, "Please select a school to continue.", { code: "SCHOOL_REQUIRED" });
  return id;
};

const METHODS = ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "CHEQUE"];

const cleanComponents = (list, label) => {
  if (list === undefined) return undefined;
  if (!Array.isArray(list)) throw new PayrollError(400, `${label} must be a list.`);
  if (list.length > 20) throw new PayrollError(400, `At most 20 ${label.toLowerCase()} are allowed.`);
  return list.map((c) => {
    const name = String(c?.name || "").trim();
    const value = Number(c?.value);
    const type = c?.type === "PERCENT" ? "PERCENT" : "FIXED";
    if (!name) throw new PayrollError(400, `Every ${label.toLowerCase().replace(/s$/, "")} needs a name.`);
    if (!Number.isFinite(value) || value < 0) throw new PayrollError(400, `"${name}" needs a non-negative amount.`);
    if (type === "PERCENT" && value > 100) throw new PayrollError(400, `"${name}" cannot exceed 100%.`);
    return { name: name.slice(0, 60), type, value: round2(value) };
  });
};

const cleanPolicy = (p) => {
  if (p === undefined) return undefined;
  const per = Number(p?.lateDaysPerAbsent || 0);
  return { deductAbsent: p?.deductAbsent !== false, lateDaysPerAbsent: Number.isFinite(per) ? Math.min(31, Math.max(0, Math.floor(per))) : 0 };
};

// ============================ Salary structures ==============================
export const listPeople = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const people = await listPeopleWithStructures(schoolId, { role: req.query.role, search: req.query.search });
    const school = await School.findById(schoolId).select("name").lean();
    res.json({ success: true, school, people, total: people.length, configured: people.filter((p) => p.structure).length });
  } catch (e) { fail(res, e, "listPeople"); }
};

export const createStructure = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const { userId, basicSalary, note, effectiveFrom, isActive } = req.body || {};
    if (!mongoose.isValidObjectId(userId)) throw new PayrollError(400, "A valid teacher / staff member is required.");
    const basic = Number(basicSalary);
    if (!Number.isFinite(basic) || basic < 0) throw new PayrollError(400, "Basic salary must be a non-negative number.");

    const user = await User.findOne({ _id: userId, schoolId, role: { $in: ["teacher", "staff"] } }).select("role").lean();
    if (!user) throw new PayrollError(404, "Teacher / staff member not found in this school.");
    if (await SalaryStructure.exists({ schoolId, userId })) throw new PayrollError(409, "This person already has a salary structure — edit it instead.");

    const people = await listPeopleWithStructures(schoolId, { role: user.role });
    const profileId = people.find((p) => String(p.userId) === String(userId))?.profileId || null;

    const doc = await SalaryStructure.create({
      schoolId, userId, role: user.role, profileId, basicSalary: round2(basic),
      allowances: cleanComponents(req.body.allowances, "Allowances") || [],
      deductions: cleanComponents(req.body.deductions, "Deductions") || [],
      attendancePolicy: cleanPolicy(req.body.attendancePolicy) || undefined,
      effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : undefined,
      isActive: isActive !== false, note: String(note || "").slice(0, 300),
      createdBy: req.user.userId, updatedBy: req.user.userId,
    });
    await audit(req, "payroll.structure.created", { schoolId, entityType: "SalaryStructure", entityId: doc._id, summary: `Salary structure created (basic ${doc.basicSalary})`, after: { userId, basicSalary: doc.basicSalary } });
    res.status(201).json({ success: true, message: "Salary structure created.", structure: doc });
  } catch (e) { fail(res, e, "createStructure"); }
};

export const updateStructure = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const doc = await SalaryStructure.findOne({ _id: req.params.id, schoolId });
    if (!doc) throw new PayrollError(404, "Salary structure not found.");
    const before = { basicSalary: doc.basicSalary, allowances: doc.allowances, deductions: doc.deductions, isActive: doc.isActive };

    if (req.body.basicSalary !== undefined) {
      const basic = Number(req.body.basicSalary);
      if (!Number.isFinite(basic) || basic < 0) throw new PayrollError(400, "Basic salary must be a non-negative number.");
      doc.basicSalary = round2(basic);
    }
    const al = cleanComponents(req.body.allowances, "Allowances"); if (al) doc.allowances = al;
    const de = cleanComponents(req.body.deductions, "Deductions"); if (de) doc.deductions = de;
    const pol = cleanPolicy(req.body.attendancePolicy); if (pol) doc.attendancePolicy = pol;
    if (req.body.isActive !== undefined) doc.isActive = Boolean(req.body.isActive);
    if (req.body.note !== undefined) doc.note = String(req.body.note || "").slice(0, 300);
    if (req.body.effectiveFrom) doc.effectiveFrom = new Date(req.body.effectiveFrom);
    doc.updatedBy = req.user.userId;
    await doc.save();

    await audit(req, "payroll.structure.updated", { schoolId, entityType: "SalaryStructure", entityId: doc._id, summary: "Salary structure updated", before, after: { basicSalary: doc.basicSalary, allowances: doc.allowances, deductions: doc.deductions, isActive: doc.isActive } });
    res.json({ success: true, message: "Salary structure updated.", structure: doc });
  } catch (e) { fail(res, e, "updateStructure"); }
};

export const deleteStructure = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const doc = await SalaryStructure.findOne({ _id: req.params.id, schoolId });
    if (!doc) throw new PayrollError(404, "Salary structure not found.");
    await doc.deleteOne();
    await audit(req, "payroll.structure.deleted", { schoolId, entityType: "SalaryStructure", entityId: doc._id, summary: "Salary structure deleted", before: { userId: doc.userId, basicSalary: doc.basicSalary } });
    res.json({ success: true, message: "Salary structure deleted. Already generated payslips are kept." });
  } catch (e) { fail(res, e, "deleteStructure"); }
};

// ============================== Monthly payroll ==============================
export const generate = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const result = await generateMonthlyPayroll(schoolId, req.body?.month, req.user.userId, { role: req.body?.role });
    await audit(req, "payroll.generated", { schoolId, entityType: "Payroll", summary: `Payroll ${result.month}: ${result.created} created, ${result.updated} updated`, meta: result });
    res.json({ success: true, message: `Payroll for ${result.month} generated.`, result });
  } catch (e) { fail(res, e, "generate"); }
};

export const listPayroll = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const month = MONTH_RE.test(String(req.query.month || "")) ? req.query.month : null;
    if (!month) throw new PayrollError(400, "A valid month (YYYY-MM) is required.");
    const filter = { schoolId, month };
    if (["PAID", "UNPAID"].includes(req.query.status)) filter.status = req.query.status;
    if (["teacher", "staff"].includes(req.query.role)) filter.role = req.query.role;
    if (req.query.search) filter.$or = [{ name: safeRegex(req.query.search) || /^$^/ }, { email: safeRegex(req.query.search) || /^$^/ }, { designation: safeRegex(req.query.search) || /^$^/ }];
    const [rows, summary] = await Promise.all([Payroll.find(filter).sort({ role: 1, name: 1 }).lean(), monthSummary(schoolId, month)]);
    res.json({ success: true, month, summary, payroll: rows });
  } catch (e) { fail(res, e, "listPayroll"); }
};

export const getPayslip = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const row = await Payroll.findOne({ _id: req.params.id, schoolId }).lean();
    if (!row) throw new PayrollError(404, "Payslip not found.");
    const school = await School.findById(schoolId).select("name address phone email").lean();
    res.json({ success: true, payslip: row, school });
  } catch (e) { fail(res, e, "getPayslip"); }
};

const stampPaid = (req, row, body) => {
  const method = String(body?.paymentMethod || "CASH").toUpperCase();
  if (!METHODS.includes(method)) throw new PayrollError(400, "Invalid payment method.");
  row.status = "PAID"; row.paidAt = new Date(); row.paidBy = req.user.userId;
  row.paymentMethod = method; row.paymentRef = String(body?.paymentRef || "").slice(0, 80);
  if (body?.note !== undefined) row.note = String(body.note).slice(0, 300);
};

export const setStatus = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const status = String(req.body?.status || "").toUpperCase();
    if (!["PAID", "UNPAID"].includes(status)) throw new PayrollError(400, "Status must be PAID or UNPAID.");
    const row = await Payroll.findOne({ _id: req.params.id, schoolId });
    if (!row) throw new PayrollError(404, "Payslip not found.");
    const before = row.status;
    if (status === "PAID") {
      if (row.netPay <= 0) throw new PayrollError(400, "A payslip with zero net pay cannot be marked paid.");
      stampPaid(req, row, req.body);
    } else {
      row.status = "UNPAID"; row.paidAt = null; row.paidBy = null; row.paymentMethod = ""; row.paymentRef = "";
      if (req.body?.note !== undefined) row.note = String(req.body.note).slice(0, 300);
    }
    await row.save();
    await audit(req, "payroll.status_changed", { schoolId, entityType: "Payroll", entityId: row._id, summary: `${row.payslipNo}: ${before} -> ${row.status}`, before: { status: before }, after: { status: row.status, method: row.paymentMethod, ref: row.paymentRef } });
    res.json({ success: true, message: `Marked ${row.status.toLowerCase()}.`, payslip: row });
  } catch (e) { fail(res, e, "setStatus"); }
};

export const bulkPay = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const month = MONTH_RE.test(String(req.body?.month || "")) ? req.body.month : null;
    if (!month) throw new PayrollError(400, "A valid month (YYYY-MM) is required.");
    const filter = { schoolId, month, status: "UNPAID", netPay: { $gt: 0 } };
    if (Array.isArray(req.body?.ids) && req.body.ids.length) filter._id = { $in: req.body.ids.filter((i) => mongoose.isValidObjectId(i)) };
    const rows = await Payroll.find(filter);
    for (const row of rows) { stampPaid(req, row, req.body); await row.save(); }
    await audit(req, "payroll.bulk_paid", { schoolId, entityType: "Payroll", summary: `${rows.length} payslip(s) paid for ${month}`, meta: { month, count: rows.length, total: round2(rows.reduce((s, r) => s + r.netPay, 0)) } });
    res.json({ success: true, message: `${rows.length} payslip(s) marked paid.`, count: rows.length });
  } catch (e) { fail(res, e, "bulkPay"); }
};

export const deletePayslip = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const row = await Payroll.findOne({ _id: req.params.id, schoolId });
    if (!row) throw new PayrollError(404, "Payslip not found.");
    if (row.status === "PAID") throw new PayrollError(409, "A paid payslip is locked. Mark it unpaid first.");
    await row.deleteOne();
    await audit(req, "payroll.deleted", { schoolId, entityType: "Payroll", entityId: row._id, summary: `${row.payslipNo} deleted`, before: { name: row.name, month: row.month, netPay: row.netPay } });
    res.json({ success: true, message: "Payslip deleted." });
  } catch (e) { fail(res, e, "deletePayslip"); }
};

// Manual adjustment of an UNPAID payslip (bonus / extra deduction) without regenerating.
export const adjustPayslip = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const row = await Payroll.findOne({ _id: req.params.id, schoolId });
    if (!row) throw new PayrollError(404, "Payslip not found.");
    if (row.status === "PAID") throw new PayrollError(409, "A paid payslip is locked. Mark it unpaid first.");
    const al = cleanComponents(req.body.allowances, "Allowances");
    const de = cleanComponents(req.body.deductions, "Deductions");
    const before = { netPay: row.netPay };
    // Re-use the pure calculator so the arithmetic stays in ONE place.
    const calc = computePayslip(
      { basicSalary: row.basicSalary, allowances: al ?? row.allowances.map((a) => ({ name: a.name, type: "FIXED", value: a.amount })), deductions: de ?? row.deductions.map((d) => ({ name: d.name, type: "FIXED", value: d.amount })), attendancePolicy: { deductAbsent: false } },
      row.attendance
    );
    row.allowances = calc.allowances; row.deductions = calc.deductions;
    row.grossPay = calc.grossPay;
    row.totalDeductions = round2(Math.min(calc.grossPay, calc.deductions.reduce((s, d) => s + d.amount, 0) + row.absenceDeduction + row.lateDeduction));
    row.netPay = round2(Math.max(0, row.grossPay - row.totalDeductions));
    if (req.body.note !== undefined) row.note = String(req.body.note).slice(0, 300);
    await row.save();
    await audit(req, "payroll.adjusted", { schoolId, entityType: "Payroll", entityId: row._id, summary: `${row.payslipNo} adjusted`, before, after: { netPay: row.netPay } });
    res.json({ success: true, message: "Payslip adjusted.", payslip: row });
  } catch (e) { fail(res, e, "adjustPayslip"); }
};

// ============================ My Payslips (read-only) ========================
// Teacher / staff see ONLY their own payslips (userId from the session, never from the client).
export const listMyPayslips = async (req, res) => {
  try {
    const filter = { userId: req.user.userId };
    if (MONTH_RE.test(String(req.query.month || ""))) filter.month = req.query.month;
    if (/^\d{4}$/.test(String(req.query.year || ""))) filter.month = { $regex: `^${req.query.year}-` };
    const rows = await Payroll.find(filter).sort({ month: -1 }).limit(60).lean();
    const paid = rows.filter((r) => r.status === "PAID");
    res.json({
      success: true,
      payslips: rows,
      summary: { count: rows.length, paidCount: paid.length, totalPaid: round2(paid.reduce((s, r) => s + r.netPay, 0)), lastPaid: paid[0] ? { month: paid[0].month, netPay: paid[0].netPay } : null },
    });
  } catch (e) { fail(res, e, "listMyPayslips"); }
};

export const getMyPayslip = async (req, res) => {
  try {
    const row = await Payroll.findOne({ _id: req.params.id, userId: req.user.userId }).lean();
    if (!row) throw new PayrollError(404, "Payslip not found.");
    const school = await School.findById(row.schoolId).select("name address phone email").lean();
    res.json({ success: true, payslip: row, school });
  } catch (e) { fail(res, e, "getMyPayslip"); }
};
