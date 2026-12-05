import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// A trainee's enrolment into one batch.
export default (conn) =>
  define(conn, "Enrollment", {
    ...branchMeta,
    traineeId: { type: ObjectId, ref: "Trainee", required: true, index: true },
    batchId: { type: ObjectId, ref: "Batch", required: true, index: true },
    status: { type: String, default: "enrolled" },
    admittedAt: { type: Date, default: null },
  });

export const enrollmentIndexes = [{ traineeId: 1, batchId: 1 }];
