import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// An assessment (theory / practical) defined for a batch.
export default (conn) =>
  define(conn, "Assessment", {
    ...branchMeta,
    batchId: { type: ObjectId, ref: "Batch", required: true, index: true },
    type: { type: String, default: "theory" },
    title: { type: String, required: true, trim: true },
    fullMarks: { type: Number, default: 100 },
    weight: { type: Number, default: 1 },
  });
