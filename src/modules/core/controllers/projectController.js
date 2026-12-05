import { Project } from "../models/index.js";
import { coreAudit } from "../services/coreAudit.js";
import { DEFAULT_PROJECTS } from "../catalog.js";

// Lists the three programme projects, seeding the registry from defaults the
// first time it is read so the platform is never empty on a fresh install.
export const listProjects = async (_req, res) => {
  try {
    let projects = await Project.find().sort({ order: 1 }).lean();
    if (projects.length === 0) {
      await Project.insertMany(DEFAULT_PROJECTS);
      projects = await Project.find().sort({ order: 1 }).lean();
    }
    return res.status(200).json({ success: true, items: projects });
  } catch (err) {
    console.error("[core:listProjects]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

const WRITABLE_FIELDS = ["name", "description", "icon", "isEnabled", "order"];

export const updateProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ success: false, message: "Project not found." });

    const before = project.toObject();
    for (const key of WRITABLE_FIELDS) {
      if (req.body?.[key] !== undefined) project[key] = req.body[key];
    }
    if (req.body?.featureFlags && typeof req.body.featureFlags === "object") {
      for (const [key, value] of Object.entries(req.body.featureFlags)) {
        project.featureFlags.set(key, Boolean(value));
      }
    }
    await project.save();

    await coreAudit(req, "project.updated", {
      entityType: "Project",
      entityId: project._id,
      summary: `Project ${project.key} updated`,
      before,
      after: project,
    });

    return res.status(200).json({ success: true, message: "Project updated.", project });
  } catch (err) {
    console.error("[core:updateProject]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
