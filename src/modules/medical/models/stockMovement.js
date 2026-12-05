import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped stock movement ledger (append-style in/out/adjust).
export default (conn) =>
  define(conn, "StockMovement", {
    ...branchMeta,
    batchId: { type: ObjectId, ref: "StockBatch", required: true, index: true },
    medicineId: { type: ObjectId, ref: "Medicine", default: null, index: true },
    type: { type: String, required: true }, // in / out / adjust
    qty: { type: Number, required: true, default: 0 },
    ref: { type: String, default: "" },
    note: { type: String, default: "" },
    by: { type: ObjectId, default: null },
  });
