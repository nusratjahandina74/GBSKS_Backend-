import mongoose from "mongoose";

// Runtime-managed permission catalogue. The UI lists these and the Super Admin
// ticks them onto roles. Modules self-register their keys via the seed/registry
// so the catalogue stays in sync without hard-coding checks in code.
export const permissionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true }, // "branch:create"
    module: { type: String, required: true, index: true }, // "branch"
    action: { type: String, required: true }, // "create" | "read" | "update" | "delete" | "manage"
    label: { type: String, required: true },
    description: { type: String, default: "" },
    project: { type: String, default: "core", index: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export default (conn) => conn.models.Permission || conn.model("Permission", permissionSchema);
