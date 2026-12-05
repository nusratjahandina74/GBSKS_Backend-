import mongoose from "mongoose";

// Registry of the three programme projects. Each key maps to a physical
// database, so the key set is structural (not user data) — it is fixed to the
// databases that exist. Everything ELSE about a project (name, visibility,
// feature flags) stays dynamic.
export const projectSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, enum: ["school", "training", "medical"] },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    icon: { type: String, default: "" },
    isEnabled: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    featureFlags: { type: Map, of: Boolean, default: {} },
  },
  { timestamps: true },
);

export default (conn) => conn.models.Project || conn.model("Project", projectSchema);
