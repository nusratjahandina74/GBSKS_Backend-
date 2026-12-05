import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped appointment (OPD or IPD booking).
export default (conn) =>
  define(conn, "Appointment", {
    ...branchMeta,
    serialNo: { type: String, default: "", index: true },
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    doctorId: { type: ObjectId, ref: "Doctor", required: true, index: true },
    date: { type: Date, default: () => new Date() },
    slot: { type: String, default: "" },
    type: { type: String, default: "OPD" }, // OPD | IPD
    reason: { type: String, default: "" },
    status: { type: String, default: "booked" }, // booked / checked-in / done / cancelled / no-show
  });
