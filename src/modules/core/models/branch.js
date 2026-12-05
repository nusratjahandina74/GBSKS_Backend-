import mongoose from "mongoose";

// A physical GBSKS branch/office. Every project (school / training / medical)
// operates across branches; branch-owned records in those databases carry this
// branch's _id as `branchId` and are isolated by the branchScopePlugin.
export const branchSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    type: { type: String, default: "branch" }, // branch | head-office | sub-branch
    division: { type: String, default: "" },
    district: { type: String, default: "" },
    upazila: { type: String, default: "" },
    address: { type: String, default: "" },
    geo: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
    },
    mapUrl: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "", lowercase: true, trim: true },
    // Which projects operate from this branch (school / training / medical).
    enabledProjects: { type: [String], default: [] },
    // Link to the EXISTING School record in the school database (decision D3):
    // a school tenant IS a branch of the School project.
    schoolRef: { type: mongoose.Schema.Types.ObjectId, default: null },
    isActive: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, default: null },
  },
  { timestamps: true },
);

branchSchema.index({ isActive: 1, name: 1 });
branchSchema.index({ schoolRef: 1 });

export default (conn) => conn.models.Branch || conn.model("Branch", branchSchema);
