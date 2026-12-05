import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Issued certificate. `qrToken` is printed as a QR on the certificate; the
// public verify endpoint recomputes `verifyHash` from the stored fields to
// prove the certificate was not tampered with.
export default (conn) =>
  define(conn, "Certificate", {
    ...branchMeta,
    traineeId: { type: ObjectId, ref: "Trainee", required: true, index: true },
    batchId: { type: ObjectId, ref: "Batch", required: true, index: true },
    serialNo: { type: String, required: true, index: true },
    issueDate: { type: Date, default: () => new Date() },
    qrToken: { type: String, required: true, unique: true, index: true },
    verifyHash: { type: String, required: true },
    status: { type: String, default: "issued" },
    snapshot: { type: Object, default: {} },
  });
