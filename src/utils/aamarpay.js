import axios from "axios";

// ---------------------------------------------------------------------------
// aamarPay payment gateway adapter (sandbox + production).
//
// All credentials are read from env at CALL time (never import-time) so the
// gateway can be enabled/disabled via Super Admin settings without a restart.
//   AAMARPAY_STORE_ID      — store id provided by aamarPay
//   AAMARPAY_SIGNATURE_KEY — signature key provided by aamarPay
//   AAMARPAY_SANDBOX       — "true" uses sandbox.aamarpay.com, else production
//
// aamarPay endpoints (JSON mode):
//   Initiate : POST {base}/jsonpost.php          -> returns { payment_url, ... }
//   Verify   : GET  {base}/payment-status-check/api.php?tran_id=...&type=json
// ---------------------------------------------------------------------------

export const http = { get: (...a) => axios.get(...a), post: (...a) => axios.post(...a) };

const e = (k, d = "") => process.env[k] || d;

const cfg = () => ({
  storeId: e("AAMARPAY_STORE_ID"),
  signatureKey: e("AAMARPAY_SIGNATURE_KEY"),
  sandbox: e("AAMARPAY_SANDBOX", "true") !== "false",
});

export const aamarPayBase = () => (cfg().sandbox ? "https://sandbox.aamarpay.com" : "https://secure.aamarpay.com");

export const isAamarPayConfigured = () => {
  const c = cfg();
  return !!(c.storeId && c.signatureKey);
};

const frontendBase = () => e("BASE_RETURN_URL", "http://localhost:5173").replace(/\/+$/, "");
const backendBase = () => e("BACKEND_URL", "http://localhost:5000").replace(/\/+$/, "");

// Initiate an aamarPay payment. Returns { paymentUrl, gatewayRef }.
export const initiateAamarPayPayment = async ({ amount, tranId, donorName = "Donor", email = "", phone = "", donationId }) => {
  const c = cfg();
  if (!c.storeId || !c.signatureKey) {
    throw new Error("aamarPay is not configured (missing AAMARPAY_STORE_ID / AAMARPAY_SIGNATURE_KEY).");
  }
  const body = new URLSearchParams({
    store_id: c.storeId,
    signature_key: c.signatureKey,
    tran_id: tranId,
    amount: String(Number(amount).toFixed(2)),
    currency: "BDT",
    cus_name: donorName || "Donor",
    cus_email: email || "donor@gfmsc.local",
    cus_phone: phone || "01700000000",
    cus_add1: "Dhaka",
    cus_city: "Dhaka",
    cus_postcode: "1200",
    cus_country: "Bangladesh",
    desc: `GBSKS Donation ${tranId}`,
    type: "json",
    success_url: `${backendBase()}/api/public/donations/aamarpay/callback`,
    fail_url: `${backendBase()}/api/public/donations/aamarpay/callback`,
    cancel_url: `${backendBase()}/api/public/donations/aamarpay/callback`,
  }).toString();

  const res = await http.post(`${aamarPayBase()}/jsonpost.php`, body, {
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    timeout: 25000,
  });

  const data = res.data || {};
  // aamarPay returns payment_url (or paymentURL in some versions).
  const paymentUrl = data.payment_url || data.paymentURL || data.GatewayPageURL || data.url;
  if (!paymentUrl) {
    throw new Error(data.message || "aamarPay did not return a payment URL.");
  }
  return {
    paymentUrl,
    gatewayRef: data.payment_id || data.tran_id || tranId,
    raw: data,
  };
};

// Verify the payment status server-to-server (NEVER trust the browser payload).
// Returns { ok, amount, status, raw }.
export const validateAamarPay = async (tranId) => {
  const c = cfg();
  if (!tranId) return { ok: false, reason: "missing tran_id" };
  if (!c.storeId || !c.signatureKey) return { ok: false, reason: "aamarPay not configured" };

  try {
    const res = await http.get(`${aamarPayBase()}/payment-status-check/api.php`, {
      params: {
        store_id: c.storeId,
        signature_key: c.signatureKey,
        request_id: tranId,
        type: "json",
      },
      timeout: 20000,
    });
    const data = res.data || {};
    const status = String(data.status || data.payment_status || "").toLowerCase();
    const ok = status === "success" || status === "captured" || data.payment_status === "Successful";
    return {
      ok,
      amount: data.amount ? Number(data.amount) : null,
      status,
      raw: data,
    };
  } catch (err) {
    return { ok: false, reason: err.message, raw: null };
  }
};

export const aamarPayReturnUrls = () => ({
  success: `${frontendBase()}/donor/dashboard?paid=success`,
  fail: `${frontendBase()}/donor/dashboard?paid=failed`,
  cancel: `${frontendBase()}/donor/dashboard?paid=cancelled`,
});
