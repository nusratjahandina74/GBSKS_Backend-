import { Organization } from "../models/index.js";
import { coreAudit } from "../services/coreAudit.js";
import { pick } from "../utils/helpers.js";
import { DEFAULT_ORGANIZATION } from "../catalog.js";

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

const WRITABLE_FIELDS = [
  "name",
  "shortName",
  "tagline",
  "about",
  "logoUrl",
  "faviconUrl",
  "address",
  "phone",
  "email",
  "website",
  "whatsapp",
  "hotline",
  "mapLink",
  "officeHours",
  "socialLinks",
  "registrationNo",
  "footer",
  "paymentSettings",
  "defaultCurrency",
  "currencySymbol",
  "defaultPhonePrefix",
  "timezone",
  "defaultLocale",
  "isActive",
  "topBarColor",
  "navbarColor",
  "footerColor",
  "primaryColor",
  "accentColor",
  "headingColor",
  "subheadingColor",
];

// The organization profile is a single document. Reading creates it on first
// access so the platform always has valid, runtime-editable defaults
// (BDT / ৳ / +880 — owner constraint 2).
export const getOrganization = async (_req, res) => {
  try {
    let organization = await Organization.findOne().lean();
    if (!organization) {
      organization = (await Organization.create(DEFAULT_ORGANIZATION)).toObject();
    }
    return res.status(200).json({ success: true, organization: withThemeColors(organization) });
  } catch (err) {
    console.error("[core:getOrganization]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

export const updateOrganization = async (req, res) => {
  try {
    let organization = await Organization.findOne();
    if (!organization) organization = new Organization(DEFAULT_ORGANIZATION);

    const before = organization.toObject();
    const patch = pick(req.body, WRITABLE_FIELDS);
    // Theme colours must be valid #rrggbb hex; anything else falls back to the default.
    for (const k of THEME_KEYS) {
      if (patch[k] !== undefined) patch[k] = HEX_COLOR.test(String(patch[k]).trim()) ? String(patch[k]).trim().toLowerCase() : THEME_DEFAULTS[k];
    }
    Object.assign(organization, patch);
    await organization.save();

    await coreAudit(req, "organization.updated", {
      entityType: "Organization",
      entityId: organization._id,
      summary: "Organization profile updated",
      before,
      after: organization,
    });

    return res.status(200).json({ success: true, message: "Organization updated.", organization: withThemeColors(organization) });
  } catch (err) {
    console.error("[core:updateOrganization]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
