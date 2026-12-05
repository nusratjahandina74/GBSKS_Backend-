import crypto from "node:crypto";
import { env } from "../../../config/env.js";
import { CoreCounter } from "../../core/models/index.js";

// ---------------------------------------------------------------------------
// Certificate QR / integrity helpers (Phase P2).
//
// A certificate gets a random `qrToken` (encoded into the QR printed on the
// document) and an HMAC `verifyHash` over its canonical fields. The public
// verify endpoint recomputes the HMAC, so any change to the stored record is
// detectable — the certificate cannot be forged by editing the database.
// ---------------------------------------------------------------------------

export const newQrToken = () => crypto.randomBytes(16).toString("hex");

export const certificateHash = ({ serialNo, traineeId, batchId, issueDate }) =>
  crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update([serialNo, String(traineeId), String(batchId), new Date(issueDate).toISOString()].join("|"))
    .digest("hex");

// Atomic, human-readable serial number, e.g. GBSKS/CERT/2026/00042
export const nextCertSerial = async () => {
  const doc = await CoreCounter.findByIdAndUpdate(
    "training.certificate",
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  );
  return `GBSKS/CERT/${new Date().getFullYear()}/${String(doc.seq).padStart(5, "0")}`;
};
