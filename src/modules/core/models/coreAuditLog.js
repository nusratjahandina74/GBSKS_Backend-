import mongoose from "mongoose";

// Append-only audit trail for the CENTRAL (core) database: branch changes,
// identity changes, role/permission changes, CMS and donation actions, etc.
// Rows can only be created and read — every mutating operation throws.
export const coreAuditLogSchema = new mongoose.Schema(
  {
    branchId: { type: mongoose.Schema.Types.ObjectId, ref: "Branch", default: null, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, default: null },
    actorRole: { type: String, default: "system" },
    action: { type: String, required: true, index: true }, // "branch.created"
    entityType: { type: String, default: "" },
    entityId: { type: String, default: "" },
    summary: { type: String, default: "" },
    before: { type: mongoose.Schema.Types.Mixed },
    after: { type: mongoose.Schema.Types.Mixed },
    meta: { type: mongoose.Schema.Types.Mixed },
    ip: { type: String, default: "" },
    userAgent: { type: String, default: "" },
    requestId: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

coreAuditLogSchema.index({ branchId: 1, createdAt: -1 });
coreAuditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
coreAuditLogSchema.index({ action: 1, createdAt: -1 });

const blocked = () => {
  throw new Error("CoreAuditLog is append-only");
};
for (const op of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "findOneAndReplace",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
]) {
  coreAuditLogSchema.pre(op, blocked);
}
coreAuditLogSchema.pre("save", function blockNonInsert() {
  if (!this.isNew) blocked();
});
coreAuditLogSchema.pre("deleteOne", { document: true, query: false }, blocked);

export default (conn) => conn.models.CoreAuditLog || conn.model("CoreAuditLog", coreAuditLogSchema);
