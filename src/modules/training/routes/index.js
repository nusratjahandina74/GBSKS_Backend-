import express from "express";
import { coreAuthMiddleware } from "../../core/middleware/coreAuthMiddleware.js";
import { requireCorePermission } from "../../core/middleware/requireCorePermission.js";
import { resolveProject } from "../../../middleware/projectContext.js";
import { makeCrud, mountCrud } from "../../shared/crudController.js";
import { makeProjectOverview } from "../../shared/projectAdminController.js";
import * as models from "../models/index.js";
import { createCertificate, verifyCertificate } from "../controllers/certificateController.js";

// ---------------------------------------------------------------------------
// Vocational Training API — /api/training/*
//
// Read = <module>:read, write = <module>:manage (DB-driven RBAC). Branch isolation
// is enforced by the training connection's branchScopePlugin, so every list/get/
// update/delete below is automatically scoped to the caller's branch.
// ---------------------------------------------------------------------------
const router = express.Router();

// --- Public -----------------------------------------------------------------
// QR-code certificate verification. Registered before auth so a scanner works
// without a login.
router.get("/certificates/verify/:token", verifyCertificate);

// --- Authenticated + project/branch context --------------------------------
router.use(coreAuthMiddleware(), resolveProject);

const perm = (module) => (action) => requireCorePermission(action === "read" ? `${module}:read` : `${module}:manage`);
const resource = (base, model, module, opts = {}) =>
  mountCrud(router, base, perm(module), makeCrud({ model, label: opts.label || model.modelName, ...opts }));

// ---------------------------------------------------------------------------
// Project-Level Super Admin overview. Fans out across every branch of the
// training project (the School module's master panel is the model). A project
// admin (no branch) sees all branches; a branch user only their own branch.
// ---------------------------------------------------------------------------
const overview = makeProjectOverview({
  project: "training",
  activityKey: "trainees",
  staff: { model: models.Trainer, label: "Trainers", fields: "name email phone branchId isActive expertise", subtitle: (d) => d.expertise || "Trainer" },
  metrics: [
    { key: "batches", label: "Batches", model: models.Batch, type: "count" },
    { key: "trainees", label: "Trainees", model: models.Trainee, type: "count" },
    { key: "enrollments", label: "Enrollments", model: models.Enrollment, type: "count" },
    { key: "certificates", label: "Certificates", model: models.Certificate, type: "count" },
    { key: "feeCollected", label: "Fee collection", model: models.FeePayment, type: "sum", field: "amount", match: { isActive: true } },
  ],
  globals: [
    { key: "courses", label: "Courses (catalogue)", model: models.Course, match: { isActive: true } },
    { key: "courseCategories", label: "Course categories", model: models.CourseCategory },
    { key: "certificateTemplates", label: "Certificate templates", model: models.CertificateTemplate },
  ],
});
router.get("/overview", perm("organization")("read"), overview);

const SEARCHABLE_ID = (f) => f;

resource("/course-categories", models.CourseCategory, "course", {
  label: "Course category",
  branchOwned: false,
  searchFields: ["name"],
  writable: ["name", "description", "order", "isActive"],
  sort: { order: 1, name: 1 },
});

resource("/courses", models.Course, "course", {
  label: "Course",
  branchOwned: false,
  searchFields: ["code", "title", "description"],
  writable: ["code", "title", "categoryId", "description", "durationMonths", "totalHours", "level", "mode", "modules", "feeOptions", "certTemplateId", "order", "isActive"],
  sort: { order: 1, title: 1 },
});

resource("/certificate-templates", models.CertificateTemplate, "course", {
  label: "Certificate template",
  branchOwned: false,
  searchFields: ["name"],
  writable: ["name", "design", "fields", "logo", "order", "isActive"],
  sort: { order: 1, name: 1 },
});

resource("/trainers", models.Trainer, "trainer", {
  label: "Trainer",
  searchFields: ["name", "phone", "email"],
  writable: ["identityId", "name", "phone", "email", "expertise", "bio", "photo", "joinedAt", "isActive"],
  sort: { name: 1 },
});

resource("/trainees", models.Trainee, "trainee", {
  label: "Trainee",
  searchFields: ["traineeNo", "name", "guardianPhone", "phone"],
  writable: ["traineeNo", "identityId", "name", "fatherName", "motherName", "guardianPhone", "phone", "dob", "gender", "address", "photo", "status", "admittedAt", "isActive"],
  filterFields: ["status", SEARCHABLE_ID("identityId")],
  sort: { createdAt: -1 },
});

resource("/batches", models.Batch, "batch", {
  label: "Batch",
  searchFields: ["code"],
  writable: ["courseId", "code", "trainerId", "startDate", "endDate", "capacity", "schedule", "status", "isActive"],
  filterFields: ["courseId", "trainerId", "status"],
  sort: { createdAt: -1 },
});

resource("/batch-sessions", models.BatchSession, "batch", {
  label: "Batch session",
  searchFields: ["topic"],
  writable: ["batchId", "date", "topic", "startTime", "endTime", "isActive"],
  filterFields: ["batchId"],
  sort: { date: -1 },
});

resource("/enrollments", models.Enrollment, "enrollment", {
  label: "Enrollment",
  searchFields: [],
  writable: ["traineeId", "batchId", "status", "admittedAt", "isActive"],
  filterFields: ["traineeId", "batchId", "status"],
  sort: { createdAt: -1 },
});

resource("/attendance", models.Attendance, "attendance", {
  label: "Attendance",
  searchFields: [],
  writable: ["batchId", "sessionId", "traineeId", "date", "status", "remark", "isActive"],
  filterFields: ["batchId", "sessionId", "traineeId", "status"],
  sort: { date: -1 },
});

resource("/assessments", models.Assessment, "assessment", {
  label: "Assessment",
  searchFields: ["title"],
  writable: ["batchId", "type", "title", "fullMarks", "weight", "isActive"],
  filterFields: ["batchId", "type"],
  sort: { createdAt: -1 },
});

resource("/assessment-results", models.AssessmentResult, "assessment", {
  label: "Assessment result",
  searchFields: [],
  writable: ["assessmentId", "traineeId", "marks", "grade", "remark", "isActive"],
  filterFields: ["assessmentId", "traineeId"],
  sort: { createdAt: -1 },
});

resource("/fee-payments", models.FeePayment, "feepayment", {
  label: "Fee payment",
  searchFields: ["receiptNo", "trxRef"],
  writable: ["traineeId", "enrollmentId", "batchId", "amount", "method", "trxRef", "receiptNo", "paidAt", "note", "isActive"],
  filterFields: ["traineeId", "batchId", "method"],
  sort: { paidAt: -1 },
});

// Certificates: list/get/update/delete are generic, but CREATE is custom — it
// mints the QR token and tamper-proof hash via the certificate controller.
const certificateCrud = makeCrud({
  model: models.Certificate,
  label: "Certificate",
  searchFields: ["serialNo"],
  writable: ["status", "snapshot", "isActive"],
  filterFields: ["traineeId", "batchId", "status"],
  sort: { createdAt: -1 },
});
router.get("/certificates", perm("certificate")("read"), certificateCrud.list);
router.get("/certificates/:id", perm("certificate")("read"), certificateCrud.getOne);
router.post("/certificates", perm("certificate")("create"), createCertificate);
router.put("/certificates/:id", perm("certificate")("update"), certificateCrud.update);
router.delete("/certificates/:id", perm("certificate")("delete"), certificateCrud.remove);

export default router;
