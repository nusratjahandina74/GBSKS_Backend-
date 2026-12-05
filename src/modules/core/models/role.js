import mongoose from "mongoose";

// Runtime-managed roles (owner "zero hard-coding" requirement). A role is a
// named set of permission keys; the Super Admin can add, edit, disable or
// delete roles from the dashboard without any code change.
export const roleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true },
    label: { type: String, required: true, trim: true },
    project: { type: String, default: "core", index: true }, // core | school | training | medical
    description: { type: String, default: "" },
    // Permission keys, e.g. ["branch:read", "branch:update"]. "*" grants all.
    permissions: { type: [String], default: [] },
    isSystem: { type: Boolean, default: false }, // system roles cannot be deleted
    isActive: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export default (conn) => conn.models.Role || conn.model("Role", roleSchema);
