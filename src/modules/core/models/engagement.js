import { ObjectId, branchMeta, catalogMeta, define } from "../../shared/schema.js";

// ---------------------------------------------------------------------------
// Public ENGAGEMENT models (Core DB): donation causes + donations, contact
// messages and public form intake (online admission / course application /
// doctor appointment). All values are data — nothing is hard-coded.
// ---------------------------------------------------------------------------

export const defineDonationCause = (conn) =>
  define(conn, "DonationCause", {
    ...catalogMeta,
    title: { type: String, required: true, trim: true },
    slug: { type: String, default: "", lowercase: true, trim: true },
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    targetAmount: { type: Number, default: 0 },
    collectedAmount: { type: Number, default: 0 },
    order: { type: Number, default: 0 },
  });

export const defineDonation = (conn) =>
  define(conn, "Donation", {
    ...branchMeta,
    receiptNo: { type: String, default: "", index: true },
    donorId: { type: ObjectId, ref: "Identity", default: null, index: true },
    donorName: { type: String, required: true, trim: true },
    phone: { type: String, default: "" },
    email: { type: String, default: "", lowercase: true, trim: true },
    address: { type: String, default: "" },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, default: "BDT" },
    type: { type: String, default: "general", index: true }, // zakat | sadaqah | general | cause
    method: { type: String, default: "cash", index: true }, // bkash | nagad | cash | bank | card | aamarpay
    trxRef: { type: String, default: "" },
    purpose: { type: String, default: "" },
    causeId: { type: ObjectId, ref: "DonationCause", default: null },
    gateway: { type: String, default: "manual", index: true }, // manual | aamarpay
    gatewayStatus: { type: String, default: "", index: true }, // aamarpay: pending | success | failed
    paymentRef: { type: String, default: "" },
    paidAt: { type: Date, default: null },
    status: { type: String, default: "pending", index: true }, // pending | confirmed | cancelled
    note: { type: String, default: "" },
  });

export const defineDonationImpact = (conn) =>
  define(conn, "DonationImpact", {
    ...branchMeta,
    donationId: { type: ObjectId, ref: "Donation", default: null, index: true },
    donorId: { type: ObjectId, ref: "Identity", default: null, index: true },
    project: { type: String, default: "general", index: true }, // general | school | training | medical
    cause: { type: String, default: "" },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    beneficiaries: { type: Number, default: 0 },
    amountUsed: { type: Number, default: 0 },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    updatedBy: { type: ObjectId, ref: "Identity", default: null },
  });

export const defineContactMessage = (conn) =>
  define(conn, "ContactMessage", {
    ...catalogMeta,
    name: { type: String, required: true, trim: true },
    email: { type: String, default: "", lowercase: true, trim: true },
    phone: { type: String, default: "" },
    subject: { type: String, default: "" },
    message: { type: String, required: true },
    branchId: { type: ObjectId, default: null, index: true },
    status: { type: String, default: "new", index: true }, // new | read | replied
    replyNote: { type: String, default: "" },
  });

export const definePublicApplication = (conn) =>
  define(conn, "PublicApplication", {
    ...catalogMeta,
    type: { type: String, required: true, index: true }, // school-admission | training-course | doctor-appointment | volunteer | job
    projectKey: { type: String, default: "general", index: true }, // school | training | medical | general
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: "" },
    email: { type: String, default: "", lowercase: true, trim: true },
    branchId: { type: ObjectId, default: null, index: true },
    courseId: { type: ObjectId, default: null },
    doctorId: { type: ObjectId, default: null },
    preferredDate: { type: Date, default: null },
    message: { type: String, default: "" },
    // Arbitrary extra answers captured by the public form (class, gender, …).
    payload: { type: Object, default: {} },
    status: { type: String, default: "new", index: true }, // new | reviewing | approved | rejected
    handledNote: { type: String, default: "" },
  });
