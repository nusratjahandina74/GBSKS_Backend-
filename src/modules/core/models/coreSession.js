import mongoose from "mongoose";

// Server-side login session for core identities (mirrors the school AuthSession
// hardening: rotation + reuse detection + immediate revocation).
//
// NOTE: the branch field is named `branchRef`, NOT `branchId`, on purpose — the
// branchScopePlugin must not rewrite session lookups that happen before a branch
// context exists (same rationale as the school AuthSession.tenantRef).
export const coreSessionSchema = new mongoose.Schema(
  {
    sid: { type: String, required: true, unique: true },
    identityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    role: { type: String, required: true },
    project: { type: String, required: true },
    branchRef: { type: mongoose.Schema.Types.ObjectId, default: null },
    currentJti: { type: String, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: { type: String, default: null },
    rotatedAt: { type: Date, default: null },
    ip: { type: String, default: "" },
    userAgent: { type: String, default: "" },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

coreSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL cleanup

export default (conn) => conn.models.CoreSession || conn.model("CoreSession", coreSessionSchema);
