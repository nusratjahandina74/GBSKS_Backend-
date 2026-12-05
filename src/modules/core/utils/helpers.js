// Small helpers shared by the Core controllers.

// Escapes user input before it is used inside a RegExp (search fields).
export const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Builds a case-insensitive "contains" regex from a search term.
export const contains = (value) => new RegExp(escapeRegex(String(value).trim()), "i");

// Picks only the allowed keys from an object — prevents mass-assignment.
export const pick = (source = {}, allowed = []) => {
  const out = {};
  for (const key of allowed) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  return out;
};

// A safe, standard success payload.
export const ok = (res, payload = {}) => res.status(200).json({ success: true, ...payload });
