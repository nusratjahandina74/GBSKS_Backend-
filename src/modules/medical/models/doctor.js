import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped doctor profile.
export default (conn) =>
  define(conn, "Doctor", {
    ...branchMeta,
    identityId: { type: ObjectId, default: null, index: true },
    name: { type: String, required: true, trim: true },
    specialization: { type: String, default: "" },
    regNo: { type: String, default: "" },
    qualification: { type: String, default: "" },
    consultationFee: { type: Number, default: 0 },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    photo: { type: String, default: "" },
    // Weekly availability embedded for convenience; detailed slots live on DoctorSchedule.
    schedule: [{ day: String, startTime: String, endTime: String }],
    status: { type: String, default: "active" },
  });
