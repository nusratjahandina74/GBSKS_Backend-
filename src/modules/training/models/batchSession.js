import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// A single class/meeting of a Batch.
export default (conn) =>
  define(conn, "BatchSession", {
    ...branchMeta,
    batchId: { type: ObjectId, ref: "Batch", required: true, index: true },
    date: { type: Date, default: null },
    topic: { type: String, default: "" },
    startTime: { type: String, default: "" },
    endTime: { type: String, default: "" },
  });
