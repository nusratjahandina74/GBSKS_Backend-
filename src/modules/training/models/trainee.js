import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped trainee (learner) record.
export default (conn) =>
  define(conn, "Trainee", {
    ...branchMeta,
    traineeNo: { type: String, required: true, index: true },
    identityId: { type: ObjectId, default: null, index: true },
    name: { type: String, required: true, trim: true },
    fatherName: { type: String, default: "" },
    motherName: { type: String, default: "" },
    guardianPhone: { type: String, default: "" },
    phone: { type: String, default: "" },
    dob: { type: Date, default: null },
    gender: { type: String, default: "" },
    address: { type: String, default: "" },
    photo: { type: String, default: "" },
    status: { type: String, default: "active" },
    admittedAt: { type: Date, default: null },
  });
