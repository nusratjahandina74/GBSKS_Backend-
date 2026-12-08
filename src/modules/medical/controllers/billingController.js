import { Bill, Payment, Discount, Patient, WelfareScheme } from "../models/index.js";
import {
  billStatus,
  computeTotals,
  nextBillNo,
  nextReceiptNo,
  normalizeItems,
  schemeAmount,
} from "../services/billingService.js";
import { coreAudit } from "../../core/services/coreAudit.js";

const branchOf = (req) => (req.isSuperAdmin ? req.branchId || req.body.branchId : req.coreUser?.branchId);

// Create a bill. Line items are normalized and all totals are computed on the
// server. If a welfare scheme is supplied it is applied as an approvable
// Discount row, reducing the net total (the "welfare discount option").
export const createBill = async (req, res) => {
  try {
    const branchId = branchOf(req);
    if (!branchId) return res.status(400).json({ success: false, message: "branchId is required.", code: "BRANCH_REQUIRED" });

    const { patientId, schemeId } = req.body || {};
    if (!patientId) return res.status(400).json({ success: false, message: "patientId is required." });

    const patient = await Patient.findById(patientId).lean();
    if (!patient) return res.status(404).json({ success: false, message: "Patient not found." });

    const items = normalizeItems(req.body.items);
    if (!items.length) return res.status(400).json({ success: false, message: "At least one bill item is required." });

    // Resolve the discount: a configured welfare scheme, else a manual amount.
    let discountAmount = Number(req.body.discountAmount) || 0;
    let scheme = null;
    if (schemeId) {
      scheme = await WelfareScheme.findById(schemeId).lean();
      if (!scheme || scheme.isActive === false) {
        return res.status(400).json({ success: false, message: "Welfare scheme not found or inactive." });
      }
      discountAmount = schemeAmount(scheme, computeTotals(items).subtotal);
    }

    const { subtotal, discountTotal, netTotal } = computeTotals(items, discountAmount);

    const bill = await Bill.create({
      branchId,
      billNo: req.body.billNo || (await nextBillNo()),
      patientId,
      visitId: req.body.visitId || null,
      admissionId: req.body.admissionId || null,
      items,
      subtotal,
      discountTotal,
      netTotal,
      paidTotal: 0,
      dueTotal: netTotal,
      status: billStatus(netTotal, 0),
      note: req.body.note || "",
      createdBy: req.coreUser?.userId || null,
    });

    // Record the welfare discount as its own approvable row.
    if (discountTotal > 0) {
      await Discount.create({
        branchId,
        billId: bill._id,
        patientId,
        schemeId: scheme?._id || null,
        percent: scheme ? Number(scheme.percent) || 0 : 0,
        amount: discountTotal,
        reason: req.body.discountReason || scheme?.name || "Manual discount",
        status: "approved",
        approvedBy: req.coreUser?.userId || null,
        approvedAt: new Date(),
        createdBy: req.coreUser?.userId || null,
      });
    }

    await coreAudit(req, "bill.created", { entityType: "Bill", entityId: bill._id, summary: `Bill ${bill.billNo} created (net ${netTotal})`, after: bill, branchId });

    return res.status(201).json({ success: true, message: "Bill created.", item: bill });
  } catch (err) {
    if (err?.name === "CastError") return res.status(400).json({ success: false, message: "Invalid identifier or value." });
    console.error("[medical:createBill]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

// Receive a payment against a bill; the bill's paid/due/status are recomputed
// from the sum of its payments so the ledger always reconciles.
export const addPayment = async (req, res) => {
  try {
    const branchId = branchOf(req);
    if (!branchId) return res.status(400).json({ success: false, message: "branchId is required.", code: "BRANCH_REQUIRED" });

    const { billId } = req.body || {};
    const amount = Number(req.body.amount) || 0;
    if (!billId) return res.status(400).json({ success: false, message: "billId is required." });
    if (amount <= 0) return res.status(400).json({ success: false, message: "A positive amount is required." });

    const bill = await Bill.findById(billId);
    if (!bill) return res.status(404).json({ success: false, message: "Bill not found." });

    const payment = await Payment.create({
      branchId,
      receiptNo: req.body.receiptNo || (await nextReceiptNo()),
      billId: bill._id,
      patientId: bill.patientId,
      amount,
      method: req.body.method || "cash",
      trxRef: req.body.trxRef || "",
      note: req.body.note || "",
      receivedBy: req.coreUser?.userId || null,
      createdBy: req.coreUser?.userId || null,
    });

    const agg = await Payment.aggregate([
      { $match: { billId: bill._id } },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]);
    const paidTotal = Math.round(((agg[0]?.total || 0) + Number.EPSILON) * 100) / 100;
    const dueTotal = Math.max(Math.round((bill.netTotal - paidTotal + Number.EPSILON) * 100) / 100, 0);

    bill.paidTotal = paidTotal;
    bill.dueTotal = dueTotal;
    bill.status = billStatus(bill.netTotal, paidTotal);
    bill.updatedBy = req.coreUser?.userId || null;
    await bill.save();

    await coreAudit(req, "bill.payment", { entityType: "Bill", entityId: bill._id, summary: `Payment ${payment.receiptNo} received (${amount})`, branchId });

    return res.status(201).json({ success: true, message: "Payment received.", item: payment, bill });
  } catch (err) {
    if (err?.name === "CastError") return res.status(400).json({ success: false, message: "Invalid identifier or value." });
    console.error("[medical:addPayment]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};
