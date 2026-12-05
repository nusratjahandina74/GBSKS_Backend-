import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import { env } from "../../../config/env.js";
import { CoreSession, Identity } from "../models/index.js";
import { AuthError } from "../../../utils/AuthError.js";

// ---------------------------------------------------------------------------
// Token + session service for CORE identities (decision D1).
//
// Uses the SAME proven hardening as the school side (short access token, 30-day
// rotating refresh token, server-side session, reuse detection) but with its own
// issuer/audience so a school token can never be replayed against a core route
// (and vice-versa).
// ---------------------------------------------------------------------------

const ISSUER = "gfmsc-core-api";
const AUDIENCE = "gfmsc-core-web";
const SIGN = { algorithm: "HS256", issuer: ISSUER, audience: AUDIENCE };
const VERIFY = { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE };
const rid = () => crypto.randomBytes(24).toString("hex");

export const CORE_REFRESH_COOKIE = "coreRefreshToken";
export const CORE_REFRESH_COOKIE_PATH = "/api/core/auth";
export const coreRefreshCookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax",
  secure: env.isProd,
  path: CORE_REFRESH_COOKIE_PATH,
  maxAge: env.REFRESH_TOKEN_TTL_MS,
});

export const signCoreAccessToken = (identity, sid) =>
  jwt.sign(
    {
      userId: String(identity._id),
      role: identity.role,
      project: identity.project,
      branchId: identity.branchId ? String(identity.branchId) : null,
      isSuperAdmin: Boolean(identity.isSuperAdmin),
      sid,
      typ: "core-access",
    },
    env.JWT_SECRET,
    { ...SIGN, expiresIn: env.ACCESS_TOKEN_TTL },
  );

const signCoreRefreshToken = (identity, sid, jti) =>
  jwt.sign({ userId: String(identity._id), sid, jti, typ: "core-refresh" }, env.JWT_REFRESH_SECRET, {
    ...SIGN,
    expiresIn: Math.floor(env.REFRESH_TOKEN_TTL_MS / 1000),
  });

export const verifyCoreAccessToken = (token) => {
  const decoded = jwt.verify(token, env.JWT_SECRET, VERIFY);
  if (decoded.typ !== "core-access") throw new jwt.JsonWebTokenError("wrong token type");
  return decoded;
};

export const startCoreSession = async (identity, req) => {
  const sid = rid();
  const jti = rid();
  await CoreSession.create({
    sid,
    identityId: identity._id,
    role: identity.role,
    project: identity.project,
    branchRef: identity.branchId || null,
    currentJti: jti,
    ip: req?.ip || "",
    userAgent: String(req?.headers?.["user-agent"] || "").slice(0, 300),
    expiresAt: new Date(Date.now() + env.REFRESH_TOKEN_TTL_MS),
  });
  return {
    sid,
    accessToken: signCoreAccessToken(identity, sid),
    refreshToken: signCoreRefreshToken(identity, sid, jti),
  };
};

export const rotateCoreSession = async (refreshToken) => {
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET, VERIFY);
  } catch {
    throw new AuthError(401, "Session expired. Please log in again.", "REFRESH_INVALID");
  }
  if (decoded.typ !== "core-refresh") throw new AuthError(401, "Session expired. Please log in again.", "REFRESH_INVALID");

  const session = await CoreSession.findOne({ sid: decoded.sid });
  if (!session || session.revokedAt) throw new AuthError(401, "Session ended. Please log in again.", "SESSION_REVOKED");

  if (session.currentJti !== decoded.jti) {
    // A rotated refresh token was replayed => theft. Kill the whole session.
    await CoreSession.updateOne(
      { _id: session._id },
      { $set: { revokedAt: new Date(), revokedReason: "refresh_reuse_detected" } },
    );
    throw new AuthError(401, "Session ended. Please log in again.", "REFRESH_REUSE");
  }

  const identity = await Identity.findById(decoded.userId);
  if (!identity || identity.isSuspended || !identity.isActive || identity.role !== session.role) {
    await CoreSession.updateOne(
      { _id: session._id },
      { $set: { revokedAt: new Date(), revokedReason: "account_changed" } },
    );
    throw new AuthError(401, "Account no longer active.", "ACCOUNT_CHANGED");
  }

  const newJti = rid();
  const swapped = await CoreSession.findOneAndUpdate(
    { _id: session._id, currentJti: decoded.jti, revokedAt: null },
    { $set: { currentJti: newJti, rotatedAt: new Date() } },
    { returnDocument: "after" },
  );
  if (!swapped) {
    await CoreSession.updateOne(
      { _id: session._id },
      { $set: { revokedAt: new Date(), revokedReason: "refresh_reuse_detected" } },
    );
    throw new AuthError(401, "Session ended. Please log in again.", "REFRESH_REUSE");
  }

  return {
    sid: session.sid,
    accessToken: signCoreAccessToken(identity, session.sid),
    refreshToken: signCoreRefreshToken(identity, session.sid, newJti),
  };
};

export const revokeCoreSessionBySid = (sid, reason = "logout") =>
  CoreSession.updateOne({ sid, revokedAt: null }, { $set: { revokedAt: new Date(), revokedReason: reason } });

export const revokeAllCoreSessionsForIdentity = (identityId, reason = "password_changed", exceptSid = null) =>
  CoreSession.updateMany(
    { identityId, revokedAt: null, ...(exceptSid ? { sid: { $ne: exceptSid } } : {}) },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  );

export const decodeCoreRefreshUnverified = (token) => {
  try {
    return jwt.decode(token) || null;
  } catch {
    return null;
  }
};
