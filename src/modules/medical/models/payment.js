import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped payment received against a bill.
export default (conn) =>
  define(conn, "Payment", {
    ...branchMeta,
    receiptNo: { type: String, default: "", index: true },
    billId: { type: ObjectId, ref: "Bill", required: true, index: true },
    patientId: { type: ObjectId, ref: "Patient", default: null, index: true },
    amount: { type: Number, required: true, default: 0 },
    method: { type: String, default: "cash" }, // cash / card / mobile / bkash / nagad
    trxRef: { type: String, default: "" },
    receivedBy: { type: ObjectId, default: null },
    paidAt: { type: Date, default: () => new Date() },
    note: { type: String, default: "" },
  });
