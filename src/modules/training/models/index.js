import { getConnection } from "../../../config/connections.js";
import defineCourseCategory from "./courseCategory.js";
import defineCourse from "./course.js";
import defineCertificateTemplate from "./certificateTemplate.js";
import defineTrainer from "./trainer.js";
import defineTrainee from "./trainee.js";
import defineBatch from "./batch.js";
import defineBatchSession from "./batchSession.js";
import defineEnrollment from "./enrollment.js";
import defineAttendance from "./attendance.js";
import defineAssessment from "./assessment.js";
import defineAssessmentResult from "./assessmentResult.js";
import defineFeePayment from "./feePayment.js";
import defineCertificate from "./certificate.js";

// Every Training model is compiled on the DEDICATED training connection
// (gbsks_training) — but ONLY on the backend that owns the training domain
// (PHCTP). On any other backend (e.g. the GBSKS Core app) that connection is
// intentionally NOT opened, so the cross-project data must be read over REST
// (TRAINING_BACKEND_URL) instead of from a database this app must not create.
//
// In that case we expose inert placeholders (empty/zero results) instead of
// throwing at import time — throwing would crash the whole backend at boot.
const trainingConnection = getConnection("training");

const emptyQuery = () => {
  const q = Promise.resolve([]);
  const chain = () => q;
  q.sort = chain;
  q.limit = chain;
  q.skip = chain;
  q.select = chain;
  q.lean = chain;
  return q;
};

const unavailableModel = (name) => ({
  // Marks the inert stub so crudController.js can degrade writes gracefully
  // (200 + success:false) instead of throwing a 500.
  __unavailable: true,
  modelName: name,
  // makeCrud() inspects model.schema.path("isActive") at definition time.
  schema: { path: () => undefined },
  find: () => emptyQuery(),
  findOne: () => Promise.resolve(null),
  findById: () => Promise.resolve(null),
  countDocuments: () => Promise.resolve(0),
  estimatedDocumentCount: () => Promise.resolve(0),
  aggregate: () => Promise.resolve([]),
  distinct: () => Promise.resolve([]),
  updateOne: () => Promise.resolve({ acknowledged: true, modifiedCount: 0 }),
  updateMany: () => Promise.resolve({ acknowledged: true, modifiedCount: 0 }),
  deleteOne: () => Promise.resolve({ acknowledged: true, deletedCount: 0 }),
  create: () => Promise.reject(new Error(`[training] Model "${name}" is unavailable on this backend.`)),
});

const model = (name, factory) => (trainingConnection ? factory(trainingConnection) : unavailableModel(name));

export const CourseCategory = model("CourseCategory", defineCourseCategory);
export const Course = model("Course", defineCourse);
export const CertificateTemplate = model("CertificateTemplate", defineCertificateTemplate);
export const Trainer = model("Trainer", defineTrainer);
export const Trainee = model("Trainee", defineTrainee);
export const Batch = model("Batch", defineBatch);
export const BatchSession = model("BatchSession", defineBatchSession);
export const Enrollment = model("Enrollment", defineEnrollment);
export const Attendance = model("Attendance", defineAttendance);
export const Assessment = model("Assessment", defineAssessment);
export const AssessmentResult = model("AssessmentResult", defineAssessmentResult);
export const FeePayment = model("FeePayment", defineFeePayment);
export const Certificate = model("Certificate", defineCertificate);

export const trainingConnectionRef = trainingConnection;

export default {
  CourseCategory,
  Course,
  CertificateTemplate,
  Trainer,
  Trainee,
  Batch,
  BatchSession,
  Enrollment,
  Attendance,
  Assessment,
  AssessmentResult,
  FeePayment,
  Certificate,
};
