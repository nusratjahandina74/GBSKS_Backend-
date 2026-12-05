import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped pharmacy dispensation against a prescription.
export default (conn) =>
  define(conn, "Dispense", {
    ...branchMeta,
    dispenseNo: { type: String, default: "", index: true },
    prescriptionId: { type: ObjectId, ref: "Prescription", default: null, index: true },
    patientId: { type: ObjectId, ref: "Patient", required: true, index: true },
    items: [
      {
        medicineId: { type: ObjectId, ref: "Medicine", default: null },
        batchId: { type: ObjectId, ref: "StockBatch", default: null },
        name: String,
        qty: { type: Number, default: 0 },
        salePrice: { type: Number, default: 0 },
      },
    ],
    pharmacistId: { type: ObjectId, default: null },
    total: { type: Number, default: 0 },
    dispensedAt: { type: Date, default: () => new Date() },
    status: { type: String, default: "dispensed" },
  });
