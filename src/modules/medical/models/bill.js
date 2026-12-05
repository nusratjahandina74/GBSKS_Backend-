import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped patient bill. Line items are embedded; totals are recomputed
// server-side (never trusted from the client). Welfare discounts recorded on the
// `discount` collection reduce `netTotal`.
export default (conn) =>
  define(conn, "Bill", {
    ...branchMeta,
    billNo: { type: String, required: true, index: true },
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    visitId: { type: ObjectId, ref: "OpdVisit", default: null, index: true },
    admissionId: { type: ObjectId, ref: "IpdAdmission", default: null, index: true },
    items: [
      {
        label: { type: String, default: "" },
        refType: { type: String, default: "" }, // consultation / lab / medicine / bed / other
        refId: { type: ObjectId, default: null },
        qty: { type: Number, default: 1 },
        unitPrice: { type: Number, default: 0 },
        amount: { type: Number, default: 0 },
      },
    ],
    subtotal: { type: Number, default: 0 },
    discountTotal: { type: Number, default: 0 },
    netTotal: { type: Number, default: 0 },
    paidTotal: { type: Number, default: 0 },
    dueTotal: { type: Number, default: 0 },
    status: { type: String, default: "unpaid" }, // draft / unpaid / partial / paid / void
    note: { type: String, default: "" },
  });
