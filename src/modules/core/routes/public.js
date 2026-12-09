import express from "express";
import * as publicController from "../controllers/publicController.js";
import * as donorController from "../controllers/donorController.js";
import { aamarpayCallback, aamarpaySuccessPage } from "../controllers/aamarpayController.js";

// ---------------------------------------------------------------------------
// PUBLIC website API — mounted at /api/public (NO authentication).
// Read-only content + the public intake forms. Everything the landing page,
// branch locator, project pages and booking/admission forms need.
// ---------------------------------------------------------------------------
const router = express.Router();

router.get("/health", (_req, res) => res.status(200).json({ success: true, scope: "public" }));

router.get("/organization", publicController.getOrganization);
router.get("/projects", publicController.listProjects);
router.get("/branches", publicController.listBranches);
router.get("/services", publicController.listServices);
router.get("/courses", publicController.listCourses);
router.get("/courses/:id", publicController.getCourse);
router.get("/doctors", publicController.listDoctors);
router.get("/welfare-schemes", publicController.listWelfareSchemes);
router.get("/causes", publicController.listCauses);
router.get("/news", publicController.listNews);
router.get("/news/:slug", publicController.getNews);
router.get("/stories", publicController.listStories);
router.get("/gallery", publicController.listGallery);
router.get("/about", publicController.getAbout);
router.get("/pages/:slug", publicController.getPage);
router.get("/home", publicController.getHome);

router.post("/contact", publicController.postContact);
router.post("/applications", publicController.postApplication);
router.post("/donations", publicController.postDonation);

// Donor self-registration (only donors may self-register — project staff cannot).
router.post("/donor/register", donorController.registerDonor);

// aamarPay callback / IPN (server-side validation + donation confirmation).
router.post("/donations/aamarpay/callback", aamarpayCallback);
router.get("/donations/aamarpay/callback", aamarpayCallback);
router.get("/donations/aamarpay/success", aamarpaySuccessPage);

export default router;
