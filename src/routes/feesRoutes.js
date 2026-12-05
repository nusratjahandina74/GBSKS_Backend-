import express from "express";
import { authMiddleware } from "../middleware/authMiddleware.js";
import { requirePermission } from "../config/permissions.js";
import { requireSchoolScope } from "../middleware/schoolScope.js";
import { setMonthlyFee, payFee, getStudentDue } from "../controllers/feesController.js";

const router = express.Router();

// SuperAdmin only (centralised finance)
router.post("/set", authMiddleware(), requirePermission("fees:configure"), requireSchoolScope, setMonthlyFee);
router.post("/pay", authMiddleware(), requirePermission("fees:record"), requireSchoolScope, payFee);
router.get("/due", authMiddleware(), requirePermission("fees:record"), requireSchoolScope, getStudentDue);

export default router;
