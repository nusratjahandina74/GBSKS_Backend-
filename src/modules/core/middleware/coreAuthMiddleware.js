import { verifyCoreAccessToken } from "../services/coreTokenService.js";
import { CoreSession, Identity } from "../models/index.js";

// ---------------------------------------------------------------------------
// Authentication for CORE-panel routes (Phase P1).
//
// Verifies the core access token, checks the server-side session and the live
// identity record, then attaches `req.coreUser`. It does NOT set the project /
// branch context — that is done by resolveProject right after, so the branch
// isolation rules live in exactly one place.
//
// Pass allowedRoles to restrict a route to specific role keys (superAdmin is
// always allowed).
// ---------------------------------------------------------------------------
export const coreAuthMiddleware = (allowedRoles = null) => async (req, res, next) => {
  try {
    const header = String(req.headers.authorization || "");
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ success: false, message: "Authentication required.", code: "NO_TOKEN" });
    }

    let claims;
    try {
      claims = verifyCoreAccessToken(token);
    } catch {
      return res.status(401).json({ success: false, message: "Session expired. Please log in again.", code: "TOKEN_EXPIRED" });
    }

    const session = await CoreSession.findOne({ sid: claims.sid });
    if (!session || session.revokedAt) {
      return res.status(401).json({ success: false, message: "Session ended. Please log in again.", code: "SESSION_REVOKED" });
    }

    const identity = await Identity.findById(claims.userId);
    if (!identity || !identity.isActive || identity.isSuspended) {
      return res.status(401).json({ success: false, message: "Account no longer active.", code: "ACCOUNT_INACTIVE" });
    }

    if (allowedRoles && !identity.isSuperAdmin && !allowedRoles.includes(identity.role)) {
      return res.status(403).json({ success: false, message: "You do not have access to this area.", code: "FORBIDDEN" });
    }

    req.coreUser = {
      userId: String(identity._id),
      name: identity.name,
      email: identity.email,
      role: identity.role,
      project: identity.project,
      branchId: identity.branchId ? String(identity.branchId) : null,
      isSuperAdmin: Boolean(identity.isSuperAdmin),
      sid: session.sid,
      identity,
    };
    req.isSuperAdmin = Boolean(identity.isSuperAdmin);

    return next();
  } catch (err) {
    console.error("[coreAuth]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
