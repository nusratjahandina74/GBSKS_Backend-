import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped welfare discount applied to a bill (the "welfare discount option"
// requested for medical billing). Rules themselves live on the WelfareScheme
// catalogue; this record is the concrete, approvable application of a rule.
export default (conn) =>
  define(conn, "Discount", {
    ...branchMeta,
    billId: { type: ObjectId, ref: "Bill", default: null, index: true },
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    schemeId: { type: ObjectId, ref: "WelfareScheme", default: null, index: true },
    percent: { type: Number, default: 0 },
    amount: { type: Number, default: 0 },
    reason: { type: String, default: "" },
    status: { type: String, default: "pending" }, // pending / approved / rejected
    approvedBy: { type: ObjectId, default: null },
    approvedAt: { type: Date, default: null },
  });
