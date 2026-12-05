import { branchMeta, define } from "../../shared/schema.js";

// Branch-scoped materialized daily collection report.
export default (conn) =>
  define(conn, "DailyCollection", {
    ...branchMeta,
    date: { type: Date, required: true },
    cashTotal: { type: Number, default: 0 },
    cardTotal: { type: Number, default: 0 },
    mobileTotal: { type: Number, default: 0 },
    otherTotal: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    billCount: { type: Number, default: 0 },
    notes: { type: String, default: "" },
  });
