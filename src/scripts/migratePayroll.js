import mongoose from "mongoose";
import dotenv from "dotenv";
import "../config/tenantPlugin.js";
import Teacher from "../models/Teacher.js";
import Staff from "../models/Staff.js";
import SalaryStructure from "../models/SalaryStructure.js";
import Payroll from "../models/Payroll.js";
import AccountEntry from "../models/AccountEntry.js";

dotenv.config();

// One-off, idempotent: copies the LEGACY Teacher/Staff `basicSalary` into the new superAdmin-owned
// SalaryStructure (only where the person has none yet), and ensures the new collections' indexes.
// Nothing is deleted; legacy values stay in the documents but are hidden from every API.
async function run() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not set.");
  await mongoose.connect(process.env.MONGO_URI);
  for (const m of [SalaryStructure, Payroll, AccountEntry]) await m.createIndexes();

  let created = 0;
  for (const [Model, role] of [[Teacher, "teacher"], [Staff, "staff"]]) {
    const rows = await Model.find({ userId: { $ne: null }, basicSalary: { $gt: 0 } }).select("+basicSalary userId schoolId").lean();
    for (const r of rows) {
      const res = await SalaryStructure.updateOne(
        { schoolId: r.schoolId, userId: r.userId },
        { $setOnInsert: { schoolId: r.schoolId, userId: r.userId, role, profileId: r._id, basicSalary: r.basicSalary, note: "Migrated from legacy profile salary" } },
        { upsert: true }
      );
      if (res.upsertedCount) created++;
    }
  }
  console.log(`Salary structures created from legacy salaries: ${created}`);
  await mongoose.disconnect();
}
run().catch(async (e) => { console.error("Payroll migration failed:", e); try { await mongoose.disconnect(); } catch {} process.exit(1); });
