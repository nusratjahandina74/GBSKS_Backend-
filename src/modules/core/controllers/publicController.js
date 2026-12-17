import {
  Organization,
  Branch,
  Project,
  CmsPage,
  ServiceOffering,
  NewsEvent,
  SuccessStory,
  ImpactCounter,
  GalleryItem,
  AboutContent,
  DonationCause,
  Donation,
  ContactMessage,
  PublicApplication,
  Identity,
  CoreCounter,
} from "../models/index.js";
import { DEFAULT_ORGANIZATION } from "../catalog.js";
import { Course, Trainee } from "../../training/models/index.js";
import { Doctor, WelfareScheme, Patient } from "../../medical/models/index.js";
import Student from "../../../models/Student.js";

// ---------------------------------------------------------------------------
// PUBLIC (unauthenticated) content API — /api/public/*
//
// Powers the public website & CMS with 100% dynamic data (org profile, branches,
// courses, doctors, welfare schemes, CMS pages, news, stories, causes, stats).
// Reads are intentionally UN-scoped: the public site shows every active branch /
// catalogue entry. Writes are limited to the public intake forms (contact,
// application, donation) and are always created as "pending/new".
// ---------------------------------------------------------------------------

const fail = (res, err, tag) => {
  console.error(`[public:${tag}]`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};

// Website theme colours (top bar, navbar, footer, primary, accent, heading, subheading) — defaults + hex validation. Applied on every response so
// older documents saved before these fields existed still return usable colours.
const THEME_DEFAULTS = {
  topBarColor: "#ffffff",
  navbarColor: "#047857",
  footerColor: "#065f46",
  primaryColor: "#059669",
  accentColor: "#d97706",
  headingColor: "#0f172a",
  subheadingColor: "#047857",
};
const THEME_KEYS = Object.keys(THEME_DEFAULTS);
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const withThemeColors = (org) => {
  const o = org && typeof org.toObject === "function" ? org.toObject() : { ...(org || {}) };
  for (const k of THEME_KEYS) o[k] = HEX_COLOR.test(String(o[k] || "").trim()) ? String(o[k]).trim().toLowerCase() : THEME_DEFAULTS[k];
  return o;
};

// Payment accounts (bKash / Nagad / Bank) edited in Super Admin -> Brand &
// Footer. Always returned with every key present (older documents saved before
// the structured bank fields existed still work) and trimmed, so the Donate page
// can show the live CMS values with a Copy button. These are PUBLIC by design –
// donors need them to send money.
const PAYMENT_DEFAULTS = {
  aamarpayEnabled: true,
  manualPaymentEnabled: true,
  bkashNumber: "",
  nagadNumber: "",
  bankName: "",
  accountName: "",
  accountNumber: "",
  branchName: "",
  routingNumber: "",
  swiftCode: "",
  bankDetails: "",
};
const withPaymentSettings = (org) => {
  const o = { ...(org || {}) };
  const ps = { ...PAYMENT_DEFAULTS, ...(o.paymentSettings || {}) };
  for (const k of Object.keys(PAYMENT_DEFAULTS)) {
    if (typeof PAYMENT_DEFAULTS[k] === "string") ps[k] = String(ps[k] ?? "").trim();
    else ps[k] = ps[k] !== false;
  }
  o.paymentSettings = ps;
  return o;
};

const LIMIT = (n) => ({ page: 1, limit: n });

export const getOrganization = async (_req, res) => {
  try {
    let organization = await Organization.findOne().lean();
    if (!organization) organization = DEFAULT_ORGANIZATION;
    return res.status(200).json({ success: true, organization: withPaymentSettings(withThemeColors(organization)) });
  } catch (err) {
    return fail(res, err, "getOrganization");
  }
};

export const listProjects = async (_req, res) => {
  try {
    const projects = await Project.find({ isEnabled: true }).sort({ order: 1, key: 1 }).lean();
    return res.status(200).json({ success: true, items: projects });
  } catch (err) {
    return fail(res, err, "listProjects");
  }
};

export const listBranches = async (req, res) => {
  try {
    const filter = { isActive: true };
    if (req.query.project) filter.enabledProjects = req.query.project;
    if (req.query.division) filter.division = req.query.division;
    const branches = await Branch.find(filter).sort({ order: 1, name: 1 }).limit(200).lean();
    return res.status(200).json({ success: true, items: branches });
  } catch (err) {
    return fail(res, err, "listBranches");
  }
};

export const listServices = async (req, res) => {
  try {
    const filter = { isActive: true };
    if (req.query.project) filter.projectKey = req.query.project;
    const items = await ServiceOffering.find(filter).sort({ order: 1, title: 1 }).lean();
    return res.status(200).json({ success: true, items });
  } catch (err) {
    return fail(res, err, "listServices");
  }
};

export const listCourses = async (_req, res) => {
  try {
    const items = await Course.find({ isActive: true })
      .sort({ order: 1, title: 1 })
      .select("code title description durationMonths totalHours level mode modules feeOptions")
      .lean();
    return res.status(200).json({ success: true, items });
  } catch (err) {
    return fail(res, err, "listCourses");
  }
};

export const getCourse = async (req, res) => {
  try {
    const item = await Course.findOne({ _id: req.params.id, isActive: true }).lean();
    if (!item) return res.status(404).json({ success: false, message: "Course not found." });
    return res.status(200).json({ success: true, item });
  } catch (err) {
    return fail(res, err, "getCourse");
  }
};

export const listDoctors = async (req, res) => {
  try {
    const filter = { isActive: true };
    if (req.query.specialization) filter.specialization = req.query.specialization;
    if (req.query.branchId) filter.branchId = req.query.branchId;
    const items = await Doctor.find(filter)
      .sort({ name: 1 })
      .select("name specialization qualification regNo consultationFee branchId photo schedule")
      .lean();
    return res.status(200).json({ success: true, items });
  } catch (err) {
    return fail(res, err, "listDoctors");
  }
};

export const listWelfareSchemes = async (_req, res) => {
  try {
    const items = await WelfareScheme.find({ isActive: true }).sort({ order: 1, name: 1 }).lean();
    return res.status(200).json({ success: true, items });
  } catch (err) {
    return fail(res, err, "listWelfareSchemes");
  }
};

export const listCauses = async (_req, res) => {
  try {
    const items = await DonationCause.find({ isActive: true }).sort({ order: 1, title: 1 }).lean();
    return res.status(200).json({ success: true, items });
  } catch (err) {
    return fail(res, err, "listCauses");
  }
};

export const listNews = async (req, res) => {
  try {
    const filter = { isActive: true };
    if (req.query.category) filter.category = req.query.category;
    // Panel-scoped visibility. A "notice" carrying targetPanels is only visible
    // to the panels it names; items with no targetPanels stay global.
    if (req.query.panel) {
      filter.$or = [{ targetPanels: req.query.panel }, { targetPanels: { $size: 0 } }];
    }
    const items = await NewsEvent.find(filter).sort({ publishedAt: -1 }).limit(50).lean();
    return res.status(200).json({ success: true, items });
  } catch (err) {
    return fail(res, err, "listNews");
  }
};

export const getNews = async (req, res) => {
  try {
    const item = await NewsEvent.findOne({ slug: req.params.slug, isActive: true }).lean();
    if (!item) return res.status(404).json({ success: false, message: "Not found." });
    return res.status(200).json({ success: true, item });
  } catch (err) {
    return fail(res, err, "getNews");
  }
};

export const listStories = async (_req, res) => {
  try {
    const items = await SuccessStory.find({ isActive: true }).sort({ order: 1 }).lean();
    return res.status(200).json({ success: true, items });
  } catch (err) {
    return fail(res, err, "listStories");
  }
};

// About content (singleton) — story, mission, vision, leadership + slider.
export const getAbout = async (_req, res) => {
  try {
    const about = (await AboutContent.findOne({ isActive: true }).lean())
      || (await AboutContent.findOne().lean())
      || null;
    return res.status(200).json({ success: true, about });
  } catch (err) {
    return fail(res, err, "getAbout");
  }
};

// Public gallery — photo cards (image + heading + paragraph).
export const listGallery = async (_req, res) => {
  try {
    const items = await GalleryItem.find({ isActive: true }).sort({ order: 1, createdAt: -1 }).lean();
    return res.status(200).json({ success: true, items });
  } catch (err) {
    return fail(res, err, "listGallery");
  }
};

export const getPage = async (req, res) => {
  try {
    const page = await CmsPage.findOne({ slug: req.params.slug, isActive: true, isPublished: true }).lean();
    if (!page) return res.status(404).json({ success: false, message: "Page not found." });
    return res.status(200).json({ success: true, page });
  } catch (err) {
    return fail(res, err, "getPage");
  }
};

// One aggregated payload so the landing page renders from a single request.
export const getHome = async (_req, res) => {
  try {
    const [rawOrg, branches, services, courses, doctors, welfareSchemes, causes, news, stories, page, counters, about, gallery] =
      await Promise.all([
        Organization.findOne().lean(),
        Branch.find({ isActive: true }).sort({ order: 1 }).limit(12).lean(),
        ServiceOffering.find({ isActive: true }).sort({ order: 1 }).limit(12).lean(),
        Course.find({ isActive: true }).sort({ order: 1 }).limit(8).select("code title durationMonths feeOptions").lean(),
        Doctor.find({ isActive: true }).sort({ name: 1 }).limit(8).select("name specialization consultationFee branchId").lean(),
        WelfareScheme.find({ isActive: true }).sort({ order: 1 }).limit(8).lean(),
        DonationCause.find({ isActive: true }).sort({ order: 1 }).limit(8).lean(),
        NewsEvent.find({ isActive: true }).sort({ publishedAt: -1 }).limit(4).lean(),
        SuccessStory.find({ isActive: true }).sort({ order: 1 }).limit(4).lean(),
        CmsPage.findOne({ slug: "home", isActive: true, isPublished: true }).lean(),
        ImpactCounter.find({ isActive: true }).sort({ order: 1 }).lean(),
        AboutContent.findOne({ isActive: true }).lean(),
        GalleryItem.find({ isActive: true }).sort({ order: 1, createdAt: -1 }).limit(24).lean(),
      ]);

    // Live counts (unscoped — the public site is a global view). Each value here
    // backs one metric an Impact Counter card can reference by name.
    const [
      students, trainees, patients, totalBranches,
      schoolBranches, trainingBranches, medicalBranches, donors, staff,
    ] = await Promise.all([
      Student.estimatedDocumentCount().catch(() => 0),
      Trainee.estimatedDocumentCount().catch(() => 0),
      Patient.estimatedDocumentCount().catch(() => 0),
      Branch.countDocuments({ isActive: true }),
      Branch.countDocuments({ isActive: true, enabledProjects: "school" }),
      Branch.countDocuments({ isActive: true, enabledProjects: "training" }),
      Branch.countDocuments({ isActive: true, enabledProjects: "medical" }),
      Identity.countDocuments({ role: "donor", isActive: true }).catch(() => 0),
      Identity.countDocuments({ role: { $nin: ["donor", "student", "trainee", "patient"] }, isActive: true }).catch(() => 0),
    ]);

    const metrics = {
      students,
      trainees,
      patients,
      branches: totalBranches,
      schoolBranches,
      trainingBranches,
      medicalBranches,
      donors,
      staff,
      studentsTrainees: students + trainees,
    };

    // Resolve each CMS-managed card: live metric or a fixed custom value.
    const impactCounters = counters.map((c) => ({
      ...c,
      value: c.valueType === "custom" ? Number(c.value || 0) : Number(metrics[c.metric] ?? 0),
    }));

    return res.status(200).json({
      success: true,
      organization: withPaymentSettings(withThemeColors(rawOrg || DEFAULT_ORGANIZATION)),
      branches,
      services,
      courses,
      doctors,
      welfareSchemes,
      causes,
      news,
      stories,
      page,
      about,
      gallery,
      impactCounters,
      stats: { students, trainees, patients, branches: totalBranches, ...metrics },
    });
  } catch (err) {
    return fail(res, err, "getHome");
  }
};

// --- Public intake forms ----------------------------------------------------

export const postContact = async (req, res) => {
  try {
    const { name, email, phone, subject, message, branchId } = req.body || {};
    if (!name || !message) return res.status(400).json({ success: false, message: "Name and message are required." });
    const item = await ContactMessage.create({ name, email, phone, subject, message, branchId: branchId || null });
    return res.status(201).json({ success: true, message: "Thank you — your message has been received.", item });
  } catch (err) {
    return fail(res, err, "postContact");
  }
};

export const postApplication = async (req, res) => {
  try {
    const { type, name, phone, email, projectKey, branchId, courseId, doctorId, preferredDate, message, payload } = req.body || {};
    if (!type || !name) return res.status(400).json({ success: false, message: "Application type and name are required." });
    const item = await PublicApplication.create({
      type,
      name,
      phone,
      email,
      projectKey: projectKey || "general",
      branchId: branchId || null,
      courseId: courseId || null,
      doctorId: doctorId || null,
      preferredDate: preferredDate || null,
      message,
      payload: payload && typeof payload === "object" ? payload : {},
      status: "new",
    });
    return res.status(201).json({ success: true, message: "Your application has been submitted. We will contact you shortly.", item: { id: item._id, status: item.status } });
  } catch (err) {
    return fail(res, err, "postApplication");
  }
};

const nextReceiptNo = async (branchId) => {
  const year = new Date().getFullYear();
  const key = `donation:${branchId || "global"}:${year}`;
  const doc = await CoreCounter.findByIdAndUpdate(key, { $inc: { seq: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return `GBSKS/DON/${year}/${String(doc.seq).padStart(5, "0")}`;
};

export const postDonation = async (req, res) => {
  try {
    const { donorName, phone, email, address, amount, type, method, trxRef, purpose, causeId, branchId, note } = req.body || {};
    const value = Number(amount);
    if (!donorName || !Number.isFinite(value) || value <= 0) {
      return res.status(400).json({ success: false, message: "Donor name and a valid amount are required." });
    }
    const receiptNo = await nextReceiptNo(branchId);
    const item = await Donation.create({
      donorName,
      phone,
      email,
      address,
      amount: value,
      type: type || "general",
      method: method || "cash",
      trxRef,
      purpose,
      causeId: causeId || null,
      branchId: branchId || null,
      note,
      receiptNo,
      status: "pending",
    });
    // Reflect the pledge on the cause's running total (confirmation is done by staff).
    if (causeId) {
      await DonationCause.updateOne({ _id: causeId }, { $inc: { collectedAmount: value } }).catch(() => {});
    }
    return res.status(201).json({ success: true, message: "Thank you for your donation.", item: { id: item._id, receiptNo: item.receiptNo, status: item.status } });
  } catch (err) {
    return fail(res, err, "postDonation");
  }
};
