import mongoose from "mongoose";
import { getContext } from "../utils/context.js";

// ---------------------------------------------------------------------------
// Branch-level isolation plugin (Phase P1).
//
// Registered ON THE core / training / medical CONNECTIONS. It is the multi-DB
// sibling of the school-side tenantPlugin.ts: instead of forcing `schoolId` it
// forces `branchId`, so a branch user can never read or mutate another branch's
// data (owner constraint 3).
//
// Rules:
//   * No active context (login lookup, cron, system job) -> do nothing.
//   * superAdmin with NO branch selected -> cross-branch (unscoped) on purpose.
//   * Everyone else (and superAdmin who picked a branch) -> branchId is forced
//     onto every filter, every update and every insert; a client-supplied
//     branchId is stripped so it can never be used to escape the scope.
//
// The plugin is a no-op for any schema that has no `branchId` path.
// ---------------------------------------------------------------------------

const QUERY_OPS = [
  "find",
  "findOne",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
  "updateOne",
  "updateMany",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "countDocuments",
  "distinct",
];

const UPDATE_OPS = new Set(["findOneAndUpdate", "updateOne", "updateMany", "replaceOne", "findOneAndReplace"]);

const asObjectId = (v) => new mongoose.Types.ObjectId(String(v));

export default function branchScopePlugin(schema) {
  // Nothing to scope (e.g. the Branch collection itself, Role, Permission).
  if (!schema.path("branchId")) return;

  for (const op of QUERY_OPS) {
    schema.pre(op, function branchScopeQuery() {
      const ctx = getContext();
      if (!ctx || !ctx.branchId) return; // no context, or superAdmin looking at all branches
      if (ctx.isSuperAdmin && !ctx.branchId) return;

      this.setQuery({ ...(this.getFilter() || {}), branchId: ctx.branchId });

      if (UPDATE_OPS.has(op)) {
        const update = this.getUpdate();
        if (update) {
          // A caller must never be able to re-point a record at another branch.
          delete update.branchId;
          if (update.$set) delete update.$set.branchId;
          if (update.$setOnInsert) delete update.$setOnInsert.branchId;
        }
      }
    });
  }

  // Force branchId on documents created inside a branch scope.
  schema.pre("validate", function branchScopeValidate() {
    const ctx = getContext();
    if (ctx && !ctx.isSuperAdmin && ctx.branchId && this.isNew) {
      this.branchId = ctx.branchId;
    }
  });

  schema.pre("insertMany", function branchScopeInsertMany(docs) {
    const ctx = getContext();
    if (!ctx || ctx.isSuperAdmin || !ctx.branchId) return;
    for (const doc of Array.isArray(docs) ? docs : []) doc.branchId = ctx.branchId;
  });

  // Aggregations are scoped by prepending a $match on branchId.
  schema.pre("aggregate", function branchScopeAggregate() {
    const ctx = getContext();
    if (!ctx || !ctx.branchId) return;
    this.pipeline().unshift({ $match: { branchId: asObjectId(ctx.branchId) } });
  });
}
