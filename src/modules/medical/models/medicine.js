import { ObjectId, catalogMeta, define } from "../../shared/schema.js";

// Global medicine catalogue (dynamic, editable). Pricing & stock live per branch
// on StockBatch so the same medicine can cost differently per branch.
export default (conn) =>
  define(conn, "Medicine", {
    ...catalogMeta,
    name: { type: String, required: true, trim: true },
    genericName: { type: String, default: "" },
    categoryId: { type: ObjectId, ref: "MedicineCategory", default: null, index: true },
    form: { type: String, default: "" }, // tablet / syrup / injection / capsule
    strength: { type: String, default: "" },
    unit: { type: String, default: "pcs" },
    reorderLevel: { type: Number, default: 0 },
    order: { type: Number, default: 0 },
  });
