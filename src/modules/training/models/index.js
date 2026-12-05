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
// (gbsks_training). Branch-owned models carry a `branchId` path, which the
// connection-level branchScopePlugin uses to isolate data automatically.
const trainingConnection = getConnection("training");
if (!trainingConnection) {
  throw new Error("[training] The training database connection is unavailable — check MONGO_URI.");
}

export const CourseCategory = defineCourseCategory(trainingConnection);
export const Course = defineCourse(trainingConnection);
export const CertificateTemplate = defineCertificateTemplate(trainingConnection);
export const Trainer = defineTrainer(trainingConnection);
export const Trainee = defineTrainee(trainingConnection);
export const Batch = defineBatch(trainingConnection);
export const BatchSession = defineBatchSession(trainingConnection);
export const Enrollment = defineEnrollment(trainingConnection);
export const Attendance = defineAttendance(trainingConnection);
export const Assessment = defineAssessment(trainingConnection);
export const AssessmentResult = defineAssessmentResult(trainingConnection);
export const FeePayment = defineFeePayment(trainingConnection);
export const Certificate = defineCertificate(trainingConnection);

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
