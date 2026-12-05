import { Identity, Permission, Role } from "../models/index.js";
import { coreAudit } from "../services/coreAudit.js";
import { invalidatePermissionCache } from "../services/permissionService.js";
import { buildPage, parsePagination } from "../utils/pagination.js";
import { contains } from "../utils/helpers.js";

const WRITABLE_FIELDS = ["label", "project", "description", "permissions", "isActive", "order"];

const fail = (res, err, tag) => {
  console.error(`[core:${tag}]`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};

// Ensures every permission key in the role actually exists in the catalogue —
// prevents a typo silently granting nothing (or everything).
const unknownPermissionKeys = async (keys) => {
  if (!Array.isArray(keys)) return ["<permissions must be an array>"];
  if (keys.includes("*")) return [];
  const unique = [...new Set(keys.map((k) => String(k)))];
  const found = await Permission.find({ key: { $in: unique } }).select("key").lean();
  const known = new Set(found.map((permission) => permission.key));
  return unique.filter((key) => !known.has(key));
};

export const listRoles = async (req, res) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};
    if (req.query.q) {
      const rx = contains(req.query.q);
      filter.$or = [{ label: rx }, { key: rx }];
    }
    if (req.query.project) filter.project = req.query.project;

    const [items, total] = await Promise.all([
      Role.find(filter).sort({ order: 1, label: 1 }).skip(skip).limit(limit).lean(),
      Role.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, ...buildPage(items, total, page, limit) });
  } catch (err) {
    return fail(res, err, "listRoles");
  }
};

export const createRole = async (req, res) => {
  try {
    const key = String(req.body?.key || "").trim().toLowerCase();
    const label = String(req.body?.label || "").trim();
    if (!key || !label) return res.status(400).json({ success: false, message: "Role key and label are required." });
    if (key === "superadmin") {
      return res.status(403).json({ success: false, message: "The Super Admin role is reserved and cannot be created.", code: "FORBIDDEN" });
    }

    const existing = await Role.findOne({ key });
    if (existing) return res.status(409).json({ success: false, message: "A role with this key already exists." });

    const unknown = await unknownPermissionKeys(req.body?.permissions || []);
    if (unknown.length) return res.status(400).json({ success: false, message: `Unknown permission keys: ${unknown.join(", ")}` });

    const role = new Role({
      key,
      label,
      project: req.body?.project || "core",
      description: req.body?.description || "",
      permissions: [...new Set((req.body?.permissions || []).map(String))],
      isSystem: false,
      isActive: req.body?.isActive !== false,
      order: Number(req.body?.order) || 0,
    });
    await role.save();
    invalidatePermissionCache();

    await coreAudit(req, "role.created", { entityType: "Role", entityId: role._id, summary: `Role ${role.key} created`, after: role.toObject() });
    return res.status(201).json({ success: true, message: "Role created.", role });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ success: false, message: "A role with this key already exists." });
    return fail(res, err, "createRole");
  }
};

export const updateRole = async (req, res) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: "Role not found." });

    const patch = {};
    for (const field of WRITABLE_FIELDS) {
      if (req.body?.[field] !== undefined) patch[field] = req.body[field];
    }
    if (patch.permissions !== undefined) {
      const unknown = await unknownPermissionKeys(patch.permissions);
      if (unknown.length) return res.status(400).json({ success: false, message: `Unknown permission keys: ${unknown.join(", ")}` });
      patch.permissions = [...new Set(patch.permissions.map(String))];
    }

    const before = role.toObject();
    Object.assign(role, patch);
    await role.save();
    invalidatePermissionCache();

    await coreAudit(req, "role.updated", { entityType: "Role", entityId: role._id, summary: `Role ${role.key} updated`, before, after: role.toObject() });
    return res.status(200).json({ success: true, message: "Role updated.", role });
  } catch (err) {
    return fail(res, err, "updateRole");
  }
};

export const removeRole = async (req, res) => {
  try {
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: "Role not found." });
    if (role.isSystem) return res.status(400).json({ success: false, message: "System roles cannot be deleted.", code: "SYSTEM_ROLE" });

    const inUse = await Identity.countDocuments({ role: role.key });
    if (inUse > 0) {
      return res.status(409).json({ success: false, message: `This role is assigned to ${inUse} user(s). Re-assign them first.` });
    }

    await Role.deleteOne({ _id: role._id });
    invalidatePermissionCache();

    await coreAudit(req, "role.deleted", { entityType: "Role", entityId: role._id, summary: `Role ${role.key} deleted`, before: role.toObject() });
    return res.status(200).json({ success: true, message: "Role deleted." });
  } catch (err) {
    return fail(res, err, "removeRole");
  }
};
