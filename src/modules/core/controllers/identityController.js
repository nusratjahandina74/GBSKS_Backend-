import { Identity, Role } from "../models/index.js";
import mongoose from "mongoose";
import { coreAudit } from "../services/coreAudit.js";
import { generateTempPassword, validatePassword } from "../../../utils/password.js";
import { revokeAllCoreSessionsForIdentity } from "../services/coreTokenService.js";
import { buildPage, parsePagination } from "../utils/pagination.js";
import { contains } from "../utils/helpers.js";

const PUBLIC_FIELDS =
  "name email phone role project branchId branchAccess isSuperAdmin isActive isSuspended emailVerified mustChangePassword lastLoginAt profile createdAt updatedAt";
const PROFILE_FIELDS = ["name", "phone", "profile", "emailVerified", "isActive", "isSuspended"];

const fail = (res, err, tag) => {
  console.error(`[core:${tag}]`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};

// Branch isolation is enforced automatically by the branchScopePlugin: a
// non-superAdmin only ever sees/edits identities of their own branch, and a
// superAdmin sees all branches (or one when branchId is supplied).
export const listIdentities = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.q) {
      const rx = contains(req.query.q);
      filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
    }
    if (req.query.role) filter.role = String(req.query.role).toLowerCase();
    if (req.query.project) filter.project = req.query.project;
    if (req.query.branchId) {
      const bid = String(req.query.branchId);
      filter.branchId = mongoose.isValidObjectId(bid) ? new mongoose.Types.ObjectId(bid) : bid;
    }
    if (req.query.active === "true") filter.isActive = true;
    if (req.query.active === "false") filter.isActive = false;

    const [items, total] = await Promise.all([
      Identity.find(filter).select(PUBLIC_FIELDS).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Identity.countDocuments(filter),
    ]);

    return res.status(200).json({ success: true, ...buildPage(items, total, page, limit) });
  } catch (err) {
    return fail(res, err, "listIdentities");
  }
};

export const getIdentity = async (req, res) => {
  try {
    const identity = await Identity.findById(req.params.id).select(PUBLIC_FIELDS).lean();
    if (!identity) return res.status(404).json({ success: false, message: "User not found." });
    return res.status(200).json({ success: true, user: identity });
  } catch (err) {
    return fail(res, err, "getIdentity");
  }
};

export const createIdentity = async (req, res) => {
  try {
    const { name, email, phone, role: roleKey, project, branchId, password, profile } = req.body || {};
    if (!name || !email || !roleKey) {
      return res.status(400).json({ success: false, message: "Name, email and role are required." });
    }

    const role = await Role.findOne({ key: String(roleKey).trim().toLowerCase() }).lean();
    if (!role) return res.status(400).json({ success: false, message: "Unknown role." });
    // The platform has exactly ONE Super Admin (provisioned by the seed script).
    // No account — not even another super admin — may create a second one.
    if (role.key === "superadmin") {
      return res.status(403).json({ success: false, message: "Super Admin accounts cannot be created. Only the platform owner exists.", code: "FORBIDDEN" });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (await Identity.exists({ email: normalizedEmail })) {
      return res.status(409).json({ success: false, message: "A user with this email already exists." });
    }

    let tempPassword = null;
    let finalPassword = password;
    if (!finalPassword) {
      tempPassword = generateTempPassword(10);
      finalPassword = tempPassword;
    } else {
      const problem = validatePassword(finalPassword);
      if (problem) return res.status(400).json({ success: false, message: problem });
    }

    const identity = new Identity({
      name: String(name).trim(),
      email: normalizedEmail,
      phone: phone ? String(phone).trim() : "",
      role: role.key,
      project: req.isSuperAdmin ? project || role.project || "core" : req.coreUser.project || "core",
      // The scope plugin also forces branchId on insert for non-superAdmins.
      branchId: req.isSuperAdmin ? branchId || req.branchId || null : req.coreUser.branchId || null,
      password: finalPassword,
      profile: profile && typeof profile === "object" ? profile : {},
      isSuperAdmin: role.key === "superadmin",
      emailVerified: true, // created by an administrator
      mustChangePassword: true,
      createdBy: req.coreUser.userId,
    });
    await identity.save();

    await coreAudit(req, "identity.created", {
      entityType: "Identity",
      entityId: identity._id,
      summary: `${identity.role} created (${identity.email})`,
      after: identity.toObject(),
    });

    return res.status(201).json({
      success: true,
      message: "User created.",
      user: identity.toJSON(),
      ...(tempPassword ? { tempPassword } : {}),
    });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ success: false, message: "A user with this email already exists." });
    return fail(res, err, "createIdentity");
  }
};

export const updateIdentity = async (req, res) => {
  try {
    const identity = await Identity.findById(req.params.id);
    if (!identity) return res.status(404).json({ success: false, message: "User not found." });

    const before = identity.toObject();

    for (const field of PROFILE_FIELDS) {
      if (req.body?.[field] !== undefined) identity[field] = req.body[field];
    }

    // Role / project / branch changes are a superAdmin-only privilege.
    if (req.isSuperAdmin) {
      if (req.body?.role !== undefined) {
        const role = await Role.findOne({ key: String(req.body.role).trim().toLowerCase() }).lean();
        if (!role) return res.status(400).json({ success: false, message: "Unknown role." });
        // The Super Admin role cannot be granted through the API (single-owner rule).
        if (role.key === "superadmin") {
          return res.status(403).json({ success: false, message: "The Super Admin role cannot be assigned.", code: "FORBIDDEN" });
        }
        identity.role = role.key;
        identity.isSuperAdmin = false;
      }
      if (req.body?.project !== undefined) identity.project = req.body.project;
      if (req.body?.branchId !== undefined) identity.branchId = req.body.branchId || null;
    }

    await identity.save();
    await coreAudit(req, "identity.updated", {
      entityType: "Identity",
      entityId: identity._id,
      summary: `Identity updated (${identity.email})`,
      before,
      after: identity.toObject(),
    });

    return res.status(200).json({ success: true, message: "User updated.", user: identity.toJSON() });
  } catch (err) {
    return fail(res, err, "updateIdentity");
  }
};

export const setIdentityStatus = async (req, res) => {
  try {
    const identity = await Identity.findById(req.params.id);
    if (!identity) return res.status(404).json({ success: false, message: "User not found." });

    if (String(identity._id) === String(req.coreUser.userId)) {
      return res.status(400).json({ success: false, message: "You cannot change the status of your own account." });
    }
    // The platform owner (Super Admin) can never be suspended — not even by
    // another super admin.
    if (identity.isSuperAdmin) {
      return res.status(403).json({ success: false, message: "The Super Admin account cannot be suspended.", code: "FORBIDDEN" });
    }

    const before = { isActive: identity.isActive, isSuspended: identity.isSuspended };
    if (req.body?.isActive !== undefined) identity.isActive = Boolean(req.body.isActive);
    if (req.body?.isSuspended !== undefined) identity.isSuspended = Boolean(req.body.isSuspended);
    await identity.save();

    if (!identity.isActive || identity.isSuspended) {
      await revokeAllCoreSessionsForIdentity(identity._id, "account_disabled");
    }

    await coreAudit(req, "identity.status_changed", {
      entityType: "Identity",
      entityId: identity._id,
      summary: `Identity status changed (${identity.email})`,
      before,
      after: { isActive: identity.isActive, isSuspended: identity.isSuspended },
    });

    return res.status(200).json({ success: true, message: "Status updated.", user: identity.toJSON() });
  } catch (err) {
    return fail(res, err, "setIdentityStatus");
  }
};

export const resetIdentityPassword = async (req, res) => {
  try {
    const identity = await Identity.findById(req.params.id);
    if (!identity) return res.status(404).json({ success: false, message: "User not found." });

    const tempPassword = generateTempPassword(10);
    identity.password = tempPassword;
    identity.mustChangePassword = true;
    await identity.save();

    await revokeAllCoreSessionsForIdentity(identity._id, "admin_password_reset");

    await coreAudit(req, "identity.password_reset", {
      entityType: "Identity",
      entityId: identity._id,
      summary: `Password reset by admin (${identity.email})`,
    });

    return res.status(200).json({ success: true, message: "Password reset.", tempPassword });
  } catch (err) {
    return fail(res, err, "resetIdentityPassword");
  }
};

export const removeIdentity = async (req, res) => {
  try {
    const identity = await Identity.findById(req.params.id);
    if (!identity) return res.status(404).json({ success: false, message: "User not found." });

    if (String(identity._id) === String(req.coreUser.userId)) {
      return res.status(400).json({ success: false, message: "You cannot delete your own account." });
    }
    // The platform owner (Super Admin) can never be deleted — not even by
    // another super admin.
    if (identity.isSuperAdmin) {
      return res.status(403).json({ success: false, message: "The Super Admin account cannot be deleted.", code: "FORBIDDEN" });
    }

    // Deactivate rather than hard-delete so audit history and references survive.
    identity.isActive = false;
    identity.isSuspended = true;
    await identity.save();
    await revokeAllCoreSessionsForIdentity(identity._id, "account_deleted");

    await coreAudit(req, "identity.deactivated", {
      entityType: "Identity",
      entityId: identity._id,
      summary: `Identity deactivated (${identity.email})`,
    });

    return res.status(200).json({ success: true, message: "User deactivated." });
  } catch (err) {
    return fail(res, err, "removeIdentity");
  }
};
