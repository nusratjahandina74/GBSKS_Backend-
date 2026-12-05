import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped patient record. `category` distinguishes paying (general)
// patients from welfare patients who are eligible for welfare discounts.
export default (conn) =>
  define(conn, "Patient", {
    ...branchMeta,
    patientNo: { type: String, required: true, index: true },
    identityId: { type: ObjectId, default: null, index: true },
    name: { type: String, required: true, trim: true },
    fatherName: { type: String, default: "" },
    motherName: { type: String, default: "" },
    dob: { type: Date, default: null },
    gender: { type: String, default: "" },
    bloodGroup: { type: String, default: "" },
    phone: { type: String, default: "" },
    address: { type: String, default: "" },
    photo: { type: String, default: "" },
    healthCardNo: { type: String, default: "", index: true },
    category: { type: String, default: "general" }, // general | welfare
    status: { type: String, default: "active" },
  });
