import { catalogMeta, define } from "../../shared/schema.js";

// Global welfare discount scheme catalogue (dynamic, editable). A scheme defines
// reusable discount RULES — the actual reduction applied to a bill is stored on
// the branch-owned `discount` collection so nothing is hard-coded.
export default (conn) =>
  define(conn, "WelfareScheme", {
    ...catalogMeta,
    code: { type: String, required: true, uppercase: true, trim: true, unique: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    // Either a percentage of the subtotal or a flat amount (percent wins if set).
    percent: { type: Number, default: 0 },
    flatAmount: { type: Number, default: 0 },
    // Which patient categories may use it: general / welfare / any.
    appliesTo: { type: String, default: "welfare" },
    requiresApproval: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  });
