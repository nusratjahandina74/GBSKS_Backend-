import mongoose from "mongoose";
import AccountEntry from "../models/AccountEntry.js";
import FeePayment from "../models/FeePayment.js";
import FeeInvoice from "../models/FeeInvoice.js";
import Payroll from "../models/Payroll.js";
import School from "../models/School.js";
import { nextSeq } from "../models/Counter.js";
import { tenantIdFor } from "../utils/tenant.js";
import { audit } from "../utils/audit.js";
import { round2 } from "../utils/feeNumbers.js";
import { safeRegex } from "../utils/safeRegex.js";

// ---------------------------------------------------------------------------
// Accounts — general Income & Expense books + school-wise financial reports.
// superAdmin only, always inside requireSchoolScope (tenant context = the
// selected school), so every query below is forced to that school_id.
// ---------------------------------------------------------------------------

class AccountsError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; this.expose = true; }
}
const fail = (res, err, tag) => {
  if (err instanceof AccountsError) return res.status(err.status).json({ success: false, message: err.message, ...err.extra });
  console.error(`[accountsController.${tag}]`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};
const schoolOf = (req) => {
  const id = tenantIdFor(req, req.tenantId || req.query.schoolId || req.body?.schoolId);
  if (!id) throw new AccountsError(400, "Please select a school to continue.", { code: "SCHOOL_REQUIRED" });
  return id;
};

export const DEFAULT_CATEGORIES = {
  INCOME: ["Donation", "Government Grant", "Canteen / Shop", "Rent", "Event / Program", "Fine", "Other Income"],
  EXPENSE: ["Utility Bill", "Maintenance & Repair", "Stationery", "Transport / Fuel", "Event / Program", "Equipment", "Internet & Phone", "Cleaning", "Other Expense"],
};
const METHODS = ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "CHEQUE", "OTHER"];

const parseDate = (v, label = "date") => {
  const d = new Date(v);
  if (!v || Number.isNaN(d.getTime())) throw new AccountsError(400, `A valid ${label} is required.`);
  return d;
};

const cleanBody = (b, partial = false) => {
  const out = {};
  if (!partial || b.type !== undefined) {
    if (!["INCOME", "EXPENSE"].includes(b.type)) throw new AccountsError(400, "Type must be INCOME or EXPENSE.");
    out.type = b.type;
  }
  if (!partial || b.title !== undefined) {
    const t = String(b.title || "").trim();
    if (!t) throw new AccountsError(400, "Title is required.");
    out.title = t.slice(0, 120);
  }
  if (!partial || b.category !== undefined) {
    const c = String(b.category || "").trim();
    if (!c) throw new AccountsError(400, "Category is required.");
    out.category = c.slice(0, 60);
  }
  if (!partial || b.amount !== undefined) {
    const a = Number(b.amount);
    if (!Number.isFinite(a) || a <= 0) throw new AccountsError(400, "Amount must be greater than zero.");
    out.amount = round2(a);
  }
  if (!partial || b.date !== undefined) out.date = parseDate(b.date);
  if (b.method !== undefined) {
    const m = String(b.method).toUpperCase();
    if (!METHODS.includes(m)) throw new AccountsError(400, "Invalid payment method.");
    out.method = m;
  }
  if (b.reference !== undefined) out.reference = String(b.reference).slice(0, 80);
  if (b.note !== undefined) out.note = String(b.note).slice(0, 300);
  return out;
};

const rangeFromQuery = (q) => {
  // Bangladesh calendar bounds. Accepts ?month=YYYY-MM | ?year=YYYY | ?from=&to= (YYYY-MM-DD).
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(String(q.month || ""))) {
    const [y, m] = q.month.split("-").map(Number);
    return { from: new Date(`${q.month}-01T00:00:00+06:00`), to: new Date(new Date(Date.UTC(y, m, 1)).getTime() - 6 * 3600 * 1000), label: q.month };
  }
  if (/^\d{4}$/.test(String(q.year || ""))) {
    return { from: new Date(`${q.year}-01-01T00:00:00+06:00`), to: new Date(`${Number(q.year) + 1}-01-01T00:00:00+06:00`), label: q.year };
  }
  if (q.from || q.to) {
    const from = q.from ? new Date(`${q.from}T00:00:00+06:00`) : new Date("2000-01-01T00:00:00+06:00");
    const toD = q.to ? new Date(`${q.to}T00:00:00+06:00`) : new Date();
    const to = new Date(toD.getTime() + 24 * 3600 * 1000);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw new AccountsError(400, "Invalid date range.");
    return { from, to, label: `${q.from || "start"} → ${q.to || "today"}` };
  }
  const y = new Date(Date.now() + 6 * 3600 * 1000).getUTCFullYear();
  return { from: new Date(`${y}-01-01T00:00:00+06:00`), to: new Date(`${y + 1}-01-01T00:00:00+06:00`), label: String(y) };
};

// ============================ Income / Expense CRUD ==========================
export const listEntries = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const filter = { schoolId };
    if (["INCOME", "EXPENSE"].includes(req.query.type)) filter.type = req.query.type;
    if (req.query.category) filter.category = String(req.query.category);
    if (req.query.from || req.query.to || req.query.month || req.query.year) {
      const { from, to } = rangeFromQuery(req.query);
      filter.date = { $gte: from, $lt: to };
    }
    if (req.query.search) filter.$or = [{ title: safeRegex(req.query.search) || /^$^/ }, { note: safeRegex(req.query.search) || /^$^/ }, { reference: safeRegex(req.query.search) || /^$^/ }];

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 25));
    const [rows, total, totals] = await Promise.all([
      AccountEntry.find(filter).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      AccountEntry.countDocuments(filter),
      AccountEntry.aggregate([{ $match: { ...filter, schoolId: new mongoose.Types.ObjectId(schoolId) } }, { $group: { _id: "$type", amount: { $sum: "$amount" } } }]),
    ]);
    const sum = (t) => round2(totals.find((x) => x._id === t)?.amount || 0);
    res.json({ success: true, entries: rows, total, page, limit, totalPages: Math.ceil(total / limit), totals: { income: sum("INCOME"), expense: sum("EXPENSE"), net: round2(sum("INCOME") - sum("EXPENSE")) } });
  } catch (e) { fail(res, e, "listEntries"); }
};

export const categories = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const used = await AccountEntry.aggregate([{ $match: { schoolId: new mongoose.Types.ObjectId(schoolId) } }, { $group: { _id: { type: "$type", category: "$category" } } }]);
    const merge = (type) => [...new Set([...DEFAULT_CATEGORIES[type], ...used.filter((u) => u._id.type === type).map((u) => u._id.category)])];
    res.json({ success: true, categories: { INCOME: merge("INCOME"), EXPENSE: merge("EXPENSE") } });
  } catch (e) { fail(res, e, "categories"); }
};

export const createEntry = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const data = cleanBody(req.body || {});
    const n = await nextSeq(`accountEntry:${schoolId}`);
    const entryNo = `${data.type === "INCOME" ? "INC" : "EXP"}-${String(n).padStart(6, "0")}`;
    const doc = await AccountEntry.create({ ...data, schoolId, entryNo, createdBy: req.user.userId, updatedBy: req.user.userId });
    await audit(req, "accounts.entry.created", { schoolId, entityType: "AccountEntry", entityId: doc._id, summary: `${entryNo} ${doc.type} ${doc.amount} (${doc.category})`, after: { type: doc.type, amount: doc.amount, category: doc.category } });
    res.status(201).json({ success: true, message: "Entry saved.", entry: doc });
  } catch (e) { fail(res, e, "createEntry"); }
};

export const updateEntry = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const doc = await AccountEntry.findOne({ _id: req.params.id, schoolId });
    if (!doc) throw new AccountsError(404, "Entry not found.");
    const before = { type: doc.type, amount: doc.amount, category: doc.category, date: doc.date };
    Object.assign(doc, cleanBody(req.body || {}, true));
    doc.updatedBy = req.user.userId;
    await doc.save();
    await audit(req, "accounts.entry.updated", { schoolId, entityType: "AccountEntry", entityId: doc._id, summary: `${doc.entryNo} updated`, before, after: { type: doc.type, amount: doc.amount, category: doc.category, date: doc.date } });
    res.json({ success: true, message: "Entry updated.", entry: doc });
  } catch (e) { fail(res, e, "updateEntry"); }
};

export const deleteEntry = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const doc = await AccountEntry.findOne({ _id: req.params.id, schoolId });
    if (!doc) throw new AccountsError(404, "Entry not found.");
    await doc.deleteOne();
    await audit(req, "accounts.entry.deleted", { schoolId, entityType: "AccountEntry", entityId: doc._id, summary: `${doc.entryNo} deleted`, before: { type: doc.type, amount: doc.amount, category: doc.category, title: doc.title } });
    res.json({ success: true, message: "Entry deleted." });
  } catch (e) { fail(res, e, "deleteEntry"); }
};

// ============================== Financial report =============================
// Income  = student fee receipts (SUCCESS) + general income entries
// Expense = general expense entries + salaries PAID (by paidAt)
// Net     = Income − Expense        (profit when positive, loss when negative)
export const report = async (req, res) => {
  try {
    const schoolId = schoolOf(req);
    const sid = new mongoose.Types.ObjectId(schoolId);
    const { from, to, label } = rangeFromQuery(req.query);
    // Rows are bucketed by Bangladesh month in JS (portable across MongoDB / FerretDB / DocumentDB —
    // no $dateToString) from small projections; the tenant context already pins every query to this school.
    const [payments, entries, salaryRows, accrued, dues, school] = await Promise.all([
      FeePayment.find({ schoolId: sid, status: "SUCCESS", paymentDate: { $gte: from, $lt: to } }).select("amount paymentDate method").lean(),
      AccountEntry.find({ schoolId: sid, date: { $gte: from, $lt: to } }).select("type category amount date").lean(),
      Payroll.find({ schoolId: sid, status: "PAID", paidAt: { $gte: from, $lt: to } }).select("netPay paidAt").lean(),
      Payroll.aggregate([{ $match: { schoolId: sid, status: "UNPAID", month: { $gte: bdMonthKey(from), $lte: bdMonthKey(new Date(to.getTime() - 1)) } } }, { $group: { _id: null, amount: { $sum: "$netPay" }, count: { $sum: 1 } } }]),
      FeeInvoice.aggregate([{ $match: { schoolId: sid, status: { $nin: ["PAID", "VOIDED"] } } }, { $group: { _id: null, amount: { $sum: "$balance" }, invoices: { $sum: 1 } } }]),
      School.findById(schoolId).select("name address phone").lean(),
    ]);

    // month buckets between from and to (cap 36)
    const months = [];
    for (let d = new Date(bdMonthKey(from) + "-01T00:00:00Z"), i = 0; d < to && i < 36; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)), i++) {
      months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
    }
    const bucket = Object.fromEntries(months.map((m) => [m, { month: m, fees: 0, otherIncome: 0, otherExpense: 0, salaries: 0 }]));
    const methodTotals = new Map();
    const catTotals = new Map();
    for (const p of payments) {
      const b = bucket[bdMonthKey(p.paymentDate)]; if (b) b.fees += Number(p.amount || 0);
      methodTotals.set(p.method, (methodTotals.get(p.method) || 0) + Number(p.amount || 0));
    }
    for (const e of entries) {
      const b = bucket[bdMonthKey(e.date)];
      if (b) { if (e.type === "INCOME") b.otherIncome += Number(e.amount || 0); else b.otherExpense += Number(e.amount || 0); }
      const k = `${e.type}\u0000${e.category}`;
      const c = catTotals.get(k) || { type: e.type, category: e.category, amount: 0, count: 0 };
      c.amount += Number(e.amount || 0); c.count += 1; catTotals.set(k, c);
    }
    for (const r of salaryRows) { const b = bucket[bdMonthKey(r.paidAt)]; if (b) b.salaries += Number(r.netPay || 0); }

    const monthly = months.map((m) => {
      const r = bucket[m];
      const fees = round2(r.fees), otherIncome = round2(r.otherIncome), otherExpense = round2(r.otherExpense), salaries = round2(r.salaries);
      const income = round2(fees + otherIncome);
      const expense = round2(otherExpense + salaries);
      return { month: m, fees, otherIncome, otherExpense, salaries, income, expense, net: round2(income - expense) };
    });

    const sum = (k) => round2(monthly.reduce((s, r) => s + r[k], 0));
    const totals = { fees: sum("fees"), otherIncome: sum("otherIncome"), otherExpense: sum("otherExpense"), salaries: sum("salaries"), income: sum("income"), expense: sum("expense"), net: sum("net") };
    const byCategory = (type) => [...catTotals.values()].filter((x) => x.type === type).map((x) => ({ category: x.category, amount: round2(x.amount), count: x.count })).sort((a, b) => b.amount - a.amount);

    res.json({
      success: true,
      school, period: { label, from, to },
      totals: { ...totals, result: totals.net >= 0 ? "PROFIT" : "LOSS" },
      monthly,
      feeReceipts: { count: payments.length, byMethod: [...methodTotals.entries()].map(([method, amount]) => ({ method, amount: round2(amount) })).sort((a, b) => b.amount - a.amount) },
      incomeByCategory: byCategory("INCOME"),
      expenseByCategory: byCategory("EXPENSE"),
      payroll: { paidAmount: totals.salaries, paidCount: salaryRows.length, unpaidAmount: round2(accrued[0]?.amount || 0), unpaidCount: accrued[0]?.count || 0 },
      outstandingDues: { amount: round2(dues[0]?.amount || 0), invoices: dues[0]?.invoices || 0 },
    });
  } catch (e) { fail(res, e, "report"); }
};

function bdMonthKey(date) {
  const d = new Date(new Date(date).getTime() + 6 * 3600 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}
