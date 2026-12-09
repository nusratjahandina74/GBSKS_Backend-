import { Organization } from "../models/index.js";
import { coreAudit } from "../services/coreAudit.js";
import { pick } from "../utils/helpers.js";
import { DEFAULT_ORGANIZATION } from "../catalog.js";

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
    return res.status(200).json({ success: true, organization });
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
    Object.assign(organization, pick(req.body, WRITABLE_FIELDS));
    await organization.save();

    await coreAudit(req, "organization.updated", {
      entityType: "Organization",
      entityId: organization._id,
      summary: "Organization profile updated",
      before,
      after: organization,
    });

    return res.status(200).json({ success: true, message: "Organization updated.", organization });
  } catch (err) {
    console.error("[core:updateOrganization]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
