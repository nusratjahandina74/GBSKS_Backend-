import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped prescription (Rx). Line items are embedded (medicine, dose,
// frequency, duration, quantity) — the pharmacy dispenses against them.
export default (conn) =>
  define(conn, "Prescription", {
    ...branchMeta,
    visitId: { type: ObjectId, ref: "OpdVisit", default: null, index: true },
    admissionId: { type: ObjectId, ref: "IpdAdmission", default: null, index: true },
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    doctorId: { type: ObjectId, ref: "Doctor", default: null, index: true },
    items: [
      {
        medicineId: { type: ObjectId, ref: "Medicine", default: null },
        name: String,
        dose: String,
        frequency: String,
        duration: String,
        qty: { type: Number, default: 0 },
        instruction: String,
      },
    ],
    advice: { type: String, default: "" },
    followUp: { type: Date, default: null },
    status: { type: String, default: "active" },
  });
