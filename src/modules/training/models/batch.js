import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped training batch (a delivered run of a global Course).
export default (conn) =>
  define(conn, "Batch", {
    ...branchMeta,
    courseId: { type: ObjectId, ref: "Course", required: true, index: true },
    code: { type: String, required: true, trim: true },
    trainerId: { type: ObjectId, ref: "Trainer", default: null, index: true },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    capacity: { type: Number, default: 0 },
    schedule: [{ day: String, startTime: String, endTime: String }],
    status: { type: String, default: "planned" },
  });
