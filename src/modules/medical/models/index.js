import { getConnection } from "../../../config/connections.js";
import defineMedicineCategory from "./medicineCategory.js";
import defineMedicine from "./medicine.js";
import defineLabTest from "./labTest.js";
import defineWelfareScheme from "./welfareScheme.js";
import definePatient from "./patient.js";
import defineHealthCard from "./healthCard.js";
import defineDoctor from "./doctor.js";
import defineDoctorSchedule from "./doctorSchedule.js";
import defineWard from "./ward.js";
import defineBed from "./bed.js";
import defineAppointment from "./appointment.js";
import defineOpdVisit from "./opdVisit.js";
import defineIpdAdmission from "./ipdAdmission.js";
import defineVital from "./vital.js";
import definePrescription from "./prescription.js";
import defineLabOrder from "./labOrder.js";
import defineLabResult from "./labResult.js";
import defineSupplier from "./supplier.js";
import definePurchaseOrder from "./purchaseOrder.js";
import defineGoodsReceipt from "./goodsReceipt.js";
import defineStockBatch from "./stockBatch.js";
import defineStockMovement from "./stockMovement.js";
import defineDispense from "./dispense.js";
import defineBill from "./bill.js";
import definePayment from "./payment.js";
import defineDiscount from "./discount.js";
import defineDailyCollection from "./dailyCollection.js";

// Every Medical model is compiled on the DEDICATED medical connection
// (gbsks_medical) — but ONLY on the backend that owns the medical domain
// (PHCP). On any other backend (e.g. the GBSKS Core app) that connection is
// intentionally NOT opened, so the cross-project data must be read over REST
// (MEDICAL_BACKEND_URL) instead of from a database this app must not create.
//
// In that case we expose inert placeholders (empty/zero results) instead of
// throwing at import time — throwing would crash the whole backend at boot.
const medicalConnection = getConnection("medical");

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
  create: () => Promise.reject(new Error(`[medical] Model "${name}" is unavailable on this backend.`)),
});

const model = (name, factory) => (medicalConnection ? factory(medicalConnection) : unavailableModel(name));

// Global catalogues (no branchId — shared across branches, fully editable).
export const MedicineCategory = model("MedicineCategory", defineMedicineCategory);
export const Medicine = model("Medicine", defineMedicine);
export const LabTest = model("LabTest", defineLabTest);
export const WelfareScheme = model("WelfareScheme", defineWelfareScheme);

// Branch-owned operational records.
export const Patient = model("Patient", definePatient);
export const HealthCard = model("HealthCard", defineHealthCard);
export const Doctor = model("Doctor", defineDoctor);
export const DoctorSchedule = model("DoctorSchedule", defineDoctorSchedule);
export const Ward = model("Ward", defineWard);
export const Bed = model("Bed", defineBed);
export const Appointment = model("Appointment", defineAppointment);
export const OpdVisit = model("OpdVisit", defineOpdVisit);
export const IpdAdmission = model("IpdAdmission", defineIpdAdmission);
export const Vital = model("Vital", defineVital);
export const Prescription = model("Prescription", definePrescription);
export const LabOrder = model("LabOrder", defineLabOrder);
export const LabResult = model("LabResult", defineLabResult);
export const Supplier = model("Supplier", defineSupplier);
export const PurchaseOrder = model("PurchaseOrder", definePurchaseOrder);
export const GoodsReceipt = model("GoodsReceipt", defineGoodsReceipt);
export const StockBatch = model("StockBatch", defineStockBatch);
export const StockMovement = model("StockMovement", defineStockMovement);
export const Dispense = model("Dispense", defineDispense);
export const Bill = model("Bill", defineBill);
export const Payment = model("Payment", definePayment);
export const Discount = model("Discount", defineDiscount);
export const DailyCollection = model("DailyCollection", defineDailyCollection);

export const medicalConnectionRef = medicalConnection;

export default {
  MedicineCategory, Medicine, LabTest, WelfareScheme,
  Patient, HealthCard, Doctor, DoctorSchedule, Ward, Bed, Appointment, OpdVisit,
  IpdAdmission, Vital, Prescription, LabOrder, LabResult, Supplier, PurchaseOrder,
  GoodsReceipt, StockBatch, StockMovement, Dispense, Bill, Payment, Discount, DailyCollection,
};
