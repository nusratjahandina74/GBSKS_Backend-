import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped bed inside a ward.
export default (conn) =>
  define(conn, "Bed", {
    ...branchMeta,
    wardId: { type: ObjectId, ref: "Ward", required: true, index: true },
    code: { type: String, required: true, trim: true },
    type: { type: String, default: "general" },
    dailyCharge: { type: Number, default: 0 },
    status: { type: String, default: "available" }, // available / occupied / maintenance
  });
