import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// A trainee's marks/grades for one assessment.
export default (conn) =>
  define(conn, "AssessmentResult", {
    ...branchMeta,
    assessmentId: { type: ObjectId, ref: "Assessment", required: true, index: true },
    traineeId: { type: ObjectId, ref: "Trainee", required: true, index: true },
    marks: { type: Number, default: 0 },
    grade: { type: String, default: "" },
    remark: { type: String, default: "" },
  });
