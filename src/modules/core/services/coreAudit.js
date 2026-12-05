import { CoreAuditLog } from "../models/index.js";

// Append-only audit writer for the CENTRAL (core) database. Fire-and-forget:
// an audit failure never breaks the business operation, but it is logged loudly.
// Mirrors utils/audit.js (school side) with the same secret-scrubbing rules.

const SENSITIVE = /pass(word)?|token|secret|authorization|otp|pin/i;

const scrub = (value, depth = 0) => {
  if (value === undefined || value === null) return value;
  if (depth > 4) return "[truncated]";
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => scrub(item, depth + 1));
  if (value instanceof Date) return value;
  if (typeof value === "object") {
    if (typeof value.toObject === "function") value = value.toObject();
    if (value._bsontype === "ObjectId" || typeof value.toHexString === "function") return String(value);
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 40)
        .filter(([key]) => !SENSITIVE.test(key))
        .map(([key, item]) => [key, scrub(item, depth + 1)]),
    );
  }
  if (typeof value === "string") return value.length > 300 ? `${value.slice(0, 300)}…` : value;
  return value;
};

// `req` may be null for system contexts (cron, seed) — pass actor/branchId then.
export const coreAudit = async (req, action, { entityType = "", entityId = "", summary = "", before, after, meta, branchId, actor } = {}) => {
  try {
    const user = req?.coreUser || null;
    await CoreAuditLog.create({
      branchId: branchId ?? user?.branchId ?? null,
      actorId: actor?.id ?? user?.userId ?? null,
      actorRole: actor?.role ?? user?.role ?? "system",
      action,
      entityType,
      entityId: entityId ? String(entityId) : "",
      summary: String(summary).slice(0, 300),
      before: scrub(before),
      after: scrub(after),
      meta: scrub(meta),
      ip: req?.ip || "",
      userAgent: String(req?.headers?.["user-agent"] || "").slice(0, 200),
      requestId: req?.id || "",
    });
  } catch (err) {
    console.error("[CORE AUDIT WRITE FAILED]", action, err?.message);
  }
};
