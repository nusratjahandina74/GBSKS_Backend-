import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped purchase order raised against a supplier.
export default (conn) =>
  define(conn, "PurchaseOrder", {
    ...branchMeta,
    poNo: { type: String, required: true, index: true },
    supplierId: { type: ObjectId, ref: "Supplier", required: true, index: true },
    items: [{ medicineId: { type: ObjectId, ref: "Medicine" }, qty: Number, costPrice: Number }],
    total: { type: Number, default: 0 },
    status: { type: String, default: "draft" }, // draft / ordered / received / cancelled
    orderedAt: { type: Date, default: null },
    notes: { type: String, default: "" },
  });
