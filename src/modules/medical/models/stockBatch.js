import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped medicine stock batch (per-branch pricing & expiry tracking).
export default (conn) =>
  define(conn, "StockBatch", {
    ...branchMeta,
    medicineId: { type: ObjectId, ref: "Medicine", required: true, index: true },
    batchNo: { type: String, required: true, trim: true },
    expiry: { type: Date, default: null },
    qtyOnHand: { type: Number, default: 0 },
    costPrice: { type: Number, default: 0 },
    salePrice: { type: Number, default: 0 },
    supplierId: { type: ObjectId, ref: "Supplier", default: null, index: true },
  });
