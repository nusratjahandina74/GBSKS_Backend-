import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped doctor schedule: per weekday time slots and a daily patient cap.
export default (conn) =>
  define(conn, "DoctorSchedule", {
    ...branchMeta,
    doctorId: { type: ObjectId, ref: "Doctor", required: true, index: true },
    day: { type: String, required: true }, // e.g. "Sunday"
    slots: [{ startTime: String, endTime: String }],
    maxPatients: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  });
