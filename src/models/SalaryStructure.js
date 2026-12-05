import mongoose from "mongoose";

// One salary structure per teacher / staff member (keyed by their login account).
// Owned and edited ONLY by the superAdmin (HR & Payroll module). The school admin
// never sees or edits a salary — Teacher / Staff profiles carry no salary fields.
//
//   allowances / deductions: FIXED (taka) or PERCENT (of basicSalary).
//   attendancePolicy: how the school-admin-entered attendance affects the payslip.
const componentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    type: { type: String, enum: ["FIXED", "PERCENT"], default: "FIXED" },
    value: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const salaryStructureSchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["teacher", "staff"], required: true },
    profileId: { type: mongoose.Schema.Types.ObjectId, default: null }, // Teacher._id or Staff._id

    basicSalary: { type: Number, required: true, min: 0 },
    allowances: { type: [componentSchema], default: [] },
    deductions: { type: [componentSchema], default: [] },

    attendancePolicy: {
      // Deduct (basic ÷ working days) for every unexcused absent day.
      deductAbsent: { type: Boolean, default: true },
      // Every N late arrivals count as one absent day (0 = late is never penalised).
      lateDaysPerAbsent: { type: Number, default: 0, min: 0, max: 31 },
    },

    effectiveFrom: { type: Date, default: () => new Date() },
    isActive: { type: Boolean, default: true },
    note: { type: String, trim: true, maxlength: 300, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

salaryStructureSchema.index({ schoolId: 1, userId: 1 }, { unique: true });
salaryStructureSchema.index({ schoolId: 1, role: 1, isActive: 1 });

export default mongoose.model("SalaryStructure", salaryStructureSchema);
