import { catalogMeta, define } from "../../shared/schema.js";

// Global (all-branch) course category catalogue — fully editable from the admin
// panel, so adding "Computer" / "Electrical" / … never needs a code change.
export default (conn) =>
  define(conn, "CourseCategory", {
    ...catalogMeta,
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    order: { type: Number, default: 0 },
  });
