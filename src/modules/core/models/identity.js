import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// Identities for every NON-school role (decision D1 — federated identity):
// superAdmin, branch/project admins, trainers, trainees, doctors, nurses,
// pharmacists, lab technicians, receptionists and patients.
//
// School-role credentials (User / Student / Guardian) deliberately stay inside
// the existing school database and are served by the untouched school login.
export const identitySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: "", trim: true },
    password: { type: String, required: true },
    // Validated against the Role collection at the service layer, never via a
    // hard-coded enum — new roles can be created entirely from the admin panel.
    role: { type: String, required: true, index: true },
    project: { type: String, required: true, index: true }, // school | training | medical
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", default: null, index: true },
    // Extra branches this user may operate on (e.g. a regional manager).
    branchAccess: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    isSuperAdmin: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    isSuspended: { type: Boolean, default: false },
    emailVerified: { type: Boolean, default: false },
    mustChangePassword: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
    // Project-specific extras (fatherName/motherName for trainees & students,
    // specialization for doctors, etc.) kept loose so new fields need no code.
    profile: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);

identitySchema.index({ project: 1, branchId: 1, role: 1 });
identitySchema.index({ role: 1, isActive: 1 });

identitySchema.pre("save", async function hashPassword() {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

identitySchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

identitySchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.password;
    return ret;
  },
});

export default (conn) => conn.models.Identity || conn.model("Identity", identitySchema);
