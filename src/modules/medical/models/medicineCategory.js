import { catalogMeta, define } from "../../shared/schema.js";

// Global medicine category catalogue (reference data, editable, shared by all branches).
export default (conn) =>
  define(conn, "MedicineCategory", {
    ...catalogMeta,
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    order: { type: Number, default: 0 },
  });
