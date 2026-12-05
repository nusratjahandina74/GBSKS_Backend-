import { Branch } from "../models/index.js";
import School from "../../../models/School.js";
import { coreAudit } from "../services/coreAudit.js";
import { buildPage, parsePagination } from "../utils/pagination.js";
import { contains, pick } from "../utils/helpers.js";

const WRITABLE_FIELDS = [
  "name",
  "type",
  "division",
  "district",
  "upazila",
  "address",
  "geo",
  "mapUrl",
  "phone",
  "email",
  "enabledProjects",
  "schoolRef",
  "isActive",
  "order",
];

const fail = (res, err, tag) => {
  console.error(`[core:${tag}]`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};

// Branch admins may only ever see their own branch; a superAdmin sees all
// branches, or one branch when they pass branchId.
const scopeFilter = (req) => {
  if (!req.isSuperAdmin) {
    return req.coreUser.branchId ? { _id: req.coreUser.branchId } : { _id: null };
  }
  if (req.branchId) return { _id: req.branchId };
  return {};
};

// Derive a stable, unique branch code for a school tenant. Prefers the school's
// subdomain, then its numeric schoolNo, and only falls back to a slice of the
// _id for legacy schools that have neither.
const codeForSchool = (s) => {
  if (s.subdomain) return String(s.subdomain).toUpperCase();
  if (s.schoolNo) return `SCH-${s.schoolNo}`;
  return `SCH-${String(s._id).slice(-6).toUpperCase()}`;
};

// Auto-sync: every existing school in the school database becomes a Branch of
// the "school" project (linked via schoolRef), so all existing schools appear
// on the Branches page without any manual re-entry. Idempotent — a school that
// already has a linked branch is skipped; deactivated branches are preserved.
export const syncSchoolBranches = async () => {
  const [schools, existingBranches] = await Promise.all([
    School.find({}).select("name email phone address isActive schoolNo subdomain").lean(),
    Branch.find({}).select("schoolRef code").lean(),
  ]);

  const linkedSchoolIds = new Set(
    existingBranches.filter((b) => b.schoolRef).map((b) => String(b.schoolRef)),
  );
  const usedCodes = new Set(existingBranches.map((b) => b.code));

  const missing = schools.filter((s) => !linkedSchoolIds.has(String(s._id)));
  if (!missing.length) return 0;

  const docs = [];
  for (const s of missing) {
    const base = codeForSchool(s);
    let code = base;
    let n = 2;
    while (usedCodes.has(code)) code = `${base}-${n++}`;
    usedCodes.add(code);

    docs.push({
      code,
      name: s.name,
      type: "sub-branch",
      address: s.address || "",
      phone: s.phone || "",
      email: s.email || "",
      enabledProjects: ["school"],
      schoolRef: s._id,
      isActive: s.isActive !== false,
    });
  }

  try {
    await Branch.insertMany(docs, { ordered: false });
  } catch (err) {
    // A concurrent request may have inserted some of these first — the unique
    // code index rejects duplicates, which is the desired outcome; ignore it.
    const dup = err?.code === 11000 || (err?.writeErrors || []).every((e) => e?.err?.code === 11000);
    if (!dup) throw err;
  }
  return docs.length;
};

export const listBranches = async (req, res) => {
  try {
    // Keep the core Branch collection in step with the live school database so
    // every existing school shows up here automatically.
    if (req.isSuperAdmin) {
      await syncSchoolBranches().catch((err) => console.error("[core:syncSchoolBranches]", err));
    }

    const { page, limit, skip } = parsePagination(req.query);
    const filter = { ...scopeFilter(req) };

    if (req.query.q) {
      const rx = contains(req.query.q);
      filter.$or = [{ name: rx }, { code: rx }, { phone: rx }, { address: rx }, { district: rx }];
    }
    if (req.query.active === "true") filter.isActive = true;
    if (req.query.active === "false") filter.isActive = false;
    if (req.query.project) filter.enabledProjects = req.query.project;

    const [items, total] = await Promise.all([
      Branch.find(filter).sort({ order: 1, name: 1 }).skip(skip).limit(limit).lean(),
      Branch.countDocuments(filter),
    ]);

    return res.status(200).json({ success: true, ...buildPage(items, total, page, limit) });
  } catch (err) {
    return fail(res, err, "listBranches");
  }
};

export const getBranch = async (req, res) => {
  try {
    const branch = await Branch.findById(req.params.id).lean();
    if (!branch) return res.status(404).json({ success: false, message: "Branch not found." });
    if (!req.isSuperAdmin && String(req.coreUser.branchId) !== String(branch._id)) {
      return res.status(403).json({ success: false, message: "You do not have access to this branch.", code: "BRANCH_FORBIDDEN" });
    }
    return res.status(200).json({ success: true, branch });
  } catch (err) {
    return fail(res, err, "getBranch");
  }
};

export const createBranch = async (req, res) => {
  try {
    const code = String(req.body?.code || "").trim().toUpperCase();
    const name = String(req.body?.name || "").trim();
    if (!code || !name) {
      return res.status(400).json({ success: false, message: "Branch code and name are required." });
    }

    const existing = await Branch.findOne({ code });
    if (existing) return res.status(409).json({ success: false, message: "A branch with this code already exists." });

    const branch = await Branch.create({
      ...pick(req.body, WRITABLE_FIELDS),
      code,
      name,
      createdBy: req.coreUser.userId,
    });

    await coreAudit(req, "branch.created", {
      entityType: "Branch",
      entityId: branch._id,
      summary: `Branch ${branch.code} created`,
      after: branch,
    });

    return res.status(201).json({ success: true, message: "Branch created.", branch });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ success: false, message: "A branch with this code already exists." });
    return fail(res, err, "createBranch");
  }
};

export const updateBranch = async (req, res) => {
  try {
    const { id } = req.params;
    const branch = await Branch.findById(id);
    if (!branch) return res.status(404).json({ success: false, message: "Branch not found." });

    if (!req.isSuperAdmin && String(req.coreUser.branchId) !== String(branch._id)) {
      return res.status(403).json({ success: false, message: "You do not have access to this branch.", code: "BRANCH_FORBIDDEN" });
    }

    const before = branch.toObject();
    Object.assign(branch, pick(req.body, WRITABLE_FIELDS));
    await branch.save();

    await coreAudit(req, "branch.updated", {
      entityType: "Branch",
      entityId: branch._id,
      summary: `Branch ${branch.code} updated`,
      before,
      after: branch,
    });

    return res.status(200).json({ success: true, message: "Branch updated.", branch });
  } catch (err) {
    return fail(res, err, "updateBranch");
  }
};

export const removeBranch = async (req, res) => {
  try {
    const branch = await Branch.findById(req.params.id);
    if (!branch) return res.status(404).json({ success: false, message: "Branch not found." });

    // Soft delete: branches are referenced across databases, so they are never
    // physically removed — they are simply deactivated.
    branch.isActive = false;
    await branch.save();

    await coreAudit(req, "branch.deactivated", {
      entityType: "Branch",
      entityId: branch._id,
      summary: `Branch ${branch.code} deactivated`,
      after: { isActive: false },
    });

    return res.status(200).json({ success: true, message: "Branch deactivated." });
  } catch (err) {
    return fail(res, err, "removeBranch");
  }
};
