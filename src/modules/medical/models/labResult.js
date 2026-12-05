import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped lab result line for one test of a lab order.
export default (conn) =>
  define(conn, "LabResult", {
    ...branchMeta,
    orderId: { type: ObjectId, ref: "LabOrder", required: true, index: true },
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    testId: { type: ObjectId, ref: "LabTest", required: true, index: true },
    resultValue: { type: String, default: "" },
    unit: { type: String, default: "" },
    normalRange: { type: String, default: "" },
    status: { type: String, default: "pending" }, // pending / completed
    reportedBy: { type: ObjectId, default: null },
    reportFile: { type: String, default: "" },
    reportedAt: { type: Date, default: null },
  });
