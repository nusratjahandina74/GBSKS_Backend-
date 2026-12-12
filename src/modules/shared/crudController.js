import { coreAudit } from "../core/services/coreAudit.js";
import { buildPage, parsePagination } from "../core/utils/pagination.js";
import { contains, pick } from "../core/utils/helpers.js";

// ---------------------------------------------------------------------------
// Generic CRUD controller factory (Phase P2).
//
// Every branch-owned module entity (trainees, patients, batches, bills …) needs
// the same five operations with the same guarantees: 20-item server-side
// pagination, search, mass-assignment protection, audit logging and — crucially
// — automatic branch isolation. Branch isolation is NOT re-implemented here: the
// connection-level branchScopePlugin forces `branchId` on every query, so a
// branch user can never read or mutate another branch's rows.
// ---------------------------------------------------------------------------

const fail = (res, err, tag) => {
  // A malformed id or query value (e.g. a bad ObjectId in `:id` / a filter field)
  // is a client error — answer 400 so a bad parameter can never surface as 500.
  if (err?.name === "CastError" || err?.name === "ValidationError") {
    return res.status(400).json({ success: false, message: "Invalid identifier or value.", code: "INVALID_INPUT" });
  }
  console.error(`[crud:${tag}]`, err);
  return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
};

// A model whose database this deployment does NOT own is replaced by an inert
// stub (see modules/*/models/index.js). Reads on it already resolve to empty /
// null, but a WRITE must also degrade gracefully — never a 5xx. We answer 200
// with success:false so the page shows a clear message instead of crashing.
const isUnavailable = (model) => Boolean(model) && model.__unavailable === true;
const unavailable = (res, label) =>
  res.status(200).json({ success: false, message: `${label} is not available on this app.`, code: "PROJECT_DB_UNAVAILABLE" });

export const makeCrud = ({
  model,
  label = "Record",
  searchFields = [],
  writable = [],
  sort = { createdAt: -1 },
  branchOwned = true,
  softDelete = true,
  filterFields = [],
  beforeCreate = null,
  beforeUpdate = null,
} = {}) => {
  const hasIsActive = Boolean(model.schema.path("isActive"));
  const entity = model.modelName;

  const list = async (req, res) => {
    try {
      const { page, limit, skip } = parsePagination(req.query);
      const filter = {};
      for (const f of filterFields) if (req.query[f] !== undefined && req.query[f] !== "") filter[f] = req.query[f];

      if (hasIsActive && req.query.active === "true") filter.isActive = true;
      if (hasIsActive && req.query.active === "false") filter.isActive = false;

      if (req.query.q && searchFields.length) {
        const rx = contains(req.query.q);
        filter.$or = searchFields.map((f) => ({ [f]: rx }));
      }

      const [items, total] = await Promise.all([
        model.find(filter).sort(sort).skip(skip).limit(limit).lean(),
        model.countDocuments(filter),
      ]);
      return res.status(200).json({ success: true, ...buildPage(items, total, page, limit) });
    } catch (err) {
      return fail(res, err, `list:${entity}`);
    }
  };

  const getOne = async (req, res) => {
    try {
      // findById -> findOne -> branchScopePlugin scopes it automatically.
      const item = await model.findById(req.params.id).lean();
      if (!item) return res.status(404).json({ success: false, message: `${label} not found.` });
      return res.status(200).json({ success: true, item });
    } catch (err) {
      return fail(res, err, `get:${entity}`);
    }
  };

  const create = async (req, res) => {
    try {
      if (isUnavailable(model)) return unavailable(res, label);

      let payload = pick(req.body, writable);

      if (branchOwned) {
        const branch = req.isSuperAdmin
          ? payload.branchId || req.branchId
          : req.coreUser?.branchId || req.branchId;
        if (!branch) return res.status(400).json({ success: false, message: "branchId is required.", code: "BRANCH_REQUIRED" });
        payload.branchId = branch;
      }

      if (beforeCreate) payload = (await beforeCreate(req, payload)) || payload;

      const doc = await model.create({ ...payload, createdBy: req.coreUser?.userId || null });
      await coreAudit(req, `${entity.toLowerCase()}.created`, { entityType: entity, entityId: doc._id, summary: `${label} created`, after: doc, branchId: doc.branchId });
      return res.status(201).json({ success: true, message: `${label} created.`, item: doc });
    } catch (err) {
      if (err?.code === 11000) return res.status(409).json({ success: false, message: `${label} already exists.` });
      return fail(res, err, `create:${entity}`);
    }
  };

  const update = async (req, res) => {
    try {
      if (isUnavailable(model)) return unavailable(res, label);

      const doc = await model.findById(req.params.id);
      if (!doc) return res.status(404).json({ success: false, message: `${label} not found.` });

      const before = doc.toObject();
      let payload = pick(req.body, writable);
      if (beforeUpdate) payload = (await beforeUpdate(req, doc, payload)) || payload;

      Object.assign(doc, payload, { updatedBy: req.coreUser?.userId || null });
      await doc.save();

      await coreAudit(req, `${entity.toLowerCase()}.updated`, { entityType: entity, entityId: doc._id, summary: `${label} updated`, before, after: doc, branchId: doc.branchId });
      return res.status(200).json({ success: true, message: `${label} updated.`, item: doc });
    } catch (err) {
      return fail(res, err, `update:${entity}`);
    }
  };

  // PERMANENT delete — removes the document from MongoDB. Used for every
  // resource that is not explicitly soft-delete.
  const hardDelete = async (req, res) => {
    try {
      if (isUnavailable(model)) return unavailable(res, label);

      // findById is branch-scoped by branchScopePlugin, so a branch user can
      // never reach (or delete) another branch's row.
      const doc = await model.findById(req.params.id);
      if (!doc) return res.status(404).json({ success: false, message: `${label} not found.` });

      const before = doc.toObject();
      const deleted = await model.findByIdAndDelete(doc._id);
      if (!deleted) return res.status(404).json({ success: false, message: `${label} not found.` });

      await coreAudit(req, `${entity.toLowerCase()}.deleted`, { entityType: entity, entityId: doc._id, summary: `${label} deleted`, before, branchId: doc.branchId });
      return res.status(200).json({ success: true, mode: "hard", message: `${label} deleted.`, id: String(doc._id) });
    } catch (err) {
      return fail(res, err, `hardDelete:${entity}`);
    }
  };

  // Default DELETE handler: opt-in soft delete (softDelete:true), otherwise hard.
  const remove = async (req, res) => {
    try {
      if (isUnavailable(model)) return unavailable(res, label);

      if (softDelete && hasIsActive) {
        const doc = await model.findById(req.params.id);
        if (!doc) return res.status(404).json({ success: false, message: `${label} not found.` });
        doc.isActive = false;
        doc.updatedBy = req.coreUser?.userId || null;
        await doc.save();
        await coreAudit(req, `${entity.toLowerCase()}.deactivated`, { entityType: entity, entityId: doc._id, summary: `${label} deactivated`, branchId: doc.branchId });
        return res.status(200).json({ success: true, mode: "soft", message: `${label} deactivated.`, id: String(doc._id) });
      }
      return hardDelete(req, res);
    } catch (err) {
      return fail(res, err, `remove:${entity}`);
    }
  };

  // Admin reply (used by the Contact Messages page): store the reply note on
  // the record and flip its status to "replied", then write an audit entry.
  // Field presence is guarded so this stays safe on models without these paths.
  const reply = async (req, res) => {
    try {
      if (isUnavailable(model)) return unavailable(res, label);

      const doc = await model.findById(req.params.id);
      if (!doc) return res.status(404).json({ success: false, message: `${label} not found.` });

      const before = doc.toObject();
      const note = String(req.body?.replyNote ?? req.body?.note ?? "").trim();
      if (model.schema.path("replyNote")) doc.replyNote = note;
      if (model.schema.path("status")) doc.status = req.body?.status || "replied";
      if (model.schema.path("updatedBy")) doc.updatedBy = req.coreUser?.userId || null;
      await doc.save();

      await coreAudit(req, `${entity.toLowerCase()}.replied`, { entityType: entity, entityId: doc._id, summary: `${label} replied`, before, after: doc, branchId: doc.branchId });
      return res.status(200).json({ success: true, message: `${label} reply saved.`, item: doc });
    } catch (err) {
      return fail(res, err, `reply:${entity}`);
    }
  };

  return { list, getOne, create, update, remove, hardDelete, reply };
};

// Registers the five REST routes for one resource. `guard` maps an action to a
// permission middleware, e.g. (action) => requireCorePermission(`trainee:${action}`).
export const mountCrud = (router, base, guard, handlers) => {
  router.get(base, guard("read"), handlers.list);
  router.get(`${base}/:id`, guard("read"), handlers.getOne);
  router.post(base, guard("create"), handlers.create);
  router.put(`${base}/:id`, guard("update"), handlers.update);
  router.delete(`${base}/:id`, guard("delete"), handlers.remove);
};
