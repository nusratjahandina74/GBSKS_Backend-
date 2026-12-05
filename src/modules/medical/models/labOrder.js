import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped lab order. Individual results are stored on LabResult so a large
// panel (one order, many tests) stays queryable.
export default (conn) =>
  define(conn, "LabOrder", {
    ...branchMeta,
    orderNo: { type: String, required: true, index: true },
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    visitId: { type: ObjectId, ref: "OpdVisit", default: null, index: true },
    admissionId: { type: ObjectId, ref: "IpdAdmission", default: null },
    testIds: [{ type: ObjectId, ref: "LabTest" }],
    status: { type: String, default: "ordered" }, // ordered / sample-collected / reported / cancelled
    orderedBy: { type: ObjectId, default: null },
    orderedAt: { type: Date, default: () => new Date() },
    notes: { type: String, default: "" },
  });
