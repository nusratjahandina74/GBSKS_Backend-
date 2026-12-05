import { catalogMeta, define } from "../../shared/schema.js";

// Global laboratory test catalogue (dynamic, editable reference data).
export default (conn) =>
  define(conn, "LabTest", {
    ...catalogMeta,
    code: { type: String, required: true, uppercase: true, trim: true, unique: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: "" },
    sampleType: { type: String, default: "" },
    price: { type: Number, default: 0 },
    turnaroundHours: { type: Number, default: 0 },
    normalRange: { type: String, default: "" },
    unit: { type: String, default: "" },
    order: { type: Number, default: 0 },
  });
