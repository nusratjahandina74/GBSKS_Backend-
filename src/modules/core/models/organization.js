import mongoose from "mongoose";

// The single GBSKS organization profile. Drives the public website header,
// footer and — importantly — the runtime-editable localization defaults
// (owner constraint 2: BDT/৳ and +880 by default, editable from Super Admin).
export const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    shortName: { type: String, default: "GBSKS", trim: true },
    tagline: { type: String, default: "" },
    about: { type: String, default: "" },
    logoUrl: { type: String, default: "" },
    faviconUrl: { type: String, default: "" },
    address: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "", lowercase: true, trim: true },
    website: { type: String, default: "" },
    // Public contact channels — drive the Contact section + footer WhatsApp
    // button entirely from the Super Admin settings (no hard-coding).
    whatsapp: { type: String, default: "" },
    hotline: { type: String, default: "" },
    // Contact-page extras — an embedded map link and the office opening hours.
    mapLink: { type: String, default: "" },
    officeHours: { type: String, default: "" },
    socialLinks: {
      facebook: { type: String, default: "" },
      youtube: { type: String, default: "" },
      twitter: { type: String, default: "" },
      linkedin: { type: String, default: "" },
    },
    registrationNo: { type: String, default: "" },
    // Localization defaults (data-driven, never hard-coded in components).
    defaultCurrency: { type: String, default: "BDT" },
    currencySymbol: { type: String, default: "৳" },
    defaultPhonePrefix: { type: String, default: "+880" },
    timezone: { type: String, default: "Asia/Dhaka" },
    defaultLocale: { type: String, default: "bn-BD" },
    // Website theme colours (top bar / navbar / footer) — editable from the
    // Super Admin panel, applied live by the public site layout.
    topBarColor: { type: String, default: "#ffffff", trim: true },
    navbarColor: { type: String, default: "#047857", trim: true },
    footerColor: { type: String, default: "#065f46", trim: true },
    // Full-site brand colours (all editable from Super Admin > Theme Colors).
    // Applied on the public site as CSS custom properties --brand-primary,
    // --brand-accent, --brand-heading and --brand-subheading.
    primaryColor: { type: String, default: "#059669", trim: true },
    accentColor: { type: String, default: "#d97706", trim: true },
    headingColor: { type: String, default: "#0f172a", trim: true },
    subheadingColor: { type: String, default: "#047857", trim: true },
    isActive: { type: Boolean, default: true },
    // Footer — every word/link of the public footer is editable data.
    footer: {
      aboutText: { type: String, default: "" },
      copyright: { type: String, default: "" },
      backgroundImage: { type: String, default: "" },
      showSocial: { type: Boolean, default: true },
      quickLinks: {
        type: [
          {
            label: { type: String, default: "" },
            link: { type: String, default: "" },
          },
        ],
        default: [],
      },
    },
    // Payment gateway / method toggles (driven from Super Admin settings).
    paymentSettings: {
      aamarpayEnabled: { type: Boolean, default: true },
      manualPaymentEnabled: { type: Boolean, default: true },
      // bKash / Nagad personal-or-merchant numbers shown on the Donate page
      // with a 1-click Copy button (e.g. 01819151895).
      bkashNumber: { type: String, default: "", trim: true },
      nagadNumber: { type: String, default: "", trim: true },
      // Structured bank account (local + international donors). `bankDetails`
      // stays as an optional free-text block (extra notes / IBAN / instructions).
      bankName: { type: String, default: "", trim: true },
      accountName: { type: String, default: "", trim: true },
      accountNumber: { type: String, default: "", trim: true },
      branchName: { type: String, default: "", trim: true },
      routingNumber: { type: String, default: "", trim: true },
      swiftCode: { type: String, default: "", trim: true },
      bankDetails: { type: String, default: "" },
    },
  },
  { timestamps: true },
);

export default (conn) => conn.models.Organization || conn.model("Organization", organizationSchema);
