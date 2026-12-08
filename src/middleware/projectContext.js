import { ALL_PROJECTS, getConnection } from "../config/connections.js";
import { runWithContext } from "../utils/context.js";
import { isValidObjectId } from "../utils/tenant.js";

// ---------------------------------------------------------------------------
// Project + branch resolver (Phase P1).
//
// Runs AFTER authentication. It decides which physical database the request may
// touch and which branch it is pinned to, then activates that context for the
// rest of the request (branchScopePlugin reads it on every query).
//
// Project resolution (owner constraint 3 — a user can never hop databases):
//   * superAdmin  -> X-Project header, else the route namespace, else their own
//                    project, else "core";
//   * everyone else -> their account's project is authoritative; if the URL
//                    names a DIFFERENT project the request is rejected (403).
//
// Branch resolution:
//   * superAdmin MAY pass branchId to focus on one branch, or omit it to work
//     across all branches;
//   * everyone else is FORCED to their own branch — a client-supplied branchId
//     is ignored entirely.
// ---------------------------------------------------------------------------

const projectFromPath = (path = "") => {
  const match = /\/api\/(core|school|training|medical)(?:\/|$)/.exec(String(path));
  return match ? match[1] : null;
};

export const resolveProject = (req, res, next) => {
  const user = req.coreUser || req.user || null;
  if (!user) {
    return res.status(401).json({ success: false, message: "Authentication required.", code: "NO_TOKEN" });
  }

  const isSuperAdmin = Boolean(user.isSuperAdmin || user.role === "superAdmin");
  const pathProject = projectFromPath(req.originalUrl || req.path);
  const headerProject = isSuperAdmin ? req.headers["x-project"] : null;

  let project;
  if (isSuperAdmin) {
    project = headerProject || pathProject || user.project || "core";
  } else {
    project = user.project || pathProject;
    if (pathProject && project && pathProject !== project) {
      return res.status(403).json({ success: false, message: "You do not have access to this project.", code: "PROJECT_FORBIDDEN" });
    }
  }

  if (!project || !ALL_PROJECTS.includes(project)) {
    return res.status(400).json({ success: false, message: "Unknown or missing project.", code: "PROJECT_REQUIRED" });
  }

  // A backend only OWNS its own domain(s). The routers for a foreign project are
  // still mounted (so cross-portal links / health checks resolve), but that
  // project's models degrade to inert stubs (see modules/*/models/index.js).
  // We must therefore NEVER answer 500 here: a non-owned project simply returns
  // empty results (200 / 404) instead of crashing the page with
  // "Could not load …". The 403 above still stops a non-superAdmin from crossing
  // into a project they do not belong to, and no foreign database is opened.
  const connection = getConnection(project) || null;
  req.projectUnavailable = !connection;

  const requestedBranch = req.query?.branchId ?? req.body?.branchId ?? req.params?.branchId;
  const branchId = isSuperAdmin
    ? isValidObjectId(String(requestedBranch ?? ""))
      ? String(requestedBranch)
      : null
    : user.branchId
      ? String(user.branchId)
      : null;

  req.project = project;
  req.branchId = branchId;

  return runWithContext(
    {
      project,
      branchId,
      connection,
      isSuperAdmin,
      userId: user.userId ? String(user.userId) : null,
    },
    () => next(),
  );
};

// Convenience guard for routes that MUST run inside a resolved project context.
export const requireProjectContext = (req, res, next) => {
  if (!req.project) {
    return res.status(500).json({ success: false, message: "Project context was not resolved.", code: "NO_PROJECT_CONTEXT" });
  }
  return next();
};
