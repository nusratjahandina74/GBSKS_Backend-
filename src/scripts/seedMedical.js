// Seed the MEDICAL database (gbsks_medical) with reference/configuration data.
//
// Idempotent and RE-RUNNABLE (matched by code/name): it never clobbers edits an
// admin makes from the panel. Welfare discount OPTIONS live here as editable
// WelfareScheme records — the billing rules are configuration, not hard-coded.
//
// Usage:
//   npm run seed:medical
import "../config/env.js";
import { awaitConnection, closeConnections } from "../config/connections.js";
import { MedicineCategory, Medicine, LabTest, WelfareScheme } from "../modules/medical/models/index.js";

const log = (msg) => console.log(`[seed:medical] ${msg}`);

const MEDICINE_CATEGORIES = [
  { name: "Analgesic & Antipyretic", order: 1 },
  { name: "Antibiotic", order: 2 },
  { name: "Antacid & Antiulcerant", order: 3 },
  { name: "Antihistamine", order: 4 },
  { name: "Vitamin & Supplement", order: 5 },
  { name: "ORS & IV Fluid", order: 6 },
  { name: "Antiseptic & Dressings", order: 7 },
];

const MEDICINES = [
  { name: "Paracetamol", genericName: "Paracetamol", category: "Analgesic & Antipyretic", form: "tablet", strength: "500mg", unit: "pcs", reorderLevel: 500 },
  { name: "Ibuprofen", genericName: "Ibuprofen", category: "Analgesic & Antipyretic", form: "tablet", strength: "400mg", unit: "pcs", reorderLevel: 300 },
  { name: "Amoxicillin", genericName: "Amoxicillin", category: "Antibiotic", form: "capsule", strength: "500mg", unit: "pcs", reorderLevel: 300 },
  { name: "Azithromycin", genericName: "Azithromycin", category: "Antibiotic", form: "tablet", strength: "250mg", unit: "pcs", reorderLevel: 200 },
  { name: "Esomeprazole", genericName: "Esomeprazole", category: "Antacid & Antiulcerant", form: "capsule", strength: "20mg", unit: "pcs", reorderLevel: 200 },
  { name: "Cetirizine", genericName: "Cetirizine", category: "Antihistamine", form: "tablet", strength: "10mg", unit: "pcs", reorderLevel: 300 },
  { name: "Vitamin C", genericName: "Ascorbic Acid", category: "Vitamin & Supplement", form: "tablet", strength: "250mg", unit: "pcs", reorderLevel: 300 },
  { name: "ORS Powder", genericName: "Oral Rehydration Salt", category: "ORS & IV Fluid", form: "sachet", strength: "", unit: "sachet", reorderLevel: 200 },
  { name: "Normal Saline", genericName: "Sodium Chloride 0.9%", category: "ORS & IV Fluid", form: "IV fluid", strength: "500ml", unit: "bag", reorderLevel: 100 },
  { name: "Povidone Iodine", genericName: "Povidone Iodine", category: "Antiseptic & Dressings", form: "solution", strength: "100ml", unit: "bottle", reorderLevel: 100 },
];

const LAB_TESTS = [
  { code: "CBC", name: "Complete Blood Count", category: "Hematology", sampleType: "Blood", price: 400, normalRange: "", unit: "" },
  { code: "RBS", name: "Blood Sugar (Random)", category: "Biochemistry", sampleType: "Blood", price: 150, normalRange: "70-140 mg/dl", unit: "mg/dl" },
  { code: "FBS", name: "Blood Sugar (Fasting)", category: "Biochemistry", sampleType: "Blood", price: 150, normalRange: "70-110 mg/dl", unit: "mg/dl" },
  { code: "UREA", name: "Serum Creatinine", category: "Biochemistry", sampleType: "Blood", price: 350, normalRange: "0.6-1.2 mg/dl", unit: "mg/dl" },
  { code: "URINE-RE", name: "Urine Routine Examination", category: "Pathology", sampleType: "Urine", price: 200, normalRange: "", unit: "" },
  { code: "WIDAL", name: "Widal Test", category: "Serology", sampleType: "Blood", price: 350, normalRange: "", unit: "" },
  { code: "XRAY-CHEST", name: "X-Ray Chest P/A", category: "Radiology", sampleType: "Imaging", price: 500, normalRange: "", unit: "" },
  { code: "ECG", name: "ECG (12 Lead)", category: "Cardiology", sampleType: "Imaging", price: 400, normalRange: "", unit: "" },
];

// Welfare discount OPTIONS — fully editable from the Medical admin panel.
const WELFARE_SCHEMES = [
  { code: "WELFARE50", name: "Welfare Patient 50% Discount", description: "50% off for registered welfare-category patients.", percent: 50, flatAmount: 0, appliesTo: "welfare", requiresApproval: true, order: 1 },
  { code: "SENIOR20", name: "Senior Citizen 20% Discount", description: "20% off for patients aged 60 and above.", percent: 20, flatAmount: 0, appliesTo: "any", requiresApproval: true, order: 2 },
  { code: "FREE100", name: "Full Waiver (Destitute)", description: "100% waiver for destitute patients, subject to approval.", percent: 100, flatAmount: 0, appliesTo: "welfare", requiresApproval: true, order: 3 },
  { code: "POOR200", name: "Flat ৳200 Off (Poor Fund)", description: "Flat BDT 200 reduction for low-income patients.", percent: 0, flatAmount: 200, appliesTo: "welfare", requiresApproval: true, order: 4 },
];

const seedMedicineCategories = async () => {
  for (const cat of MEDICINE_CATEGORIES) {
    await MedicineCategory.updateOne({ name: cat.name }, { $setOnInsert: { ...cat, isActive: true } }, { upsert: true });
  }
  log(`medicine categories synced: ${MEDICINE_CATEGORIES.length}`);
};

const seedMedicines = async () => {
  for (const med of MEDICINES) {
    const cat = await MedicineCategory.findOne({ name: med.category }).lean();
    const { category, ...rest } = med;
    await Medicine.updateOne(
      { name: med.name, strength: med.strength || "" },
      { $setOnInsert: { ...rest, categoryId: cat?._id || null, isActive: true } },
      { upsert: true },
    );
  }
  log(`medicines synced: ${MEDICINES.length}`);
};

const seedLabTests = async () => {
  for (const test of LAB_TESTS) {
    await LabTest.updateOne({ code: test.code }, { $setOnInsert: { ...test, isActive: true } }, { upsert: true });
  }
  log(`lab tests synced: ${LAB_TESTS.length}`);
};

const seedWelfareSchemes = async () => {
  for (const scheme of WELFARE_SCHEMES) {
    await WelfareScheme.updateOne({ code: scheme.code }, { $setOnInsert: { ...scheme, isActive: true } }, { upsert: true });
  }
  log(`welfare schemes synced: ${WELFARE_SCHEMES.map((s) => s.code).join(", ")}`);
};

const run = async () => {
  await awaitConnection("medical");
  await seedMedicineCategories();
  await seedMedicines();
  await seedLabTests();
  await seedWelfareSchemes();
  log("done.");
};

run()
  .then(async () => {
    await closeConnections();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[seed:medical] FAILED:", err.message);
    await closeConnections().catch(() => {});
    process.exit(1);
  });
