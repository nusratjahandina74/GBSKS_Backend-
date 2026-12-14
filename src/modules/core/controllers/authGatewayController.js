import { Identity } from "../models/index.js";
import {
  CORE_REFRESH_COOKIE,
  CORE_REFRESH_COOKIE_PATH,
  coreRefreshCookieOptions,
  decodeCoreRefreshUnverified,
  revokeAllCoreSessionsForIdentity,
  revokeCoreSessionBySid,
  rotateCoreSession,
  startCoreSession,
} from "../services/coreTokenService.js";
import { coreAudit } from "../services/coreAudit.js";
import { AuthError } from "../../../utils/AuthError.js";
import { validatePassword } from "../../../utils/password.js";
// Reused, UNCHANGED school login handler — the federated fallback (decision D1).
import { login as schoolLogin } from "../../../controllers/authController.js";

const publicUser = (identity) => ({
  id: identity._id,
  name: identity.name,
  email: identity.email,
  phone: identity.phone || "",
  role: identity.role,
  project: identity.project,
  branchId: identity.branchId,
  isSuperAdmin: Boolean(identity.isSuperAdmin),
  mustChangePassword: Boolean(identity.mustChangePassword),
});

// ---------------------------------------------------------------------------
// Unified login gateway (decision D1).
//   1. Look the email up in the CORE identities collection (all non-school
//      roles). If found -> core login flow.
//   2. If not found -> delegate to the EXISTING, UNCHANGED school login so
//      school users keep logging in exactly as before.
// ---------------------------------------------------------------------------
export const login = async (req, res) => {
  try {
    const { email, password, scope } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required." });
    }

    // Optional project scope (core | training | medical). When set:
    //   - unknown emails do NOT fall back to the school login
    //   - only identities whose project matches the scope (or a Super Admin)
    //     are allowed — each programme portal keeps its own login surface.
    const scoped = scope === "core" || scope === "training" || scope === "medical";

    const identity = await Identity.findOne({ email: email.trim().toLowerCase() });

    if (!identity) {
      if (scoped) {
        return res.status(401).json({ success: false, message: "Invalid credentials." });
      }
      // Federated fallback — school roles are served by the untouched school login.
      return schoolLogin(req, res);
    }

    if (scoped) {
      const allowed = identity.isSuperAdmin || identity.project === scope;
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: `This login portal is for ${scope} accounts only. Please use the correct login page.`,
        });
      }
    }

    if (!identity.isActive || identity.isSuspended) {
      await coreAudit(req, "core.login_blocked", {
        entityType: "Identity",
        entityId: identity._id,
        summary: "Inactive or suspended identity login attempt",
        actor: { id: identity._id, role: identity.role },
      });
      return res.status(403).json({ success: false, message: "Your account is not active. Please contact administration." });
    }

    const isMatch = await identity.comparePassword(password);
    if (!isMatch) {
      await coreAudit(req, "core.login_failed", {
        entityType: "Identity",
        entityId: identity._id,
        summary: "Failed core login",
        actor: { id: identity._id, role: identity.role },
      });
      return res.status(401).json({ success: false, message: "Invalid credentials." });
    }

    identity.lastLoginAt = new Date();
    await identity.save();

    const { accessToken, refreshToken } = await startCoreSession(identity, req);
    res.cookie(CORE_REFRESH_COOKIE, refreshToken, coreRefreshCookieOptions());

    await coreAudit(req, "core.login", {
      entityType: "Identity",
      entityId: identity._id,
      summary: `${identity.role} logged in (${identity.project})`,
      actor: { id: identity._id, role: identity.role },
    });

    return res.status(200).json({ success: true, scope: "core", token: accessToken, user: publicUser(identity) });
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.status).json({ success: false, message: error.message, code: error.code });
    }
    console.error("[Core Login Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const refresh = async (req, res) => {
  try {
    const token = req.cookies?.[CORE_REFRESH_COOKIE];
    if (!token) return res.status(401).json({ success: false, message: "No refresh token provided." });

    const { accessToken, refreshToken } = await rotateCoreSession(token);
    res.cookie(CORE_REFRESH_COOKIE, refreshToken, coreRefreshCookieOptions());
    return res.status(200).json({ success: true, token: accessToken });
  } catch (error) {
    if (error instanceof AuthError) {
      res.clearCookie(CORE_REFRESH_COOKIE, { path: CORE_REFRESH_COOKIE_PATH });
      return res.status(error.status).json({ success: false, message: error.message, code: error.code });
    }
    console.error("[Core Refresh Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

export const logout = async (req, res) => {
  try {
    const token = req.cookies?.[CORE_REFRESH_COOKIE];
    const claims = token ? decodeCoreRefreshUnverified(token) : null;
    if (claims?.sid) await revokeCoreSessionBySid(claims.sid, "logout");
  } catch (error) {
    console.error("[Core Logout Error]:", error);
  }
  res.clearCookie(CORE_REFRESH_COOKIE, { path: CORE_REFRESH_COOKIE_PATH });
  return res.status(200).json({ success: true, message: "Logged out." });
};

export const me = async (req, res) => {
  const user = req.coreUser;
  return res.status(200).json({
    success: true,
    user: {
      id: user.userId,
      name: user.name,
      email: user.email,
      phone: user.identity?.phone || "",
      role: user.role,
      project: user.project,
      branchId: user.branchId,
      isSuperAdmin: user.isSuperAdmin,
      mustChangePassword: Boolean(user.identity?.mustChangePassword),
    },
  });
};

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    const identity = req.coreUser.identity;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: "Current and new password are required." });
    }
    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return res.status(400).json({ success: false, message: "Invalid password value." });
    }

    const isMatch = await identity.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: "Current password is incorrect." });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ success: false, message: "New password must be different from the current password." });
    }

    const problem = validatePassword(newPassword);
    if (problem) return res.status(400).json({ success: false, message: problem });

    // The Identity pre-save hook hashes the password; mustChangePassword is cleared.
    identity.password = newPassword;
    identity.mustChangePassword = false;
    await identity.save();

    // Keep the current session; end every other session for this identity.
    await revokeAllCoreSessionsForIdentity(identity._id, "password_changed", req.coreUser.sid);
    await coreAudit(req, "core.password_changed", {
      entityType: "Identity",
      entityId: identity._id,
      summary: "Password changed by the account owner",
    });

    return res.status(200).json({ success: true, message: "Password changed successfully." });
  } catch (error) {
    console.error("[Core ChangePassword Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// PATCH /api/core/auth/profile — the logged-in user edits their OWN name + phone.
// Email, role, project and branch are never editable here.
const PROFILE_PHONE_RE = /^\+?[0-9]{7,16}$/;

export const updateProfile = async (req, res) => {
  try {
    const identity = req.coreUser.identity;
    const body = req.body || {};

    const name = String(body.name ?? "").trim().replace(/\s+/g, " ");
    if (!name) return res.status(400).json({ success: false, message: "Full name is required." });
    if (name.length > 100) return res.status(400).json({ success: false, message: "Full name must be at most 100 characters." });

    // Phone is optional. Spaces, dashes, dots and brackets are ignored; "00…" -> "+…".
    let phone = String(body.phone ?? "").trim().replace(/[\s\-().]/g, "");
    if (phone.startsWith("00")) phone = `+${phone.slice(2)}`;
    if (phone && !PROFILE_PHONE_RE.test(phone)) {
      return res.status(400).json({ success: false, message: "Enter a valid phone number, e.g. +8801819151895 or 01819151895." });
    }

    const before = { name: identity.name, phone: identity.phone || "" };
    identity.name = name;
    identity.phone = phone;
    await identity.save();

    await coreAudit(req, "core.profile_updated", {
      entityType: "Identity",
      entityId: identity._id,
      summary: "Profile updated by the account owner",
      before,
      after: { name: identity.name, phone: identity.phone || "" },
    });

    return res.status(200).json({ success: true, message: "Profile updated successfully.", user: publicUser(identity) });
  } catch (error) {
    console.error("[Core UpdateProfile Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};
