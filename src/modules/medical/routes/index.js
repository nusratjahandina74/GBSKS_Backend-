import express from "express";
import { coreAuthMiddleware } from "../../core/middleware/coreAuthMiddleware.js";
import { requireCorePermission } from "../../core/middleware/requireCorePermission.js";
import { resolveProject } from "../../../middleware/projectContext.js";
import { makeCrud, mountCrud } from "../../shared/crudController.js";
import { makeProjectOverview } from "../../shared/projectAdminController.js";
import * as models from "../models/index.js";
import { createHealthCard, verifyHealthCard } from "../controllers/healthCardController.js";
import { addPayment, createBill } from "../controllers/billingController.js";

// ---------------------------------------------------------------------------
// Medical & Healthcare API — /api/medical/*
//
// Read = <module>:read, write = <module>:manage (DB-driven RBAC). Branch isolation
// is enforced by the medical connection's branchScopePlugin, so every list/get/
// update/delete below is automatically scoped to the caller's branch.
// ---------------------------------------------------------------------------
const router = express.Router();

// --- Public -----------------------------------------------------------------
// QR-code health-card verification (registered before auth so a scanner works
// without a login).
router.get("/health-cards/verify/:token", verifyHealthCard);

// --- Authenticated + project/branch context --------------------------------
router.use(coreAuthMiddleware(), resolveProject);

const perm = (module) => (action) => requireCorePermission(action === "read" ? `${module}:read` : `${module}:manage`);
const resource = (base, model, module, opts = {}) =>
  mountCrud(router, base, perm(module), makeCrud({ model, label: opts.label || model.modelName, ...opts }));

// ---------------------------------------------------------------------------
// Project-Level Super Admin overview. Fans out across every branch of the
// medical project (the School module's master panel is the model). A project
// admin (no branch) sees all branches; a branch user only their own branch.
// ---------------------------------------------------------------------------
const overview = makeProjectOverview({
  project: "medical",
  activityKey: "patients",
  staff: { model: models.Doctor, label: "Doctors", fields: "name email phone branchId status specialization", subtitle: (d) => d.specialization || "Doctor" },
  metrics: [
    { key: "patients", label: "Patients", model: models.Patient, type: "count" },
    { key: "doctors", label: "Doctors", model: models.Doctor, type: "count" },
    { key: "appointments", label: "Appointments", model: models.Appointment, type: "count" },
    { key: "admissions", label: "IPD admissions", model: models.IpdAdmission, type: "count" },
    { key: "labOrders", label: "Lab orders", model: models.LabOrder, type: "count" },
    { key: "bills", label: "Bills", model: models.Bill, type: "count" },
    { key: "collected", label: "Collection", model: models.Payment, type: "sum", field: "amount", match: { isActive: true } },
  ],
  globals: [
    { key: "medicines", label: "Medicines", model: models.Medicine, match: { isActive: true } },
    { key: "labTests", label: "Lab tests", model: models.LabTest, match: { isActive: true } },
    { key: "welfareSchemes", label: "Welfare schemes", model: models.WelfareScheme, match: { isActive: true } },
    { key: "medicineCategories", label: "Medicine categories", model: models.MedicineCategory },
  ],
});
router.get("/overview", perm("organization")("read"), overview);

// --- Global catalogues (shared across branches) ----------------------------
resource("/medicine-categories", models.MedicineCategory, "medicine", {
  label: "Medicine category", branchOwned: false,
  searchFields: ["name"], writable: ["name", "description", "order", "isActive"], sort: { order: 1, name: 1 },
});
resource("/medicines", models.Medicine, "medicine", {
  label: "Medicine", branchOwned: false,
  searchFields: ["name", "genericName"],
  writable: ["name", "genericName", "categoryId", "form", "strength", "unit", "reorderLevel", "order", "isActive"],
  filterFields: ["categoryId"], sort: { name: 1 },
});
resource("/lab-tests", models.LabTest, "labtest", {
  label: "Lab test", branchOwned: false,
  searchFields: ["code", "name", "category"],
  writable: ["code", "name", "category", "sampleType", "price", "turnaroundHours", "normalRange", "unit", "order", "isActive"],
  filterFields: ["category"], sort: { order: 1, name: 1 },
});
resource("/welfare-schemes", models.WelfareScheme, "discount", {
  label: "Welfare scheme", branchOwned: false,
  searchFields: ["code", "name"],
  writable: ["code", "name", "description", "percent", "flatAmount", "appliesTo", "requiresApproval", "order", "isActive"],
  sort: { order: 1, name: 1 },
});

// --- Patients & health cards ------------------------------------------------
resource("/patients", models.Patient, "patient", {
  label: "Patient",
  searchFields: ["patientNo", "name", "phone", "healthCardNo"],
  writable: ["patientNo", "identityId", "name", "fatherName", "motherName", "dob", "gender", "bloodGroup", "phone", "address", "photo", "healthCardNo", "category", "status", "isActive"],
  filterFields: ["category", "status"], sort: { createdAt: -1 },
});

const healthCardCrud = makeCrud({
  model: models.HealthCard, label: "Health card",
  searchFields: ["cardNo"], writable: ["status", "expiresAt", "isActive"],
  filterFields: ["patientId", "status"], sort: { createdAt: -1 },
});
router.get("/health-cards", perm("healthcard")("read"), healthCardCrud.list);
router.get("/health-cards/:id", perm("healthcard")("read"), healthCardCrud.getOne);
router.post("/health-cards", perm("healthcard")("create"), createHealthCard);
router.put("/health-cards/:id", perm("healthcard")("update"), healthCardCrud.update);
router.delete("/health-cards/:id", perm("healthcard")("delete"), healthCardCrud.remove);

// --- Doctors ----------------------------------------------------------------
resource("/doctors", models.Doctor, "doctor", {
  label: "Doctor",
  searchFields: ["name", "specialization", "regNo", "phone"],
  writable: ["identityId", "name", "specialization", "regNo", "qualification", "consultationFee", "phone", "email", "photo", "schedule", "status", "isActive"],
  filterFields: ["specialization", "status"], sort: { name: 1 },
});
resource("/doctor-schedules", models.DoctorSchedule, "doctor", {
  label: "Doctor schedule",
  searchFields: ["day"], writable: ["doctorId", "day", "slots", "maxPatients", "isActive"],
  filterFields: ["doctorId", "day"], sort: { day: 1 },
});

// --- Wards & beds -----------------------------------------------------------
resource("/wards", models.Ward, "ward", {
  label: "Ward", searchFields: ["code", "name"],
  writable: ["code", "name", "type", "floor", "capacity", "isActive"], filterFields: ["type"], sort: { name: 1 },
});
resource("/beds", models.Bed, "ward", {
  label: "Bed", searchFields: ["code"],
  writable: ["wardId", "code", "type", "dailyCharge", "status", "isActive"], filterFields: ["wardId", "status"], sort: { code: 1 },
});

// --- Appointments, OPD & IPD ------------------------------------------------
resource("/appointments", models.Appointment, "appointment", {
  label: "Appointment", searchFields: ["serialNo"],
  writable: ["serialNo", "patientId", "doctorId", "date", "slot", "type", "reason", "status", "isActive"],
  filterFields: ["patientId", "doctorId", "type", "status"], sort: { date: -1 },
});
resource("/opd-visits", models.OpdVisit, "opdvisit", {
  label: "OPD visit", searchFields: ["symptoms", "diagnosis"],
  writable: ["patientId", "doctorId", "appointmentId", "symptoms", "diagnosis", "advice", "visitDate", "fee", "status", "isActive"],
  filterFields: ["patientId", "doctorId", "status"], sort: { visitDate: -1 },
});
resource("/ipd-admissions", models.IpdAdmission, "ipdadmission", {
  label: "IPD admission", searchFields: ["diagnosis"],
  writable: ["patientId", "wardId", "bedId", "doctorId", "admittedAt", "dischargedAt", "diagnosis", "notes", "status", "isActive"],
  filterFields: ["patientId", "wardId", "bedId", "status"], sort: { admittedAt: -1 },
});
resource("/vitals", models.Vital, "vitals", {
  label: "Vital", searchFields: [],
  writable: ["patientId", "admissionId", "nurseId", "temperature", "bpSystolic", "bpDiastolic", "pulse", "spo2", "weight", "height", "recordedAt", "isActive"],
  filterFields: ["patientId", "admissionId"], sort: { recordedAt: -1 },
});

// --- Prescriptions ----------------------------------------------------------
resource("/prescriptions", models.Prescription, "prescription", {
  label: "Prescription", searchFields: ["advice"],
  writable: ["visitId", "admissionId", "patientId", "doctorId", "items", "advice", "followUp", "status", "isActive"],
  filterFields: ["patientId", "doctorId", "visitId", "status"], sort: { createdAt: -1 },
});

// --- Laboratory -------------------------------------------------------------
resource("/lab-orders", models.LabOrder, "laborder", {
  label: "Lab order", searchFields: ["orderNo"],
  writable: ["orderNo", "patientId", "visitId", "admissionId", "testIds", "status", "orderedBy", "orderedAt", "notes", "isActive"],
  filterFields: ["patientId", "status"], sort: { orderedAt: -1 },
});
resource("/lab-results", models.LabResult, "laborder", {
  label: "Lab result", searchFields: ["resultValue"],
  writable: ["orderId", "patientId", "testId", "resultValue", "unit", "normalRange", "status", "reportedBy", "reportFile", "reportedAt", "isActive"],
  filterFields: ["orderId", "patientId", "testId", "status"], sort: { createdAt: -1 },
});

// --- Pharmacy: suppliers, purchases, stock, dispensing ----------------------
resource("/suppliers", models.Supplier, "supplier", {
  label: "Supplier", searchFields: ["name", "phone", "email"],
  writable: ["name", "contactPerson", "phone", "email", "address", "terms", "isActive"], sort: { name: 1 },
});
resource("/purchase-orders", models.PurchaseOrder, "stock", {
  label: "Purchase order", searchFields: ["poNo"],
  writable: ["poNo", "supplierId", "items", "total", "status", "orderedAt", "notes", "isActive"],
  filterFields: ["supplierId", "status"], sort: { createdAt: -1 },
});
resource("/goods-receipts", models.GoodsReceipt, "stock", {
  label: "Goods receipt", searchFields: ["grnNo"],
  writable: ["grnNo", "poId", "supplierId", "items", "total", "receivedAt", "receivedBy", "isActive"],
  filterFields: ["supplierId", "poId"], sort: { receivedAt: -1 },
});
resource("/stock-batches", models.StockBatch, "stock", {
  label: "Stock batch", searchFields: ["batchNo"],
  writable: ["medicineId", "batchNo", "expiry", "qtyOnHand", "costPrice", "salePrice", "supplierId", "isActive"],
  filterFields: ["medicineId", "supplierId"], sort: { createdAt: -1 },
});
resource("/stock-movements", models.StockMovement, "stock", {
  label: "Stock movement", searchFields: ["ref"],
  writable: ["batchId", "medicineId", "type", "qty", "ref", "note", "by", "isActive"],
  filterFields: ["batchId", "medicineId", "type"], sort: { createdAt: -1 },
});
resource("/dispenses", models.Dispense, "dispense", {
  label: "Dispense", searchFields: ["dispenseNo"],
  writable: ["dispenseNo", "prescriptionId", "patientId", "items", "pharmacistId", "total", "dispensedAt", "status", "isActive"],
  filterFields: ["patientId", "prescriptionId", "status"], sort: { createdAt: -1 },
});

// --- Billing, payments, welfare discounts & collections ---------------------
const billCrud = makeCrud({
  model: models.Bill, label: "Bill",
  searchFields: ["billNo"], writable: ["status", "note", "isActive"],
  filterFields: ["patientId", "status"], sort: { createdAt: -1 },
});
router.get("/bills", perm("bill")("read"), billCrud.list);
router.get("/bills/:id", perm("bill")("read"), billCrud.getOne);
router.post("/bills", perm("bill")("create"), createBill);
router.put("/bills/:id", perm("bill")("update"), billCrud.update);
router.delete("/bills/:id", perm("bill")("delete"), billCrud.remove);

const paymentCrud = makeCrud({
  model: models.Payment, label: "Payment",
  searchFields: ["receiptNo", "trxRef"], writable: ["note", "isActive"],
  filterFields: ["billId", "patientId", "method"], sort: { paidAt: -1 },
});
router.get("/payments", perm("billpayment")("read"), paymentCrud.list);
router.get("/payments/:id", perm("billpayment")("read"), paymentCrud.getOne);
router.post("/payments", perm("billpayment")("create"), addPayment);
router.put("/payments/:id", perm("billpayment")("update"), paymentCrud.update);
router.delete("/payments/:id", perm("billpayment")("delete"), paymentCrud.remove);

resource("/discounts", models.Discount, "discount", {
  label: "Welfare discount", searchFields: ["reason"],
  writable: ["billId", "patientId", "schemeId", "percent", "amount", "reason", "status", "approvedBy", "approvedAt", "isActive"],
  filterFields: ["patientId", "billId", "schemeId", "status"], sort: { createdAt: -1 },
});
resource("/daily-collections", models.DailyCollection, "collection", {
  label: "Daily collection", searchFields: ["notes"],
  writable: ["date", "cashTotal", "cardTotal", "mobileTotal", "otherTotal", "totalAmount", "billCount", "notes", "isActive"],
  filterFields: [], sort: { date: -1 },
});

export default router;
