// Central permission catalogue (T05). Routes should ask "can this user do X?" instead of hard-coding role lists,
// so a policy change (e.g. "staff may now record fee payments") is ONE edit here, not a hunt through 40 route files.
//   requirePermission("fees:record")  — after authMiddleware(); superAdmin always passes.
// Ownership (a teacher edits only HER class, a student sees only HIS invoices) is checked separately with
// the helpers in utils/ownership.js — permissions say WHAT kind of action, ownership says on WHICH record.
export const ROLES = Object.freeze(["superAdmin", "schoolAdmin", "teacher", "staff", "student", "guardian"]);

export const PERMISSIONS = Object.freeze({
  // people
  "student:read": ["schoolAdmin", "teacher", "staff"],
  // Student management is split per action so each role gets exactly what it needs:
  //   schoolAdmin -> view / edit / delete ONLY (no create)
  //   teacher     -> create / view / edit / delete, strictly inside their own class-teacher class+section
  //                  (the class scope itself is enforced in studentController, permissions only say WHAT)
  //   superAdmin  -> everything (implicit in can())
  "student:create": ["teacher", "staff"],
  "student:update": ["schoolAdmin", "teacher", "staff"],
  "student:delete": ["schoolAdmin", "teacher", "staff"],
  "guardian:write": ["schoolAdmin"],
  "teacher:write": ["schoolAdmin"],
  "staff:write": ["schoolAdmin"],
  // academics
  "exam:write": ["schoolAdmin"],
  "exam:write:classTest": ["schoolAdmin", "teacher"],
  "exam:publish": ["schoolAdmin"],
  "marks:write": ["schoolAdmin", "teacher"],
  "marks:read": ["schoolAdmin", "teacher"],
  "marks:lock": ["schoolAdmin"],
  "reportcard:read": ["schoolAdmin", "teacher", "student", "guardian"],
  "reportcard:edit": ["schoolAdmin", "teacher"],
  "reportcard:publish": ["schoolAdmin"],
  "reportcard:settings": ["schoolAdmin"],
  "reportcard:template": [], // superAdmin only (implicit)
  "teacherAssignment:write": ["schoolAdmin"],
  "attendance:write": ["schoolAdmin", "teacher"],
  "routine:write": ["schoolAdmin"],
  // money — STRICT CENTRALISED FINANCE: every write/read of fees, invoices, receipts, payroll and the
  // income/expense books belongs to the platform owner (superAdmin). An empty array = superAdmin only
  // (superAdmin passes implicitly). schoolAdmin holds NO financial permission at all.
  "fees:configure": [],
  "fees:record": [],
  "invoice:write": [],
  "invoice:read:own": ["student"],
  "payment:initiate": ["student"],
  "payment:read": ["student"],
  // Fees & Dues module (multi-head accounting) — superAdmin console, one selected school at a time.
  "fees:read": [],
  "fees:void": [],
  "fees:verify": [],                         // approve / reject manual bKash/Nagad TrxID submissions
  "fees:remind": [],                         // bulk SMS / in-app due reminders
  "feehead:manage": [],
  "feestructure:manage": [],
  "waiver:manage": [],
  "paymentconfig:manage": [],                // per-school gateway credentials + late fine + manual banking
  // HR & Payroll (superAdmin only; the school admin only supplies attendance)
  "payroll:structure": [],                   // salary structure CRUD
  "payroll:manage": [],                      // generate / recompute / pay / delete monthly payroll
  "payroll:read": [],
  "payslip:read:own": ["teacher", "staff"],  // read-only "My Payslips"
  // Accounts (superAdmin only)
  "accounts:manage": [],                     // general income & expense CRUD
  "accounts:report": [],                     // school-wise financial reports
  // self-service (guardian pays, student reads, class teacher sees a status only)
  "fees:guardian:read": ["guardian"],
  "fees:guardian:pay": ["guardian"],
  "fees:student:read": ["student"],
  "fees:class:status": ["teacher"],
  // library / admissions / comms
  "library:manage": ["schoolAdmin", "staff"],
  "admission:review": ["schoolAdmin", "staff"],
  "notice:write": ["schoolAdmin"],
  "landing:write": ["schoolAdmin"],
  // platform
  "school:manage": [], // superAdmin only (implicit)
  "user:manage": ["schoolAdmin"],
  "audit:read": ["schoolAdmin"],
});

export const can = (role, permission) => {
  if (role === "superAdmin") return true;
  const allowed = PERMISSIONS[permission];
  return Array.isArray(allowed) && allowed.includes(role);
};

export const rolesFor = (permission) => ["superAdmin", ...(PERMISSIONS[permission] || [])];

// Express middleware factory. Unknown permission names throw at startup (typo = loud failure, not silent allow).
export const requirePermission = (...permissions) => {
  for (const p of permissions) if (!(p in PERMISSIONS)) throw new Error(`Unknown permission "${p}"`);
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required", code: "NO_TOKEN" });
    if (permissions.some((p) => can(req.user.role, p))) return next();
    return res.status(403).json({ success: false, message: "Access denied", code: "FORBIDDEN" });
  };
};
