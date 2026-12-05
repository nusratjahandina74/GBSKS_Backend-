import crypto from "node:crypto";
import { env } from "../../../config/env.js";
import { nextSequence } from "./sequence.js";

// ---------------------------------------------------------------------------
// Health-card QR / integrity helpers (Phase P2).
//
// Mirrors the training certificate design: the card carries a random `qrToken`
// (encoded into the printed QR) plus an HMAC `verifyHash` over its canonical
// fields. The public verify endpoint recomputes the HMAC, so a card cannot be
// forged by editing the database.
// ---------------------------------------------------------------------------

export const newQrToken = () => crypto.randomBytes(16).toString("hex");

export const healthCardHash = ({ cardNo, patientId, issuedAt }) =>
  crypto
    .createHmac("sha256", env.JWT_SECRET)
    .update([cardNo, String(patientId), new Date(issuedAt).toISOString()].join("|"))
    .digest("hex");

// Atomic human-readable card number, e.g. GBSKS/HC/2026/00042
export const nextCardNo = () => nextSequence("medical.healthcard", { prefix: "GBSKS/HC" });
