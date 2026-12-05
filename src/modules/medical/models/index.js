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
// (gbsks_medical). Branch-owned models carry a `branchId` path, which the
// connection-level branchScopePlugin uses to isolate data automatically.
const medicalConnection = getConnection("medical");
if (!medicalConnection) {
  throw new Error("[medical] The medical database connection is unavailable — check MONGO_URI.");
}

// Global catalogues (no branchId — shared across branches, fully editable).
export const MedicineCategory = defineMedicineCategory(medicalConnection);
export const Medicine = defineMedicine(medicalConnection);
export const LabTest = defineLabTest(medicalConnection);
export const WelfareScheme = defineWelfareScheme(medicalConnection);

// Branch-owned operational records.
export const Patient = definePatient(medicalConnection);
export const HealthCard = defineHealthCard(medicalConnection);
export const Doctor = defineDoctor(medicalConnection);
export const DoctorSchedule = defineDoctorSchedule(medicalConnection);
export const Ward = defineWard(medicalConnection);
export const Bed = defineBed(medicalConnection);
export const Appointment = defineAppointment(medicalConnection);
export const OpdVisit = defineOpdVisit(medicalConnection);
export const IpdAdmission = defineIpdAdmission(medicalConnection);
export const Vital = defineVital(medicalConnection);
export const Prescription = definePrescription(medicalConnection);
export const LabOrder = defineLabOrder(medicalConnection);
export const LabResult = defineLabResult(medicalConnection);
export const Supplier = defineSupplier(medicalConnection);
export const PurchaseOrder = definePurchaseOrder(medicalConnection);
export const GoodsReceipt = defineGoodsReceipt(medicalConnection);
export const StockBatch = defineStockBatch(medicalConnection);
export const StockMovement = defineStockMovement(medicalConnection);
export const Dispense = defineDispense(medicalConnection);
export const Bill = defineBill(medicalConnection);
export const Payment = definePayment(medicalConnection);
export const Discount = defineDiscount(medicalConnection);
export const DailyCollection = defineDailyCollection(medicalConnection);

export const medicalConnectionRef = medicalConnection;

export default {
  MedicineCategory, Medicine, LabTest, WelfareScheme,
  Patient, HealthCard, Doctor, DoctorSchedule, Ward, Bed, Appointment, OpdVisit,
  IpdAdmission, Vital, Prescription, LabOrder, LabResult, Supplier, PurchaseOrder,
  GoodsReceipt, StockBatch, StockMovement, Dispense, Bill, Payment, Discount, DailyCollection,
};
