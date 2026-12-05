import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Per-session attendance for a trainee.
export default (conn) =>
  define(conn, "Attendance", {
    ...branchMeta,
    batchId: { type: ObjectId, ref: "Batch", required: true, index: true },
    sessionId: { type: ObjectId, ref: "BatchSession", default: null, index: true },
    traineeId: { type: ObjectId, ref: "Trainee", required: true, index: true },
    date: { type: Date, default: null },
    status: { type: String, default: "present" },
    remark: { type: String, default: "" },
  });
