// Default RBAC catalogue for the CENTRAL (core) database.
//
// These are SEED DEFAULTS only. Once seeded, roles and permissions live in the
// database and are managed entirely from the Super Admin panel — adding a role
// or a permission never requires a code change (owner "zero hard-coding" rule).

export const CORE_PERMISSIONS = [
  { key: "organization:read", module: "organization", action: "read", label: "View organization profile", order: 10 },
  { key: "organization:update", module: "organization", action: "update", label: "Edit organization profile", order: 11 },

  { key: "branch:read", module: "branch", action: "read", label: "View branches", order: 20 },
  { key: "branch:create", module: "branch", action: "create", label: "Create branch", order: 21 },
  { key: "branch:update", module: "branch", action: "update", label: "Edit branch", order: 22 },
  { key: "branch:delete", module: "branch", action: "delete", label: "Delete branch", order: 23 },

  { key: "project:read", module: "project", action: "read", label: "View projects", order: 30 },
  { key: "project:update", module: "project", action: "update", label: "Enable/disable projects", order: 31 },

  { key: "identity:read", module: "identity", action: "read", label: "View users", order: 40 },
  { key: "identity:create", module: "identity", action: "create", label: "Create user", order: 41 },
  { key: "identity:update", module: "identity", action: "update", label: "Edit user", order: 42 },
  { key: "identity:delete", module: "identity", action: "delete", label: "Delete user", order: 43 },

  { key: "role:read", module: "role", action: "read", label: "View roles", order: 50 },
  { key: "role:create", module: "role", action: "create", label: "Create role", order: 51 },
  { key: "role:update", module: "role", action: "update", label: "Edit role", order: 52 },
  { key: "role:delete", module: "role", action: "delete", label: "Delete role", order: 53 },

  { key: "permission:read", module: "permission", action: "read", label: "View permission catalogue", order: 60 },

  { key: "auditlog:read", module: "auditlog", action: "read", label: "View audit log", order: 70 },

  { key: "donation:read", module: "donation", action: "read", label: "View donations", order: 80 },
  { key: "donation:manage", module: "donation", action: "manage", label: "Manage donations & Zakat", order: 81 },

  { key: "cms:read", module: "cms", action: "read", label: "View website content", order: 90 },
  { key: "cms:manage", module: "cms", action: "manage", label: "Manage website content (CMS)", order: 91 },

  { key: "application:read", module: "application", action: "read", label: "View public applications", order: 92 },
  { key: "application:manage", module: "application", action: "manage", label: "Process public applications", order: 93 },
  { key: "message:read", module: "message", action: "read", label: "View contact messages", order: 94 },
  { key: "message:manage", module: "message", action: "manage", label: "Reply to & manage contact messages", order: 95 },

  // --- Training project (gbsks_training) -----------------------------------
  { key: "course:read", module: "course", action: "read", label: "View courses & certificate templates", order: 100, project: "training" },
  { key: "course:manage", module: "course", action: "manage", label: "Manage courses & certificate templates", order: 101, project: "training" },
  { key: "trainer:read", module: "trainer", action: "read", label: "View trainers", order: 102, project: "training" },
  { key: "trainer:manage", module: "trainer", action: "manage", label: "Manage trainers", order: 103, project: "training" },
  { key: "trainee:read", module: "trainee", action: "read", label: "View trainees", order: 104, project: "training" },
  { key: "trainee:manage", module: "trainee", action: "manage", label: "Manage trainees", order: 105, project: "training" },
  { key: "batch:read", module: "batch", action: "read", label: "View batches & sessions", order: 106, project: "training" },
  { key: "batch:manage", module: "batch", action: "manage", label: "Manage batches & sessions", order: 107, project: "training" },
  { key: "enrollment:read", module: "enrollment", action: "read", label: "View enrollments", order: 108, project: "training" },
  { key: "enrollment:manage", module: "enrollment", action: "manage", label: "Manage enrollments", order: 109, project: "training" },
  { key: "attendance:read", module: "attendance", action: "read", label: "View training attendance", order: 110, project: "training" },
  { key: "attendance:manage", module: "attendance", action: "manage", label: "Take training attendance", order: 111, project: "training" },
  { key: "assessment:read", module: "assessment", action: "read", label: "View assessments & results", order: 112, project: "training" },
  { key: "assessment:manage", module: "assessment", action: "manage", label: "Manage assessments & results", order: 113, project: "training" },
  { key: "feepayment:read", module: "feepayment", action: "read", label: "View training fee payments", order: 114, project: "training" },
  { key: "feepayment:manage", module: "feepayment", action: "manage", label: "Collect training fees", order: 115, project: "training" },
  { key: "certificate:read", module: "certificate", action: "read", label: "View certificates", order: 116, project: "training" },
  { key: "certificate:manage", module: "certificate", action: "manage", label: "Issue & manage certificates", order: 117, project: "training" },

  // --- Medical project (gbsks_medical) -------------------------------------
  { key: "patient:read", module: "patient", action: "read", label: "View patients", order: 200, project: "medical" },
  { key: "patient:manage", module: "patient", action: "manage", label: "Register & manage patients", order: 201, project: "medical" },
  { key: "healthcard:read", module: "healthcard", action: "read", label: "View health cards", order: 202, project: "medical" },
  { key: "healthcard:manage", module: "healthcard", action: "manage", label: "Issue health cards", order: 203, project: "medical" },
  { key: "doctor:read", module: "doctor", action: "read", label: "View doctors & schedules", order: 204, project: "medical" },
  { key: "doctor:manage", module: "doctor", action: "manage", label: "Manage doctors & schedules", order: 205, project: "medical" },
  { key: "appointment:read", module: "appointment", action: "read", label: "View appointments", order: 206, project: "medical" },
  { key: "appointment:manage", module: "appointment", action: "manage", label: "Manage appointments", order: 207, project: "medical" },
  { key: "opdvisit:read", module: "opdvisit", action: "read", label: "View OPD visits", order: 208, project: "medical" },
  { key: "opdvisit:manage", module: "opdvisit", action: "manage", label: "Record OPD visits", order: 209, project: "medical" },
  { key: "ipdadmission:read", module: "ipdadmission", action: "read", label: "View IPD admissions", order: 210, project: "medical" },
  { key: "ipdadmission:manage", module: "ipdadmission", action: "manage", label: "Manage IPD admissions", order: 211, project: "medical" },
  { key: "ward:read", module: "ward", action: "read", label: "View wards & beds", order: 212, project: "medical" },
  { key: "ward:manage", module: "ward", action: "manage", label: "Manage wards & beds", order: 213, project: "medical" },
  { key: "vitals:read", module: "vitals", action: "read", label: "View patient vitals", order: 214, project: "medical" },
  { key: "vitals:manage", module: "vitals", action: "manage", label: "Record patient vitals", order: 215, project: "medical" },
  { key: "prescription:read", module: "prescription", action: "read", label: "View prescriptions", order: 216, project: "medical" },
  { key: "prescription:manage", module: "prescription", action: "manage", label: "Write prescriptions", order: 217, project: "medical" },
  { key: "labtest:read", module: "labtest", action: "read", label: "View lab test catalogue", order: 218, project: "medical" },
  { key: "labtest:manage", module: "labtest", action: "manage", label: "Manage lab test catalogue", order: 219, project: "medical" },
  { key: "laborder:read", module: "laborder", action: "read", label: "View lab orders & results", order: 220, project: "medical" },
  { key: "laborder:manage", module: "laborder", action: "manage", label: "Manage lab orders & results", order: 221, project: "medical" },
  { key: "medicine:read", module: "medicine", action: "read", label: "View medicine catalogue", order: 222, project: "medical" },
  { key: "medicine:manage", module: "medicine", action: "manage", label: "Manage medicine catalogue", order: 223, project: "medical" },
  { key: "supplier:read", module: "supplier", action: "read", label: "View suppliers", order: 224, project: "medical" },
  { key: "supplier:manage", module: "supplier", action: "manage", label: "Manage suppliers", order: 225, project: "medical" },
  { key: "stock:read", module: "stock", action: "read", label: "View stock & purchases", order: 226, project: "medical" },
  { key: "stock:manage", module: "stock", action: "manage", label: "Manage stock & purchases", order: 227, project: "medical" },
  { key: "dispense:read", module: "dispense", action: "read", label: "View dispensations", order: 228, project: "medical" },
  { key: "dispense:manage", module: "dispense", action: "manage", label: "Dispense medicines", order: 229, project: "medical" },
  { key: "bill:read", module: "bill", action: "read", label: "View bills", order: 230, project: "medical" },
  { key: "bill:manage", module: "bill", action: "manage", label: "Create & manage bills", order: 231, project: "medical" },
  { key: "billpayment:read", module: "billpayment", action: "read", label: "View bill payments", order: 232, project: "medical" },
  { key: "billpayment:manage", module: "billpayment", action: "manage", label: "Receive bill payments", order: 233, project: "medical" },
  { key: "discount:read", module: "discount", action: "read", label: "View welfare discounts", order: 234, project: "medical" },
  { key: "discount:manage", module: "discount", action: "manage", label: "Approve welfare discounts", order: 235, project: "medical" },
  { key: "collection:read", module: "collection", action: "read", label: "View daily collections", order: 236, project: "medical" },
  { key: "collection:manage", module: "collection", action: "manage", label: "Manage daily collections", order: 237, project: "medical" },
];

export const CORE_ROLES = [
  {
    key: "superadmin",
    label: "Super Admin",
    project: "core",
    description: "Full platform owner — all branches, all projects, all settings.",
    permissions: ["*"],
    isSystem: true,
    order: 1,
  },
  {
    key: "branchadmin",
    label: "Branch Admin",
    project: "core",
    description: "Manages a single branch and the staff assigned to it.",
    permissions: [
      "organization:read",
      "project:read",
      "branch:read",
      "identity:read",
      "identity:create",
      "identity:update",
      "donation:read",
      "cms:read",
      "application:read",
      "message:read",
      "auditlog:read",
    ],
    isSystem: true,
    order: 2,
  },
  {
    key: "projectadmin",
    label: "Project Admin",
    project: "core",
    description: "Manages one programme project (school / training / medical).",
    permissions: [
      "organization:read",
      "project:read",
      "branch:read",
      "identity:read",
      "identity:create",
      "identity:update",
      "donation:read",
      "cms:read",
      "application:read",
      "message:read",
      "auditlog:read",
    ],
    isSystem: true,
    order: 3,
  },
  {
    key: "trainingadmin",
    label: "Training Admin",
    project: "training",
    description: "Manages the vocational training project for one branch.",
    permissions: [
      "organization:read", "project:read", "branch:read", "identity:read", "auditlog:read",
      "course:read", "course:manage", "trainer:read", "trainer:manage", "trainee:read", "trainee:manage",
      "batch:read", "batch:manage", "enrollment:read", "enrollment:manage", "attendance:read", "attendance:manage",
      "assessment:read", "assessment:manage", "feepayment:read", "feepayment:manage", "certificate:read", "certificate:manage",
    ],
    isSystem: true,
    order: 4,
  },
  {
    key: "medicaladmin",
    label: "Medical Admin",
    project: "medical",
    description: "Manages the medical & healthcare project for one branch.",
    permissions: [
      "organization:read", "project:read", "branch:read", "identity:read", "auditlog:read",
      "patient:read", "patient:manage", "healthcard:read", "healthcard:manage", "doctor:read", "doctor:manage",
      "appointment:read", "appointment:manage", "opdvisit:read", "opdvisit:manage", "ipdadmission:read", "ipdadmission:manage",
      "ward:read", "ward:manage", "vitals:read", "vitals:manage", "prescription:read", "prescription:manage",
      "labtest:read", "labtest:manage", "laborder:read", "laborder:manage", "medicine:read", "medicine:manage",
      "supplier:read", "supplier:manage", "stock:read", "stock:manage", "dispense:read", "dispense:manage",
      "bill:read", "bill:manage", "billpayment:read", "billpayment:manage", "discount:read", "discount:manage",
      "collection:read", "collection:manage",
    ],
    isSystem: true,
    order: 5,
  },
  {
    key: "schooladmin",
    label: "School Admin",
    project: "school",
    description: "Manages the school project for one branch / school.",
    permissions: [
      "organization:read", "project:read", "branch:read", "branch:update",
      "identity:read", "identity:create", "identity:update", "auditlog:read",
    ],
    isSystem: true,
    order: 6,
  },

  // --- School staff --------------------------------------------------------
  { key: "teacher", label: "Teacher", project: "school", description: "School teaching staff.", permissions: ["organization:read", "project:read", "branch:read"], isSystem: true, order: 10 },
  { key: "student", label: "Student", project: "school", description: "Enrolled school student.", permissions: ["organization:read", "project:read", "branch:read"], isSystem: true, order: 11 },

  // --- PHCTP training staff ------------------------------------------------
  { key: "trainer", label: "Trainer", project: "training", description: "Vocational training instructor.", permissions: ["organization:read", "project:read", "branch:read", "course:read", "batch:read", "trainee:read", "attendance:read", "attendance:manage", "assessment:read", "assessment:manage"], isSystem: true, order: 20 },
  { key: "trainee", label: "Trainee", project: "training", description: "Enrolled training participant.", permissions: ["organization:read", "project:read", "branch:read", "course:read", "batch:read", "certificate:read"], isSystem: true, order: 21 },

  // --- Primary Health Care staff -------------------------------------------
  { key: "doctor", label: "Doctor", project: "medical", description: "Consulting physician.", permissions: ["organization:read", "project:read", "branch:read", "patient:read", "healthcard:read", "appointment:read", "opdvisit:read", "opdvisit:manage", "prescription:read", "prescription:manage", "laborder:read", "laborder:manage"], isSystem: true, order: 30 },
  { key: "nurse", label: "Nurse", project: "medical", description: "Nursing & vitals staff.", permissions: ["organization:read", "project:read", "branch:read", "patient:read", "vitals:read", "vitals:manage", "opdvisit:read", "ipdadmission:read"], isSystem: true, order: 31 },
  { key: "pharmacist", label: "Pharmacist", project: "medical", description: "Pharmacy & dispensing staff.", permissions: ["organization:read", "project:read", "branch:read", "medicine:read", "medicine:manage", "stock:read", "dispense:read", "dispense:manage"], isSystem: true, order: 32 },
  { key: "receptionist", label: "Receptionist", project: "medical", description: "Front-desk registration & billing.", permissions: ["organization:read", "project:read", "branch:read", "patient:read", "patient:manage", "healthcard:read", "healthcard:manage", "appointment:read", "appointment:manage", "bill:read", "bill:manage", "billpayment:read", "billpayment:manage"], isSystem: true, order: 33 },
  { key: "patient", label: "Patient", project: "medical", description: "Registered patient portal user.", permissions: ["organization:read", "project:read", "branch:read", "appointment:read", "healthcard:read", "prescription:read", "laborder:read"], isSystem: true, order: 34 },

  // --- Donor ---------------------------------------------------------------
  { key: "donor", label: "Donor", project: "core", description: "Registered donor — can donate and view their own donation history & fund impact.", permissions: ["organization:read", "donation:read"], isSystem: true, order: 35 },
];

// The three programme projects seeded into the Project registry.
export const DEFAULT_PROJECTS = [
  { key: "school", name: "School Project", order: 1, description: "Glory Bandhu Protim School & College" },
  { key: "training", name: "PHCTP — Primary Health Care And Vocational Training Project", order: 2, description: "Primary health care and vocational skills training with certification" },
  { key: "medical", name: "Primary Health Care Project", order: 3, description: "Community primary health care services" },
];

// The single GBSKS organization profile seeded on first run.
export const DEFAULT_ORGANIZATION = {
  name: "Glory Bandhu Protim Samaj Kallayan Sangstha",
  shortName: "GBSKS",
  tagline: "একসাথে গড়ি আগামীর বাংলাদেশ",
  about: "Glory Bandhu Protim Samaj Kallayan Sangstha (GBSKS) is a non-profit organization serving the community through education, vocational training and healthcare across multiple branches.",
  defaultCurrency: "BDT",
  currencySymbol: "৳",
  defaultPhonePrefix: "+880",
  timezone: "Asia/Dhaka",
  defaultLocale: "bn-BD",
  footer: {
    aboutText: "GBSKS uplifts communities through education, vocational training and healthcare — delivered with dignity, across every branch.",
    copyright: "",
    showSocial: true,
    quickLinks: [
      { label: "Courses", link: "/site/courses" },
      { label: "Find a Doctor", link: "/site/doctors" },
      { label: "Branch Locator", link: "/site/branches" },
      { label: "Online Admission", link: "/site/apply" },
      { label: "Donate", link: "/site/donate" },
      { label: "Verify Certificate / Card", link: "/site/verify" },
    ],
  },
};