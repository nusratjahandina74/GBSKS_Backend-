import { HealthCard, Patient } from "../models/index.js";
import { healthCardHash, newQrToken, nextCardNo } from "../services/healthCardService.js";
import { coreAudit } from "../../core/services/coreAudit.js";

// Issue a health card for a patient (protected). The card gets a QR token and a
// tamper-proof hash, exactly like a training certificate.
export const createHealthCard = async (req, res) => {
  try {
    const { patientId } = req.body || {};
    const branchId = req.isSuperAdmin ? req.branchId || req.body.branchId : req.coreUser?.branchId;
    if (!branchId) return res.status(400).json({ success: false, message: "branchId is required.", code: "BRANCH_REQUIRED" });
    if (!patientId) return res.status(400).json({ success: false, message: "patientId is required." });

    // findById is branch-scoped: a branch admin can only card their own patients.
    const patient = await Patient.findById(patientId).lean();
    if (!patient) return res.status(404).json({ success: false, message: "Patient not found." });

    const issuedAt = req.body.issuedAt ? new Date(req.body.issuedAt) : new Date();
    const cardNo = req.body.cardNo || (await nextCardNo());
    const qrToken = newQrToken();
    const verifyHash = healthCardHash({ cardNo, patientId, issuedAt });

    const card = await HealthCard.create({
      branchId,
      patientId,
      cardNo,
      qrToken,
      verifyHash,
      issuedAt,
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
      status: "active",
      createdBy: req.coreUser?.userId || null,
    });

    await Patient.updateOne({ _id: patient._id }, { $set: { healthCardNo: cardNo } });

    await coreAudit(req, "healthcard.created", { entityType: "HealthCard", entityId: card._id, summary: `Health card ${cardNo} issued`, branchId });

    return res.status(201).json({
      success: true,
      message: "Health card issued.",
      item: card,
      verifyPath: `/verify/health-card/${qrToken}`,
    });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ success: false, message: "Health card already exists." });
    if (err?.name === "CastError") return res.status(400).json({ success: false, message: "Invalid identifier or value." });
    console.error("[medical:createHealthCard]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

// PUBLIC: verify a health card by its QR token (no auth — this is what a QR
// scanner opens). Runs OUTSIDE any branch context so it can look the card up
// across all branches.
export const verifyHealthCard = async (req, res) => {
  try {
    const token = String(req.params.token || "");
    const card = await HealthCard.findOne({ qrToken: token }).lean();
    if (!card) return res.status(404).json({ success: false, valid: false, message: "Health card not found." });

    const expected = healthCardHash({ cardNo: card.cardNo, patientId: card.patientId, issuedAt: card.issuedAt });
    const notExpired = !card.expiresAt || new Date(card.expiresAt) > new Date();
    const valid = expected === card.verifyHash && card.status === "active" && card.isActive !== false && notExpired;

    const patient = await Patient.findById(card.patientId).lean();

    return res.status(200).json({
      success: true,
      valid,
      card: {
        cardNo: card.cardNo,
        issuedAt: card.issuedAt,
        expiresAt: card.expiresAt,
        status: card.status,
        holderName: patient?.name || "",
        patientNo: patient?.patientNo || "",
        category: patient?.category || "",
        bloodGroup: patient?.bloodGroup || "",
      },
    });
  } catch (err) {
    console.error("[medical:verifyHealthCard]", err);
    return res.status(500).json({ success: false, valid: false, message: "Something went wrong. Please try again." });
  }
};
