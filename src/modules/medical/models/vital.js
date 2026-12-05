import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped nurse-recorded patient vitals.
export default (conn) =>
  define(conn, "Vital", {
    ...branchMeta,
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    admissionId: { type: ObjectId, ref: "IpdAdmission", default: null, index: true },
    nurseId: { type: ObjectId, default: null },
    temperature: { type: Number, default: null },
    bpSystolic: { type: Number, default: null },
    bpDiastolic: { type: Number, default: null },
    pulse: { type: Number, default: null },
    spo2: { type: Number, default: null },
    weight: { type: Number, default: null },
    height: { type: Number, default: null },
    recordedAt: { type: Date, default: () => new Date() },
  });
