import { Permission } from "../models/index.js";

// Returns the full permission catalogue grouped by module — drives the
// checkboxes in the Super Admin role editor.
export const listPermissions = async (_req, res) => {
  try {
    const permissions = await Permission.find().sort({ module: 1, order: 1, key: 1 }).lean();
    const grouped = permissions.reduce((acc, permission) => {
      (acc[permission.module] ||= []).push(permission);
      return acc;
    }, {});
    return res.status(200).json({
      success: true,
      items: permissions,
      grouped: Object.entries(grouped).map(([module, entries]) => ({ module, permissions: entries })),
    });
  } catch (err) {
    console.error("[core:listPermissions]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
