import School from "../models/School.js";
import { isValidObjectId } from "../utils/tenant.js";
import { runWithTenant } from "../utils/tenantContext.js";

// ---------------------------------------------------------------------------
// School scope for the centralised finance consoles (fees, payroll, accounts).
//
// The finance modules are operated by the platform owner (superAdmin) on ONE
// selected school at a time. superAdmin requests normally run with NO tenant
// context (so the global Mongoose tenant plugin does not filter anything).
// For finance routes that is too loose, so this middleware:
//
//   1. requires an explicit, valid `schoolId` (query / body / params) and
//      answers 400 SCHOOL_REQUIRED when it is missing — the UI shows the
//      "Select School" dropdown on that code;
//   2. verifies the school exists (404 otherwise);
//   3. activates the SAME tenant context the plugin uses for school users, so
//      every find / update / delete / count / aggregate and every new document
//      is forced to `schoolId = <selected school>` — a client can never read or
//      write another school's money by mixing ids in a filter or a body.
//
// A non-superAdmin that somehow reaches a route behind this middleware keeps the
// tenant context that authMiddleware already activated (their own school).
// ---------------------------------------------------------------------------
export const requireSchoolScope = async (req, res, next) => {
  try {
    if (req.user?.role !== "superAdmin") return next();

    const requested = req.params?.schoolId ?? req.query?.schoolId ?? req.body?.schoolId;
    if (!requested || !isValidObjectId(String(requested))) {
      return res.status(400).json({ success: false, message: "Please select a school to continue.", code: "SCHOOL_REQUIRED" });
    }
    const exists = await School.exists({ _id: String(requested) });
    if (!exists) return res.status(404).json({ success: false, message: "School not found.", code: "SCHOOL_NOT_FOUND" });

    const tenantId = String(requested);
    req.tenantId = tenantId;
    return runWithTenant({ tenantId, role: "superAdmin", userId: String(req.user.userId) }, () => next());
  } catch (err) {
    console.error("[schoolScope]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
