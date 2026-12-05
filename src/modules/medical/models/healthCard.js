import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped patient health card. `qrToken` is printed as a QR code; the
// public verify endpoint recomputes `verifyHash` from the stored fields to prove
// the card was not tampered with (mirrors the training Certificate design).
export default (conn) =>
  define(conn, "HealthCard", {
    ...branchMeta,
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    cardNo: { type: String, required: true, index: true },
    qrToken: { type: String, required: true, unique: true, index: true },
    verifyHash: { type: String, required: true },
    issuedAt: { type: Date, default: () => new Date() },
    expiresAt: { type: Date, default: null },
    status: { type: String, default: "active" },
  });
