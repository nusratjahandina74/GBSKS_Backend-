import { branchMeta, define } from "../../shared/schema.js";

// Branch-scoped supplier (pharmacy / lab vendor).
export default (conn) =>
  define(conn, "Supplier", {
    ...branchMeta,
    name: { type: String, required: true, trim: true },
    contactPerson: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    address: { type: String, default: "" },
    terms: { type: String, default: "" },
  });
