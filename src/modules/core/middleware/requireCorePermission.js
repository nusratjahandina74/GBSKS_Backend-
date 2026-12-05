import { hasPermission } from "../services/permissionService.js";

// ---------------------------------------------------------------------------
// Permission guard (Phase P1). Grants access when the caller's role holds the
// required permission key, or when the caller is a superAdmin. The role ->
// permission mapping is read from the database, so new roles and permissions
// are enforced immediately with no code change.
//
// Usage:  router.post("/branches", coreAuthMiddleware(), requireCorePermission("branch:create"), handler)
// ---------------------------------------------------------------------------
export const requireCorePermission = (permission) => async (req, res, next) => {
  try {
    const user = req.coreUser;
    if (!user) {
      return res.status(401).json({ success: false, message: "Authentication required.", code: "NO_TOKEN" });
    }
    const allowed = await hasPermission(user.role, permission, { isSuperAdmin: user.isSuperAdmin });
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action.",
        code: "FORBIDDEN",
        permission,
      });
    }
    return next();
  } catch (err) {
    console.error("[requireCorePermission]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
