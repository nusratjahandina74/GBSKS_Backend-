import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requirePermission } from "../config/permissions.js";
import { requireSchoolScope } from "../middleware/schoolScope.js";
import { objectIdParam } from "../middleware/validate.js";
import { listEntries, categories, createEntry, updateEntry, deleteEntry, report } from "../controllers/accountsController.js";

// Accounts — mounted at /api/accounts. superAdmin only, one selected school per request.
// (Fee collection / receipts / ledger live in /api/fees-dues; salaries in /api/payroll.)
const router = express.Router();
router.param("id", objectIdParam);

router.get("/categories", authMiddleware(), requirePermission("accounts:manage"), requireSchoolScope, categories);
router.get("/entries", authMiddleware(), requirePermission("accounts:manage"), requireSchoolScope, listEntries);
router.post("/entries", authMiddleware(), requirePermission("accounts:manage"), requireSchoolScope, createEntry);
router.put("/entries/:id", authMiddleware(), requirePermission("accounts:manage"), requireSchoolScope, updateEntry);
router.delete("/entries/:id", authMiddleware(), requirePermission("accounts:manage"), requireSchoolScope, deleteEntry);
router.get("/report", authMiddleware(), requirePermission("accounts:report"), requireSchoolScope, report);

export default router;
