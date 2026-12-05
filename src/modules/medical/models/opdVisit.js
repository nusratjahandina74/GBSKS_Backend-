import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped OPD (out-patient) visit record.
export default (conn) =>
  define(conn, "OpdVisit", {
    ...branchMeta,
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    doctorId: { type: ObjectId, ref: "Doctor", default: null, index: true },
    appointmentId: { type: ObjectId, ref: "Appointment", default: null, index: true },
    symptoms: { type: String, default: "" },
    diagnosis: { type: String, default: "" },
    advice: { type: String, default: "" },
    visitDate: { type: Date, default: () => new Date() },
    fee: { type: Number, default: 0 },
    status: { type: String, default: "open" },
  });
