import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Fee collection against a trainee's enrolment.
export default (conn) =>
  define(conn, "FeePayment", {
    ...branchMeta,
    traineeId: { type: ObjectId, ref: "Trainee", required: true, index: true },
    enrollmentId: { type: ObjectId, ref: "Enrollment", default: null, index: true },
    batchId: { type: ObjectId, ref: "Batch", default: null, index: true },
    amount: { type: Number, required: true, default: 0 },
    method: { type: String, default: "cash" },
    trxRef: { type: String, default: "" },
    receiptNo: { type: String, default: "", index: true },
    paidAt: { type: Date, default: () => new Date() },
    note: { type: String, default: "" },
  });
