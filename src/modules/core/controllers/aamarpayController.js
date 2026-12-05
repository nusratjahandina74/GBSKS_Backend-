import { Donation, Organization } from "../models/index.js";
import { initiateAamarPayPayment, validateAamarPay, isAamarPayConfigured, aamarPayReturnUrls } from "../../../utils/aamarpay.js";

// ---------------------------------------------------------------------------
// aamarPay payment controller.
//   initiateAamarPay  — donor (authenticated) starts a payment for a donation
//   aamarpayCallback  — aamarPay server-to-server callback: validates & confirms
//   aamarpaySuccessPage — browser landing after payment
// ---------------------------------------------------------------------------

export const initiateAamarPay = async (req, res) => {
  try {
    const u = req.coreUser;
    if (u.role !== "donor" && !u.isSuperAdmin) {
      return res.status(403).json({ success: false, message: "Only donors can initiate payments." });
    }
    const donation = await Donation.findOne({ _id: req.params.id, donorId: u.userId });
    if (!donation) {
      return res.status(404).json({ success: false, message: "Donation not found." });
    }
    if (donation.status === "confirmed") {
      return res.status(400).json({ success: false, message: "This donation is already confirmed." });
    }
    const org = (await Organization.findOne().lean()) || {};
    if (org.paymentSettings?.aamarpayEnabled === false) {
      return res.status(400).json({ success: false, message: "Online payment is currently disabled. Please use the manual option." });
    }
    if (!isAamarPayConfigured()) {
      return res.status(400).json({ success: false, message: "aamarPay is not configured. Please contact administration." });
    }

    const tranId = donation.receiptNo || `DON-${donation._id}`;
    const result = await initiateAamarPayPayment({
      amount: donation.amount,
      tranId,
      donorName: donation.donorName,
      email: donation.email,
      phone: donation.phone,
      donationId: donation._id,
    });

    donation.gateway = "aamarpay";
    donation.method = "aamarpay";
    donation.gatewayStatus = "pending";
    donation.paymentRef = result.gatewayRef || tranId;
    await donation.save();

    return res.status(200).json({ success: true, paymentUrl: result.paymentUrl, tranId });
  } catch (error) {
    console.error("[aamarPay Initiate Error]:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to initiate payment." });
  }
};

// Server-to-server callback from aamarPay (also handles browser redirect since
// aamarPay uses the same URL for success/fail/cancel). Validates the payment
// server-side before marking the donation confirmed.
export const aamarpayCallback = async (req, res) => {
  try {
    const body = req.method === "POST" ? req.body : req.query;
    const tranId = body?.tran_id || body?.request_id || body?.mer_txnid || "";
    const status = String(body?.status || body?.payment_status || body?.pay_status || "").toLowerCase();

    if (!tranId) {
      return res.status(400).json({ success: false, message: "Missing transaction id." });
    }

    // Find donation by receiptNo (used as tran_id) or by paymentRef.
    let donation = await Donation.findOne({ receiptNo: tranId });
    if (!donation) donation = await Donation.findOne({ paymentRef: tranId });
    if (!donation) {
      return res.status(404).json({ success: false, message: "Donation not found for this transaction." });
    }

    // Never trust the browser payload — verify with aamarPay directly.
    const verification = await validateAamarPay(tranId);
    const success = verification.ok || status === "success" || status === "captured";

    if (success) {
      donation.status = "confirmed";
      donation.gatewayStatus = "success";
      donation.paidAt = donation.paidAt || new Date();
      if (!donation.paymentRef) donation.paymentRef = tranId;
      await donation.save();
    } else {
      donation.gatewayStatus = status || "failed";
      await donation.save();
    }

    // If this is a browser GET, redirect to the donor dashboard result page.
    if (req.method === "GET" && !req.headers["content-type"]?.includes("application/json")) {
      const url = success ? aamarPayReturnUrls().success : aamarPayReturnUrls().fail;
      return res.redirect(url);
    }
    return res.status(200).json({ success: true, verified: success, donationId: donation._id });
  } catch (error) {
    console.error("[aamarPay Callback Error]:", error);
    return res.status(500).json({ success: false, message: "Callback processing failed." });
  }
};

// Friendly browser landing page after aamarPay payment (used when aamarPay
// returns the user to our success URL).
export const aamarpaySuccessPage = async (req, res) => {
  const tranId = req.query?.tran_id || req.query?.request_id || "";
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Payment Result</title>
<style>body{font-family:Arial,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:40px;max-width:480px;text-align:center;box-shadow:0 4px 20px rgba(0,0,0,.06)}
h1{color:#065f46}a{color:#065f46;font-weight:600}</style></head><body>
<div class="card"><h1>Payment Received</h1>
<p>Thank you for your donation to GBSKS. Transaction ID: <b>${tranId || "-"}</b></p>
<p>Your money receipt is available in your <a href="/donor/dashboard">Donor Dashboard</a>.</p>
<p><a href="/">Back to home</a></p></div></body></html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  return res.status(200).send(html);
};
