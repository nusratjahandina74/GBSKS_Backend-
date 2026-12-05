import { ObjectId, catalogMeta, define } from "../../shared/schema.js";

// Global course catalogue (Computer, Electrical, Parlour, Tailoring, Block &
// Batik, …). Reference data shared by every branch — dynamic and editable.
export default (conn) =>
  define(conn, "Course", {
    ...catalogMeta,
    code: { type: String, required: true, uppercase: true, trim: true, unique: true },
    title: { type: String, required: true, trim: true },
    categoryId: { type: ObjectId, ref: "CourseCategory", default: null, index: true },
    description: { type: String, default: "" },
    durationMonths: { type: Number, default: 0 },
    totalHours: { type: Number, default: 0 },
    level: { type: String, default: "" },
    mode: { type: String, default: "" },
    modules: [{ title: String, hours: Number, order: Number }],
    feeOptions: [{ label: String, amount: Number, frequency: String }],
    certTemplateId: { type: ObjectId, ref: "CertificateTemplate", default: null },
    order: { type: Number, default: 0 },
  });
