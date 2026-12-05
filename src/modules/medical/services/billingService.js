import { nextSequence } from "./sequence.js";

// ---------------------------------------------------------------------------
// Billing helpers (Phase P2).
//
// Money is ALWAYS recomputed on the server — the client can send line items but
// never the totals. Welfare discounts come from an editable WelfareScheme
// (percent or flat) so discounting is configuration, not hard-coded logic.
// ---------------------------------------------------------------------------

export const nextBillNo = () => nextSequence("medical.bill", { prefix: "GBSKS/BILL" });
export const nextReceiptNo = () => nextSequence("medical.payment", { prefix: "GBSKS/RCPT" });
export const nextLabOrderNo = () => nextSequence("medical.laborder", { prefix: "GBSKS/LAB" });
export const nextPoNo = () => nextSequence("medical.purchaseorder", { prefix: "GBSKS/PO" });
export const nextGrnNo = () => nextSequence("medical.goodsreceipt", { prefix: "GBSKS/GRN" });
export const nextDispenseNo = () => nextSequence("medical.dispense", { prefix: "GBSKS/DSP" });

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// Normalize raw client line items into trustworthy {qty, unitPrice, amount} rows.
export const normalizeItems = (items = []) =>
  (Array.isArray(items) ? items : []).map((it) => {
    const qty = Number(it?.qty) || 1;
    const unitPrice = Number(it?.unitPrice) || 0;
    return {
      label: String(it?.label || ""),
      refType: String(it?.refType || "other"),
      refId: it?.refId || null,
      qty,
      unitPrice,
      amount: round2(qty * unitPrice),
    };
  });

// Amount a welfare scheme removes from a subtotal (percent wins over flat).
export const schemeAmount = (scheme, subtotal) => {
  if (!scheme) return 0;
  const percent = Number(scheme.percent) || 0;
  if (percent > 0) return round2((subtotal * percent) / 100);
  return round2(Number(scheme.flatAmount) || 0);
};

export const computeTotals = (items = [], discountAmount = 0) => {
  const subtotal = round2(items.reduce((sum, it) => sum + (Number(it.amount) || 0), 0));
  const discountTotal = Math.min(round2(Number(discountAmount) || 0), subtotal);
  const netTotal = round2(Math.max(subtotal - discountTotal, 0));
  return { subtotal, discountTotal, netTotal };
};

// Derive a bill's payment status from what has been paid.
export const billStatus = (netTotal, paidTotal) => {
  if (paidTotal <= 0) return "unpaid";
  if (paidTotal >= netTotal) return "paid";
  return "partial";
};
