// International phone validation for Donor Registration (any country).
// Same rules as the frontend helper: "+" followed by 7–16 digits. Spaces, dashes,
// dots and brackets are ignored; "00…" is treated as "+…"; a local Bangladesh
// mobile (01XXXXXXXXX) is converted to +880…
//
// Use inside your donor-register handler (replace the old 01… / 11-digit check):
//
//   import { normalizePhone, isValidInternationalPhone, PHONE_ERROR } from "../utils/phone.js";
//   if (phone && !isValidInternationalPhone(phone)) {
//     return res.status(400).json({ success: false, message: PHONE_ERROR });
//   }
//   const cleanPhone = normalizePhone(phone);   // store this value
export const normalizePhone = (raw) => {
  let p = String(raw ?? "").trim().replace(/[\s\-().]/g, "");
  if (p.startsWith("00")) p = `+${p.slice(2)}`;
  if (/^01\d{9}$/.test(p)) p = `+88${p}`;
  return p;
};

export const INTL_PHONE_RE = /^\+\d{7,16}$/;

export const isValidInternationalPhone = (raw) => INTL_PHONE_RE.test(normalizePhone(raw));

export const PHONE_ERROR =
  "Enter a valid phone number with country code, e.g. +43 660 1234567, +1 415 555 0123, +44 7700 900123 or +880 1819 151895.";
