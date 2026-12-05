import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped IPD (in-patient) admission.
export default (conn) =>
  define(conn, "IpdAdmission", {
    ...branchMeta,
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    wardId: { type: ObjectId, ref: "Ward", default: null, index: true },
    bedId: { type: ObjectId, ref: "Bed", default: null, index: true },
    doctorId: { type: ObjectId, ref: "Doctor", default: null, index: true },
    admittedAt: { type: Date, default: () => new Date() },
    dischargedAt: { type: Date, default: null },
    diagnosis: { type: String, default: "" },
    notes: { type: String, default: "" },
    status: { type: String, default: "admitted" }, // admitted / discharged
  });
