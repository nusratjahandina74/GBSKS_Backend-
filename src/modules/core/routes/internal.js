import express from "express";
import * as internalController from "../controllers/internalController.js";

// ---------------------------------------------------------------------------
// Internal, server-to-server API namespace (/api/internal).
//
// These routes are intentionally NOT behind a user session: the ONLY gate is
// the shared X-Internal-Secret header. That lets the GBSKS Core backend read
// live stats + notices from the School / Training / Medical backends.
// Never expose INTERNAL_API_SECRET to any frontend.
// ---------------------------------------------------------------------------

const router = express.Router();

router.use((req, res, next) => {
  const expected = process.env.INTERNAL_API_SECRET || "";
  const provided = String(req.headers["x-internal-secret"] || "");
  if (!expected || provided !== expected) {
    return res.status(401).json({ success: false, message: "Unauthorized internal request." });
  }
  return next();
});

router.get("/health", internalController.health);
router.get("/stats", internalController.getStats);
router.get("/notices", internalController.getNotices);

export default router;
