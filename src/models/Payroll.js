import mongoose from "mongoose";

// A generated monthly payslip. Amounts are a SNAPSHOT taken at generation time
// (structure + attendance), so editing a structure later never rewrites history.
// While UNPAID a row may be recomputed or deleted; once PAID it is locked until
// the superAdmin explicitly marks it UNPAID again (every change is audited).
const lineSchema = new mongoose.Schema(
  { name: { type: String, trim: true }, amount: { type: Number, min: 0 } },
  { _id: false }
);

const payrollSchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true },
    month: { type: String, required: true, match: /^\d{4}-(0[1-9]|1[0-2])$/ }, // "2026-11"
    payslipNo: { type: String, required: true },

    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["teacher", "staff"], required: true },
    name: { type: String, trim: true, default: "" },
    designation: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, default: "" },

    basicSalary: { type: Number, default: 0, min: 0 },
    allowances: { type: [lineSchema], default: [] },
    deductions: { type: [lineSchema], default: [] },
    absenceDeduction: { type: Number, default: 0, min: 0 },
    lateDeduction: { type: Number, default: 0, min: 0 },
    grossPay: { type: Number, default: 0 },
    totalDeductions: { type: Number, default: 0 },
    netPay: { type: Number, default: 0 },

    // Attendance snapshot (read from the school admin's attendance entries).
    attendance: {
      workingDays: { type: Number, default: 0 },
      countedDays: { type: Number, default: 0 },
      presentDays: { type: Number, default: 0 },
      lateDays: { type: Number, default: 0 },
      leaveDays: { type: Number, default: 0 },
      absentDays: { type: Number, default: 0 }, // CONFIRMED absences only (a record exists)
      unmarkedDays: { type: Number, default: 0 }, // past working days with no attendance entered — never deducted
    },

    status: { type: String, enum: ["UNPAID", "PAID"], default: "UNPAID" },
    paidAt: { type: Date, default: null },
    paidBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    paymentMethod: { type: String, enum: ["", "CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "CHEQUE"], default: "" },
    paymentRef: { type: String, trim: true, maxlength: 80, default: "" },
    note: { type: String, trim: true, maxlength: 300, default: "" },

    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    generatedAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true }
);

payrollSchema.index({ schoolId: 1, month: 1, userId: 1 }, { unique: true });
payrollSchema.index({ schoolId: 1, payslipNo: 1 }, { unique: true });
payrollSchema.index({ schoolId: 1, month: 1, status: 1 });
payrollSchema.index({ schoolId: 1, userId: 1, month: -1 });

export default mongoose.model("Payroll", payrollSchema);
