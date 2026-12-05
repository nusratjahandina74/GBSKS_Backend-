// Seed the TRAINING database (gbsks_training) with the initial catalogue.
//
// Idempotent and RE-RUNNABLE: it only inserts what is missing (matched by code),
// so edits an admin makes from the panel are never clobbered. Every record here
// is ordinary editable data — nothing about the courses is hard-coded in the app.
//
// Usage:
//   npm run seed:training
import "../config/env.js";
import { awaitConnection, closeConnections } from "../config/connections.js";
import { CourseCategory, Course, CertificateTemplate } from "../modules/training/models/index.js";

const log = (msg) => console.log(`[seed:training] ${msg}`);

const CATEGORIES = [
  { name: "ICT & Computer", order: 1 },
  { name: "Electrical & Electronics", order: 2 },
  { name: "Beauty & Parlour", order: 3 },
  { name: "Tailoring & Garments", order: 4 },
  { name: "Handicraft & Textile", order: 5 },
];

const COURSES = [
  {
    code: "COMP-01",
    title: "Computer Office Application",
    category: "ICT & Computer",
    durationMonths: 6,
    totalHours: 240,
    level: "Beginner",
    mode: "Classroom",
    modules: [
      { title: "Computer Fundamentals", hours: 40, order: 1 },
      { title: "MS Word", hours: 40, order: 2 },
      { title: "MS Excel", hours: 50, order: 3 },
      { title: "MS PowerPoint", hours: 30, order: 4 },
      { title: "Internet & Email", hours: 40, order: 5 },
      { title: "Practical Project", hours: 40, order: 6 },
    ],
    feeOptions: [
      { label: "Admission Fee", amount: 500, frequency: "one-time" },
      { label: "Monthly Fee", amount: 1000, frequency: "monthly" },
    ],
  },
  {
    code: "ELEC-01",
    title: "Electrical Installation & Maintenance",
    category: "Electrical & Electronics",
    durationMonths: 6,
    totalHours: 240,
    level: "Beginner",
    mode: "Classroom",
    modules: [
      { title: "Basic Electricity", hours: 40, order: 1 },
      { title: "House Wiring", hours: 60, order: 2 },
      { title: "Motor & Generator", hours: 50, order: 3 },
      { title: "Safety & Standards", hours: 30, order: 4 },
      { title: "Practical Workshop", hours: 60, order: 5 },
    ],
    feeOptions: [
      { label: "Admission Fee", amount: 500, frequency: "one-time" },
      { label: "Monthly Fee", amount: 1200, frequency: "monthly" },
    ],
  },
  {
    code: "PARL-01",
    title: "Beautification & Parlour Management",
    category: "Beauty & Parlour",
    durationMonths: 3,
    totalHours: 120,
    level: "Beginner",
    mode: "Classroom",
    modules: [
      { title: "Skin & Hair Care", hours: 30, order: 1 },
      { title: "Facial & Makeup", hours: 40, order: 2 },
      { title: "Threading & Waxing", hours: 20, order: 3 },
      { title: "Salon Management", hours: 30, order: 4 },
    ],
    feeOptions: [
      { label: "Admission Fee", amount: 300, frequency: "one-time" },
      { label: "Monthly Fee", amount: 800, frequency: "monthly" },
    ],
  },
  {
    code: "TAIL-01",
    title: "Tailoring & Dressmaking",
    category: "Tailoring & Garments",
    durationMonths: 6,
    totalHours: 240,
    level: "Beginner",
    mode: "Classroom",
    modules: [
      { title: "Sewing Machine Operation", hours: 40, order: 1 },
      { title: "Measurement & Cutting", hours: 60, order: 2 },
      { title: "Ladies Wear", hours: 60, order: 3 },
      { title: "Gents Wear", hours: 40, order: 4 },
      { title: "Finishing & Quality", hours: 40, order: 5 },
    ],
    feeOptions: [
      { label: "Admission Fee", amount: 500, frequency: "one-time" },
      { label: "Monthly Fee", amount: 1000, frequency: "monthly" },
    ],
  },
  {
    code: "BLK-01",
    title: "Block, Batik & Screen Printing",
    category: "Handicraft & Textile",
    durationMonths: 3,
    totalHours: 120,
    level: "Beginner",
    mode: "Classroom",
    modules: [
      { title: "Block Printing", hours: 30, order: 1 },
      { title: "Batik Art", hours: 40, order: 2 },
      { title: "Screen Printing", hours: 30, order: 3 },
      { title: "Product Design", hours: 20, order: 4 },
    ],
    feeOptions: [
      { label: "Admission Fee", amount: 300, frequency: "one-time" },
      { label: "Monthly Fee", amount: 700, frequency: "monthly" },
    ],
  },
];

const seedCategories = async () => {
  for (const cat of CATEGORIES) {
    await CourseCategory.updateOne({ name: cat.name }, { $setOnInsert: { ...cat, isActive: true } }, { upsert: true });
  }
  log(`course categories synced: ${CATEGORIES.length}`);
};

const seedCertificateTemplate = async () =>
  CertificateTemplate.updateOne(
    { name: "Default GBSKS Certificate" },
    {
      $setOnInsert: {
        name: "Default GBSKS Certificate",
        design: { style: "classic", orientation: "landscape", background: "" },
        fields: [
          { key: "traineeName", label: "Trainee Name", x: 50, y: 40, size: 24 },
          { key: "courseTitle", label: "Course", x: 50, y: 55, size: 18 },
          { key: "batchCode", label: "Batch", x: 50, y: 62, size: 14 },
          { key: "serialNo", label: "Certificate No", x: 15, y: 85, size: 12 },
          { key: "issueDate", label: "Issue Date", x: 85, y: 85, size: 12 },
        ],
        isActive: true,
      },
    },
    { upsert: true },
  );

const seedCourses = async () => {
  const template = await CertificateTemplate.findOne({ name: "Default GBSKS Certificate" }).lean();
  for (const course of COURSES) {
    const cat = await CourseCategory.findOne({ name: course.category }).lean();
    const { category, ...rest } = course;
    await Course.updateOne(
      { code: course.code },
      { $setOnInsert: { ...rest, categoryId: cat?._id || null, certTemplateId: template?._id || null, order: CATEGORIES.findIndex((c) => c.name === category) + 1, isActive: true } },
      { upsert: true },
    );
  }
  log(`courses synced: ${COURSES.map((c) => c.code).join(", ")}`);
};

const run = async () => {
  await awaitConnection("training");
  await seedCategories();
  await seedCertificateTemplate();
  await seedCourses();
  log("done.");
};

run()
  .then(async () => {
    await closeConnections();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[seed:training] FAILED:", err.message);
    await closeConnections().catch(() => {});
    process.exit(1);
  });
