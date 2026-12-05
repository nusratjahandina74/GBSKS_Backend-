import { catalogMeta, define } from "../../shared/schema.js";

// Certificate design template (global). `fields` positions the dynamic text
// blocks (trainee name, course, serial, QR) on the printed certificate.
export default (conn) =>
  define(conn, "CertificateTemplate", {
    ...catalogMeta,
    name: { type: String, required: true, trim: true },
    design: { type: Object, default: {} },
    fields: [{ key: String, label: String, x: Number, y: Number, size: Number }],
    logo: { type: String, default: "" },
    order: { type: Number, default: 0 },
  });
