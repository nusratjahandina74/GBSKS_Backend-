import { branchMeta, define } from "../../shared/schema.js";

// Branch-scoped ward (a physical block of beds).
export default (conn) =>
  define(conn, "Ward", {
    ...branchMeta,
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, default: "general" }, // general / cabin / icu / maternity
    floor: { type: String, default: "" },
    capacity: { type: Number, default: 0 },
  });
