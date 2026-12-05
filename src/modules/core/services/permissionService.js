import { Role } from "../models/index.js";

// ---------------------------------------------------------------------------
// DB-driven permission service (owner "zero hard-coding" requirement).
//
// Roles and their permission keys live in the core database and are managed
// from the Super Admin panel. This service reads them and answers permission
// questions, with a short in-process cache so hot routes do not hit the DB on
// every request. Any role/permission write invalidates the cache immediately.
// ---------------------------------------------------------------------------

const CACHE_TTL_MS = 60_000;
let cache = { at: 0, byRole: new Map() };

const normalize = (roleKey) => String(roleKey || "").toLowerCase();

const load = async () => {
  const roles = await Role.find({ isActive: true }).select("key permissions").lean();
  const byRole = new Map();
  for (const role of roles) byRole.set(normalize(role.key), new Set(role.permissions || []));
  cache = { at: Date.now(), byRole };
};

const ensureFresh = async () => {
  if (Date.now() - cache.at > CACHE_TTL_MS) await load();
};

export const invalidatePermissionCache = () => {
  cache = { at: 0, byRole: new Map() };
};

export const getRolePermissionKeys = async (roleKey) => {
  await ensureFresh();
  return Array.from(cache.byRole.get(normalize(roleKey)) || []);
};

export const hasPermission = async (roleKey, permissionKey, { isSuperAdmin = false } = {}) => {
  if (isSuperAdmin) return true;
  await ensureFresh();
  const permissions = cache.byRole.get(normalize(roleKey));
  if (!permissions) return false;
  return permissions.has("*") || permissions.has(permissionKey);
};

export const hasAnyPermission = async (roleKey, permissionKeys, { isSuperAdmin = false } = {}) => {
  if (isSuperAdmin) return true;
  for (const key of permissionKeys) {
    // eslint-disable-next-line no-await-in-loop
    if (await hasPermission(roleKey, key)) return true;
  }
  return false;
};
