import { AboutContent } from "../models/index.js";
import { coreAudit } from "../services/coreAudit.js";
import { pick } from "../utils/helpers.js";

// ---------------------------------------------------------------------------
// About content (SINGLETON). One document backs both the home page's About
// section and the dedicated /site/about page: story, mission, vision, the
// leadership message and up to 10 slider images. Edited from the Super Admin
// CMS ("About & Slider" tab) — every save is live on the public site.
// ---------------------------------------------------------------------------

const WRITABLE = [
  "heading",
  "subheading",
  "story",
  "missionTitle",
  "missionText",
  "visionTitle",
  "visionText",
  "leadershipName",
  "leadershipTitle",
  "leadershipMessage",
  "leadershipPhoto",
  "images",
  "isActive",
];

const fail = (res, err, tag) => {
  console.error(`[core:${tag}]`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};

export const getAbout = async (_req, res) => {
  try {
    const about = (await AboutContent.findOne().lean()) || {};
    return res.status(200).json({ success: true, about });
  } catch (err) {
    return fail(res, err, "getAbout");
  }
};

export const updateAbout = async (req, res) => {
  try {
    const payload = pick(req.body || {}, WRITABLE);
    // Only keep real image entries — never persist empty placeholders.
    if (Array.isArray(payload.images)) {
      payload.images = payload.images.filter((i) => i && (i.image || i.caption));
    }
    const doc = (await AboutContent.findOne()) || new AboutContent();
    const before = doc.toObject();
    Object.assign(doc, payload);
    await doc.save();

    await coreAudit(req, "about.updated", {
      entityType: "AboutContent",
      entityId: doc._id,
      summary: "About & slider content updated",
      before,
      after: doc,
    });

    return res.status(200).json({ success: true, message: "About content saved.", about: doc });
  } catch (err) {
    if (err?.name === "ValidationError") {
      return res.status(400).json({ success: false, message: "Invalid About content." });
    }
    return fail(res, err, "updateAbout");
  }
};
