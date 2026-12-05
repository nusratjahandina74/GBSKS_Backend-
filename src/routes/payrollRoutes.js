import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requirePermission } from "../config/permissions.js";
import { requireSchoolScope } from "../middleware/schoolScope.js";
import { objectIdParam } from "../middleware/validate.js";
import {
  listPeople, createStructure, updateStructure, deleteStructure,
  generate, listPayroll, getPayslip, setStatus, bulkPay, deletePayslip, adjustPayslip,
  listMyPayslips, getMyPayslip,
} from "../controllers/payrollController.js";

// HR & Payroll — mounted at /api/payroll.
//   superAdmin : full control, always on ONE selected school (?schoolId= / body.schoolId, enforced
//                by requireSchoolScope + the tenant context).
//   teacher / staff : read-only "My Payslips" (own rows only).
//   schoolAdmin: NO access (they only supply attendance through /api/staff-attendance).
const router = express.Router();
router.param("id", objectIdParam);

// ---- My Payslips (teacher / staff) — declared BEFORE "/:id" so "my" is never read as an id ----
router.get("/my", authMiddleware(["teacher", "staff"]), requirePermission("payslip:read:own"), listMyPayslips);
router.get("/my/:id", authMiddleware(["teacher", "staff"]), requirePermission("payslip:read:own"), getMyPayslip);

// ---- Salary structures (CRUD) ----
router.get("/people", authMiddleware(), requirePermission("payroll:read"), requireSchoolScope, listPeople);
router.post("/structures", authMiddleware(), requirePermission("payroll:structure"), requireSchoolScope, createStructure);
router.put("/structures/:id", authMiddleware(), requirePermission("payroll:structure"), requireSchoolScope, updateStructure);
router.delete("/structures/:id", authMiddleware(), requirePermission("payroll:structure"), requireSchoolScope, deleteStructure);

// ---- Monthly payroll ----
router.get("/", authMiddleware(), requirePermission("payroll:read"), requireSchoolScope, listPayroll);
router.post("/generate", authMiddleware(), requirePermission("payroll:manage"), requireSchoolScope, generate);
router.post("/bulk-pay", authMiddleware(), requirePermission("payroll:manage"), requireSchoolScope, bulkPay);
router.get("/:id", authMiddleware(), requirePermission("payroll:read"), requireSchoolScope, getPayslip);
router.patch("/:id/status", authMiddleware(), requirePermission("payroll:manage"), requireSchoolScope, setStatus);
router.patch("/:id/adjust", authMiddleware(), requirePermission("payroll:manage"), requireSchoolScope, adjustPayslip);
router.delete("/:id", authMiddleware(), requirePermission("payroll:manage"), requireSchoolScope, deletePayslip);

export default router;
