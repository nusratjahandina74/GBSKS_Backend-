import mongoose from "mongoose";

export const ObjectId = mongoose.Schema.Types.ObjectId;

// Common metadata for a BRANCH-OWNED collection. The presence of a `branchId`
// path is exactly what activates the branchScopePlugin for that model, so every
// branch-owned entity below is automatically isolated (owner constraint 3).
export const branchMeta = {
  branchId: { type: ObjectId, index: true },
  isActive: { type: Boolean, default: true },
  createdBy: { type: ObjectId, default: null },
  updatedBy: { type: ObjectId, default: null },
};

// Common metadata for a GLOBAL catalogue collection (shared across all branches,
// e.g. the course or medicine catalogue — editable reference data).
export const catalogMeta = {
  isActive: { type: Boolean, default: true },
  createdBy: { type: ObjectId, default: null },
  updatedBy: { type: ObjectId, default: null },
};

// Compile (or reuse) a model on a specific connection. Mirrors the pattern used
// by the Core models so a model is never double-compiled on the same connection.
export const define = (conn, name, definition, options = {}) =>
  conn.models[name] || conn.model(name, new mongoose.Schema(definition, { timestamps: true, ...options }));
