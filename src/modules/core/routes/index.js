import express from "express";
import { coreAuthMiddleware } from "../middleware/coreAuthMiddleware.js";
import { requireCorePermission } from "../middleware/requireCorePermission.js";
import { resolveProject } from "../../../middleware/projectContext.js";
import { connectionHealth } from "../../../config/connections.js";

import * as authGateway from "../controllers/authGatewayController.js";
import * as organizationController from "../controllers/organizationController.js";
import * as projectController from "../controllers/projectController.js";
import * as branchController from "../controllers/branchController.js";
import * as roleController from "../controllers/roleController.js";
import * as permissionController from "../controllers/permissionController.js";
import * as identityController from "../controllers/identityController.js";
import * as analyticsController from "../controllers/analyticsController.js";
import * as federationController from "../controllers/federationController.js";
import * as donorController from "../controllers/donorController.js";
import * as aamarpayController from "../controllers/aamarpayController.js";
import * as aboutController from "../controllers/aboutController.js";
import { uploadImage } from "../../../controllers/uploadController.js";
import { makeCrud, mountCrud } from "../../shared/crudController.js";
import {
  CmsPage,
  ServiceOffering,
  NewsEvent,
  SuccessStory,
  ImpactCounter,
  GalleryItem,
  DonationCause,
  Donation,
  ContactMessage,
  PublicApplication,
} from "../models/index.js";

const router = express.Router();

// ---------------------------------------------------------------------------
// Public auth gateway (no access token required).
//   POST /api/core/auth/login    -> core identity, else federated school login
//   POST /api/core/auth/refresh  -> rotate the httpOnly coreRefreshToken cookie
//   POST /api/core/auth/logout   -> revoke the server-side core session
// ---------------------------------------------------------------------------
router.post("/auth/login", authGateway.login);
router.post("/auth/refresh", authGateway.refresh);
router.post("/auth/logout", authGateway.logout);

// Database connectivity probe (no secrets exposed).
router.get("/health", (_req, res) => res.status(200).json({ success: true, databases: connectionHealth() }));

// ---------------------------------------------------------------------------
// Everything below requires a valid core token AND a resolved project/branch
// context (resolveProject activates the branchScopePlugin for the request).
// ---------------------------------------------------------------------------
router.use(coreAuthMiddleware(), resolveProject);

// Cloudinary image upload for the core-authenticated console (GBSKS Main).
// The school-scoped /api/uploads/image route is gated by school-auth roles, so
// this core-auth twin reuses the same controller for the enterprise console.
const rawImage = express.raw({ type: ["image/jpeg", "image/png", "image/webp", "image/gif"], limit: "6mb" });
router.post("/uploads/image", rawImage, uploadImage);

router.get("/auth/me", authGateway.me);
router.post("/auth/change-password", authGateway.changePassword);
router.patch("/auth/change-password", authGateway.changePassword);
// "My Profile" — the logged-in identity edits its OWN name + phone.
router.patch("/auth/profile", authGateway.updateProfile);

// ---------------------------------------------------------------------------
// Donor self-service (donor role + Super Admin).
// ---------------------------------------------------------------------------
router.get("/donor/profile", donorController.getDonorProfile);
router.get("/donor/donations", donorController.getDonorDonations);
router.get("/donor/donations/:id/receipt", donorController.getDonationReceipt);
router.get("/donor/impact", donorController.getDonorImpact);
router.post("/donor/donations", donorController.createDonorDonation);
router.post("/donor/donations/:id/pay/aamarpay", aamarpayController.initiateAamarPay);
router.post("/donations/:id/impact", donorController.addImpactUpdate);

// Organization profile (drives BDT/৳/+880 runtime defaults).
router.get("/organization", requireCorePermission("organization:read"), organizationController.getOrganization);
router.patch("/organization", requireCorePermission("organization:update"), organizationController.updateOrganization);

// Programme projects registry.
router.get("/projects", requireCorePermission("project:read"), projectController.listProjects);
router.patch("/projects/:id", requireCorePermission("project:update"), projectController.updateProject);

// Branches.
router.get("/branches", requireCorePermission("branch:read"), branchController.listBranches);
router.post("/branches", requireCorePermission("branch:create"), branchController.createBranch);
router.get("/branches/:id", requireCorePermission("branch:read"), branchController.getBranch);
router.patch("/branches/:id", requireCorePermission("branch:update"), branchController.updateBranch);
router.put("/branches/:id", requireCorePermission("branch:update"), branchController.updateBranch);
router.delete("/branches/:id", requireCorePermission("branch:delete"), branchController.removeBranch);

// About & slider content (singleton) — drives the home About section and the
// dedicated /site/about page.
router.get("/about", requireCorePermission("cms:read"), aboutController.getAbout);
router.put("/about", requireCorePermission("cms:manage"), aboutController.updateAbout);
router.patch("/about", requireCorePermission("cms:manage"), aboutController.updateAbout);

// Roles & permissions (DB-driven RBAC).
router.get("/roles", requireCorePermission("role:read"), roleController.listRoles);
router.post("/roles", requireCorePermission("role:create"), roleController.createRole);
router.patch("/roles/:id", requireCorePermission("role:update"), roleController.updateRole);
router.put("/roles/:id", requireCorePermission("role:update"), roleController.updateRole);
router.delete("/roles/:id", requireCorePermission("role:delete"), roleController.removeRole);
router.get("/permissions", requireCorePermission("permission:read"), permissionController.listPermissions);

// Identities (users) — branch-isolated for non-superAdmins.
router.get("/identities", requireCorePermission("identity:read"), identityController.listIdentities);
router.post("/identities", requireCorePermission("identity:create"), identityController.createIdentity);
router.get("/identities/:id", requireCorePermission("identity:read"), identityController.getIdentity);
router.patch("/identities/:id", requireCorePermission("identity:update"), identityController.updateIdentity);
router.put("/identities/:id", requireCorePermission("identity:update"), identityController.updateIdentity);
router.post("/identities/:id/status", requireCorePermission("identity:update"), identityController.setIdentityStatus);
router.post("/identities/:id/reset-password", requireCorePermission("identity:update"), identityController.resetIdentityPassword);
router.delete("/identities/:id", requireCorePermission("identity:delete"), identityController.removeIdentity);

// ---------------------------------------------------------------------------
// Consolidated cross-database analytics (Super Admin / Branch Admin dashboard).
// ---------------------------------------------------------------------------
router.get("/analytics/overview", requireCorePermission("organization:read"), analyticsController.overview);
router.get("/analytics/dashboard", requireCorePermission("organization:read"), analyticsController.dashboard);

// ---------------------------------------------------------------------------
// Cross-service federation (GBSKS Core -> GFMSC / PHCTP / PHCP backends).
// Live stats + notices pulled over each remote's /api/internal/* endpoints
// using the shared X-Internal-Secret. Super Admin only.
// ---------------------------------------------------------------------------
router.get("/federation/stats", requireCorePermission("organization:read"), federationController.stats);
router.get("/federation/notices", requireCorePermission("organization:read"), federationController.notices);

// School bridge — live data from the existing school database (default
// connection). Lets one Super Admin login see every school/branch and its
// federated users (Teacher / Student / Guardian) without a second account.
router.get("/analytics/schools", requireCorePermission("organization:read"), analyticsController.listSchools);
router.get("/analytics/school-users", requireCorePermission("organization:read"), analyticsController.listSchoolUsers);

// "Schools Management" — Super Admin school explorer inside /core.
router.get("/schools", requireCorePermission("organization:read"), analyticsController.listSchools);
router.get("/schools/:id/summary", requireCorePermission("organization:read"), analyticsController.schoolSummary);
// One-click hand-off into the legacy school portal (no second login).
router.post("/schools/:id/sso", requireCorePermission("organization:read"), analyticsController.schoolSSO);

// ---------------------------------------------------------------------------
// Website CMS + public engagement management (all DB-driven, branch-AWARE for
// donations/messages/applications but stored in the central database).
// ---------------------------------------------------------------------------
const permMod = (module) => (action) => requireCorePermission(action === "read" ? `${module}:read` : `${module}:manage`);
const resource = (base, model, module, opts = {}) => {
  const handlers = makeCrud({ model, label: opts.label || model.modelName, branchOwned: false, softDelete: false, ...opts });
  // DELETE is bound EXPLICITLY to hardDelete (findByIdAndDelete) for every CMS /
  // engagement resource, so it can never fall back to an isActive:false update.
  // A resource may still opt back in with `softDelete: true`.
  const routeHandlers = opts.softDelete === true ? handlers : { ...handlers, remove: handlers.hardDelete };
  mountCrud(router, base, permMod(module), routeHandlers);
  return handlers;
};

resource("/cms/pages", CmsPage, "cms", {
  label: "CMS page", searchFields: ["slug", "title"],
  writable: ["slug", "title", "subtitle", "hero", "seo", "sections", "isPublished", "order", "isActive"],
  sort: { order: 1, title: 1 },
});
resource("/cms/services", ServiceOffering, "cms", {
  label: "Service", searchFields: ["title", "description"],
  writable: ["title", "description", "icon", "image", "projectKey", "link", "order", "isActive"],
  filterFields: ["projectKey"], sort: { order: 1, title: 1 },
});
resource("/cms/news", NewsEvent, "cms", {
  label: "News / Event", searchFields: ["title", "slug", "excerpt"],
  writable: ["title", "slug", "excerpt", "body", "image", "category", "targetPanels", "publishedAt", "order", "isActive"],
  filterFields: ["category"], sort: { publishedAt: -1 },
});
resource("/cms/impact-counters", ImpactCounter, "cms", {
  label: "Impact counter", searchFields: ["label", "metric"],
  writable: ["label", "icon", "valueType", "metric", "value", "suffix", "order", "isActive"],
  sort: { order: 1, label: 1 },
});
resource("/cms/stories", SuccessStory, "cms", {
  label: "Success story", searchFields: ["title", "personName"],
  writable: ["title", "personName", "photo", "story", "projectKey", "order", "isActive"],
  filterFields: ["projectKey"], sort: { order: 1 },
});
resource("/cms/causes", DonationCause, "cms", {
  label: "Donation cause", searchFields: ["title", "slug"],
  writable: ["title", "slug", "description", "image", "targetAmount", "collectedAmount", "order", "isActive"],
  sort: { order: 1, title: 1 },
});
resource("/cms/gallery", GalleryItem, "cms", {
  label: "Gallery item", searchFields: ["title", "text"],
  writable: ["title", "text", "image", "order", "isActive"],
  sort: { order: 1, createdAt: -1 },
});

resource("/donations", Donation, "donation", {
  label: "Donation", searchFields: ["donorName", "receiptNo", "phone", "email", "trxRef"],
  writable: ["donorName", "phone", "email", "address", "amount", "currency", "type", "method", "trxRef", "purpose", "causeId", "branchId", "status", "note", "isActive"],
  // Donations carry isActive, so force a true hard delete (otherwise DELETE
  // would only deactivate the row and it would stay in the list).
  softDelete: false,
  filterFields: ["type", "method", "status", "branchId"], sort: { createdAt: -1 },
});
const messages = resource("/messages", ContactMessage, "message", {
  label: "Message", searchFields: ["name", "email", "phone", "subject"],
  writable: ["status", "replyNote", "isActive"],
  // Messages carry isActive, so force a true hard delete (otherwise DELETE
  // would only deactivate the row and it would stay in the list).
  softDelete: false,
  filterFields: ["status"], sort: { createdAt: -1 },
});
// Save an admin reply note and mark the message as replied.
router.patch("/messages/:id/reply", permMod("message")("update"), messages.reply);
resource("/applications", PublicApplication, "application", {
  label: "Application", searchFields: ["name", "phone", "email"],
  writable: ["status", "handledNote", "isActive"],
  // Applications carry isActive, so force a true hard delete (otherwise DELETE
  // would only deactivate the row and it would stay in the list).
  softDelete: false,
  filterFields: ["type", "projectKey", "status"], sort: { createdAt: -1 },
});

export default router;
