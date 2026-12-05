import mongoose from "mongoose";

// General income / expense book of a school (everything that is NOT a student
// fee receipt and NOT a salary — those two flow in automatically from FeePayment
// and Payroll and are merged into the financial report). superAdmin only.
const accountEntrySchema = new mongoose.Schema(
  {
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: "School", required: true },
    entryNo: { type: String, required: true },
    type: { type: String, enum: ["INCOME", "EXPENSE"], required: true },
    category: { type: String, required: true, trim: true, maxlength: 60 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: Date, required: true, default: () => new Date() },
    method: { type: String, enum: ["CASH", "BANK", "BKASH", "NAGAD", "ROCKET", "CHEQUE", "OTHER"], default: "CASH" },
    reference: { type: String, trim: true, maxlength: 80, default: "" },
    note: { type: String, trim: true, maxlength: 300, default: "" },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

accountEntrySchema.index({ schoolId: 1, entryNo: 1 }, { unique: true });
accountEntrySchema.index({ schoolId: 1, date: -1 });
accountEntrySchema.index({ schoolId: 1, type: 1, date: -1 });
accountEntrySchema.index({ schoolId: 1, category: 1 });

export default mongoose.model("AccountEntry", accountEntrySchema);
