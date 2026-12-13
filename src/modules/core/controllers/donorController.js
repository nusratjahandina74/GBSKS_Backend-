import { Identity, Donation, DonationImpact, CoreCounter, Organization } from "../models/index.js";
import { validatePassword } from "../../../utils/password.js";
import { normalizePhone, isValidInternationalPhone, PHONE_ERROR } from "../../../utils/phone.js";
import { coreAudit } from "../services/coreAudit.js";

// ---------------------------------------------------------------------------
// Donor registration (PUBLIC — anyone may register as a Donor from the main
// website). Creates a core Identity with role=donor, project=core.
// Project staff (training/medical) are NOT self-registered — they are created
// by their Project Admin (decision D1 + the project-scoped login rule).
// ---------------------------------------------------------------------------
export const registerDonor = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: "Name, email and password are required." });
    }
    // Phone is optional but, when given, may be from ANY country: "+" and 7–16 digits.
    if (phone && String(phone).trim() && !isValidInternationalPhone(phone)) {
      return res.status(400).json({ success: false, message: PHONE_ERROR });
    }
    const pwProblem = validatePassword(password);
    if (pwProblem) return res.status(400).json({ success: false, message: pwProblem });

    const normEmail = String(email).trim().toLowerCase();
    const existing = await Identity.findOne({ email: normEmail });
    if (existing) {
      return res.status(409).json({ success: false, message: "An account with this email already exists. Please log in." });
    }

    const identity = await Identity.create({
      name: String(name).trim(),
      email: normEmail,
      phone: phone && String(phone).trim() ? normalizePhone(phone) : "",
      password,
      role: "donor",
      project: "core",
      branchId: null,
      isActive: true,
      mustChangePassword: false,
      emailVerified: false,
    });

    await coreAudit(req, "donor.registered", {
      entityType: "Identity",
      entityId: identity._id,
      summary: "Donor self-registered",
      actor: { id: identity._id, role: "donor" },
    });

    return res.status(201).json({
      success: true,
      message: "Donor account created. You can now log in.",
      donor: { id: identity._id, name: identity.name, email: identity.email },
    });
  } catch (error) {
    console.error("[Donor Register Error]:", error);
    if (error && error.code === 11000) {
      return res.status(409).json({ success: false, message: "An account with this email already exists." });
    }
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// ---------------------------------------------------------------------------
// Donor dashboard endpoints (require a core token + donor role).
// ---------------------------------------------------------------------------

export const getDonorProfile = async (req, res) => {
  const u = req.coreUser;
  return res.status(200).json({
    success: true,
    donor: {
      id: u.userId,
      name: u.name,
      email: u.email,
      phone: u.identity.phone || "",
      address: u.identity.profile?.address || "",
      country: u.identity.profile?.country || "",
      joinedAt: u.identity.createdAt,
      createdAt: u.identity.createdAt,
    },
  });
};

const nextReceiptNo = async (branchId) => {
  const year = new Date().getFullYear();
  const key = `donation:${branchId || "global"}:${year}`;
  const doc = await CoreCounter.findByIdAndUpdate(key, { $inc: { seq: 1 } }, { upsert: true, new: true, setDefaultsOnInsert: true });
  return `GBSKS/DON/${year}/${String(doc.seq).padStart(5, "0")}`;
};

// Create a donation linked to the logged-in donor.
export const createDonorDonation = async (req, res) => {
  try {
    const u = req.coreUser;
    if (u.role !== "donor" && !u.isSuperAdmin) {
      return res.status(403).json({ success: false, message: "Only donors can create donations." });
    }
    const { amount, type, method, trxRef, purpose, causeId, note, gateway, address } = req.body || {};
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      return res.status(400).json({ success: false, message: "A valid amount is required." });
    }
    const receiptNo = await nextReceiptNo(u.branchId);
    const donation = await Donation.create({
      donorId: u.userId,
      donorName: u.name,
      phone: u.identity.phone || "",
      email: u.email,
      address: address || u.identity.profile?.address || "",
      amount: value,
      currency: "BDT",
      type: type || "general",
      method: method || (gateway === "aamarpay" ? "aamarpay" : "bkash"),
      trxRef: trxRef || "",
      purpose: purpose || "",
      causeId: causeId || null,
      branchId: u.branchId || null,
      note: note || "",
      receiptNo,
      gateway: gateway === "aamarpay" ? "aamarpay" : "manual",
      gatewayStatus: gateway === "aamarpay" ? "pending" : "",
      status: "pending",
    });
    return res.status(201).json({
      success: true,
      message: "Donation recorded. Please complete payment.",
      donation: {
        id: donation._id,
        receiptNo: donation.receiptNo,
        amount: donation.amount,
        status: donation.status,
        gateway: donation.gateway,
      },
    });
  } catch (error) {
    console.error("[Donor Donation Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// List the logged-in donor's own donations (donor isolation).
export const getDonorDonations = async (req, res) => {
  try {
    const u = req.coreUser;
    const items = await Donation.find({ donorId: u.userId })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    const total = items.reduce((sum, d) => (d.status === "confirmed" ? sum + (d.amount || 0) : sum), 0);
    const count = items.length;
    return res.status(200).json({ success: true, items, total, count });
  } catch (error) {
    console.error("[Donor Donations Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// Digital Money Receipt (HTML) for a single confirmed donation.
export const getDonationReceipt = async (req, res) => {
  try {
    const u = req.coreUser;
    const donation = await Donation.findOne({ _id: req.params.id, donorId: u.userId }).lean();
    if (!donation) {
      return res.status(404).json({ success: false, message: "Donation not found." });
    }
    const org = (await Organization.findOne().lean()) || {};
    const html = moneyReceiptHtml(donation, org);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Content-Disposition", `inline; filename="receipt-${donation.receiptNo || donation._id}.html"`);
    return res.status(200).send(html);
  } catch (error) {
    console.error("[Donor Receipt Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// Fund Impact updates the Super Admin has posted for this donor's donations.
export const getDonorImpact = async (req, res) => {
  try {
    const u = req.coreUser;
    const impact = await DonationImpact.find({ donorId: u.userId }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({ success: true, items: impact });
  } catch (error) {
    console.error("[Donor Impact Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// ---------------------------------------------------------------------------
// Super Admin / Branch Admin: add a Fund Impact update to a donation.
// ---------------------------------------------------------------------------
export const addImpactUpdate = async (req, res) => {
  try {
    const u = req.coreUser;
    if (!u.isSuperAdmin && u.role !== "branchadmin") {
      return res.status(403).json({ success: false, message: "Only Super Admin or Branch Admin can post impact updates." });
    }
    const donation = await Donation.findById(req.params.id);
    if (!donation) {
      return res.status(404).json({ success: false, message: "Donation not found." });
    }
    const { title, description, project, cause, beneficiaries, amountUsed, progress } = req.body || {};
    if (!title) {
      return res.status(400).json({ success: false, message: "Title is required." });
    }
    const impact = await DonationImpact.create({
      donationId: donation._id,
      donorId: donation.donorId || null,
      project: project || "general",
      cause: cause || "",
      title: String(title).trim(),
      description: description || "",
      beneficiaries: Number(beneficiaries) || 0,
      amountUsed: Number(amountUsed) || 0,
      progress: Math.min(100, Math.max(0, Number(progress) || 0)),
      branchId: u.branchId || null,
      updatedBy: u.userId,
    });
    return res.status(201).json({ success: true, message: "Impact update posted.", impact });
  } catch (error) {
    console.error("[Impact Update Error]:", error);
    return res.status(500).json({ success: false, message: "Internal Server Error" });
  }
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const moneyReceiptHtml = (d, org) => {
  const symbol = org.currencySymbol || "৳";
  const date = d.paidAt || d.createdAt || new Date();
  const dateStr = new Date(date).toLocaleString("en-GB", { timeZone: org.timezone || "Asia/Dhaka" });
  return `<!doctype html><html><head><meta charset="utf-8"><title>Money Receipt ${d.receiptNo || ""}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;background:#fff;margin:0;padding:24px}
.receipt{max-width:640px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;padding:32px}
.org{display:flex;align-items:center;gap:16px;margin-bottom:24px}
.org h1{margin:0;font-size:20px;color:#065f46}
.org p{margin:4px 0;color:#475569;font-size:13px}
.row{display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px dashed #e2e8f0}
.row b{color:#0f172a}
.amount{font-size:28px;font-weight:700;color:#065f46;text-align:center;padding:16px 0}
.footer{margin-top:24px;font-size:12px;color:#64748b;text-align:center}
.meta{color:#64748b;font-size:12px;margin-top:8px}
</style></head><body><div class="receipt">
<div class="org">
  <div><h1>${org.name || "GBSKS"}</h1><p>${org.tagline || ""}</p><p>${org.address || ""}</p></div>
</div>
<h2 style="text-align:center;color:#065f46">MONEY RECEIPT</h2>
<div class="row"><span>Receipt No.</span><b>${d.receiptNo || "-"}</b></div>
<div class="row"><span>Date</span><b>${dateStr}</b></div>
<div class="row"><span>Donor Name</span><b>${d.donorName || "-"}</b></div>
<div class="row"><span>Donor Email</span><b>${d.email || "-"}</b></div>
<div class="row"><span>Donation Type</span><b>${(d.type || "general")}</b></div>
<div class="row"><span>Payment Method</span><b>${(d.method || "").toUpperCase()}</b></div>
<div class="row"><span>Transaction Ref</span><b>${d.trxRef || "-"}</b></div>
<div class="row"><span>Status</span><b>${d.status}</b></div>
<div class="amount">${symbol} ${Number(d.amount || 0).toLocaleString("en-BD")}</div>
<div class="footer">This is a system-generated digital receipt. No signature required.</div>
<div class="meta">${org.name || "GBSKS"} • ${org.phone || ""} • ${org.email || ""}</div>
</div></body></html>`;
};
