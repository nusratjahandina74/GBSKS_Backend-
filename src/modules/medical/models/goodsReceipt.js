import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped goods receipt against a purchase order.
export default (conn) =>
  define(conn, "GoodsReceipt", {
    ...branchMeta,
    grnNo: { type: String, required: true, index: true },
    poId: { type: ObjectId, ref: "PurchaseOrder", default: null, index: true },
    supplierId: { type: ObjectId, ref: "Supplier", default: null, index: true },
    items: [{ medicineId: { type: ObjectId, ref: "Medicine" }, qty: Number, costPrice: Number, batchNo: String, expiry: Date }],
    total: { type: Number, default: 0 },
    receivedAt: { type: Date, default: () => new Date() },
    receivedBy: { type: ObjectId, default: null },
  });
