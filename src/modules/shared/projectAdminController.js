import { Branch } from "../core/models/index.js";

// ---------------------------------------------------------------------------
// Project-level Super Admin analytics (PHCTP Training & Primary Health Care).
//
// Mirrors the School project's master admin panel: one overview that fans out
// across EVERY branch of the project (branch-scoped records are aggregated by
// their own branchId) plus the branch list from the core database. The top-level
// GBSKS Organization Super Admin (/core) still oversees all three projects; this
// controller powers the per-project master panel.
//
// A project admin (no branchId) sees all branches; a branch user only ever sees
// their own branch (the request context pins req.branchId and the connection's
// branchScopePlugin enforces it on every query).
//
// config = {
//   project,                       // "training" | "medical"
//   activityKey,                   // metric key used to rank branches by activity
//   staff:   { model, label, fields, subtitle(doc) },
//   metrics: [{ key, label, model, type: "count"|"sum", field?, match? }],   // branch-owned
//   globals: [{ key, label, model, match? }],                                // global catalogues
// }
// ---------------------------------------------------------------------------

const countByBranch = async (model, match = {}) => {
  const rows = await model.aggregate([{ $match: match }, { $group: { _id: "$branchId", count: { $sum: 1 } } }]);
  const map = {};
  for (const r of rows) map[String(r._id)] = r.count || 0;
  return map;
};

const sumByBranch = async (model, field, match = {}) => {
  const rows = await model.aggregate([{ $match: { ...match } }, { $group: { _id: "$branchId", total: { $sum: `$${field}` } } }]);
  const map = {};
  for (const r of rows) map[String(r._id)] = r.total || 0;
  return map;
};

const sumAll = (map) => Object.values(map).reduce((a, b) => a + (b || 0), 0);

export const makeProjectOverview = (config) => async (req, res) => {
  try {
    const isSuper = Boolean(req.isSuperAdmin);
    const globals = config.globals || [];

    // 1. Branches of this project, read from the core database. Fall back to
    //    every active branch when no branch explicitly enables the project yet.
    let branchDocs = [];
    if (req.branchId) {
      branchDocs = await Branch.find({ _id: req.branchId }).select("name code division enabledProjects isActive").lean();
    } else {
      branchDocs = await Branch.find({ isActive: true, enabledProjects: config.project })
        .select("name code division enabledProjects isActive")
        .sort({ order: 1, name: 1 })
        .lean();
      if (branchDocs.length === 0) {
        branchDocs = await Branch.find({ isActive: true })
          .select("name code division enabledProjects isActive")
          .sort({ order: 1, name: 1 })
          .lean();
      }
    }

    // 2. Aggregate every branch-owned metric by branch (branch-scoped
    //    automatically by the connection-level plugin).
    const metricMaps = {};
    await Promise.all(
      config.metrics.map(async (m) => {
        metricMaps[m.key] = m.type === "sum" ? await sumByBranch(m.model, m.field, m.match) : await countByBranch(m.model, m.match);
      }),
    );

    const staffMap = await countByBranch(config.staff.model, { isActive: { $ne: false } });

    // 3. Global catalogue totals (branch-less models → organisational counts).
    const globalRows = await Promise.all(
      globals.map(async (g) => ({ key: g.key, label: g.label, value: await g.model.countDocuments(g.match || {}).catch(() => 0) })),
    );

    // 4. Compose per-branch rows.
    const branches = branchDocs.map((b) => {
      const row = { id: b._id, name: b.name, code: b.code || "", division: b.division || "", staff: staffMap[String(b._id)] || 0 };
      for (const m of config.metrics) row[m.key] = metricMaps[m.key][String(b._id)] || 0;
      row.activity = (row[config.activityKey] || 0) + (row.staff || 0);
      return row;
    });

    // 5. Totals.
    const totals = { branches: branchDocs.length, staff: sumAll(staffMap) };
    for (const m of config.metrics) totals[m.key] = sumAll(metricMaps[m.key]);
    for (const g of globalRows) totals[g.key] = g.value;

    // 6. Staff roster (top 200 across the visible branches).
    const staffFilter = {};
    if (!isSuper && req.coreUser?.branchId) staffFilter.branchId = req.coreUser.branchId;
    const staffDocs = await config.staff.model
      .find(staffFilter)
      .sort({ name: 1 })
      .limit(200)
      .select(config.staff.fields)
      .lean();
    const branchName = (id) => branchDocs.find((b) => String(b._id) === String(id))?.name || "—";
    const staff = staffDocs.map((s) => ({
      _id: s._id,
      name: s.name || s.title || "—",
      subtitle: config.staff.subtitle ? config.staff.subtitle(s) : "",
      email: s.email || "",
      phone: s.phone || "",
      branchId: s.branchId || null,
      branchName: branchName(s.branchId),
      isActive: s.isActive !== false && s.status !== "inactive",
    }));

    return res.status(200).json({
      success: true,
      project: config.project,
      scope: req.branchId ? "branch" : "all-branches",
      branchId: req.branchId || null,
      metrics: config.metrics.map((m) => ({ key: m.key, label: m.label })),
      globals: globalRows,
      staffLabel: config.staff.label,
      totals,
      branches,
      staff,
    });
  } catch (err) {
    console.error(`[core:${config.project}ProjectOverview]`, err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

export default makeProjectOverview;
