import { ObjectId, branchMeta, define } from "../../shared/schema.js";

// Branch-scoped trainer profile (optionally linked to a Core identity).
export default (conn) =>
  define(conn, "Trainer", {
    ...branchMeta,
    identityId: { type: ObjectId, default: null, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    expertise: [{ type: String }],
    bio: { type: String, default: "" },
    photo: { type: String, default: "" },
    joinedAt: { type: Date, default: null },
  });
