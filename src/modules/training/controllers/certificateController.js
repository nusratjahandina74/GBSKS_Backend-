import { Certificate, Trainee, Batch, Course } from "../models/index.js";
import { certificateHash, newQrToken, nextCertSerial } from "../services/certificateService.js";
import { coreAudit } from "../../core/services/coreAudit.js";

// Issue a certificate for a trainee's completed batch (protected).
export const createCertificate = async (req, res) => {
  try {
    const { traineeId, batchId } = req.body || {};
    const branchId = req.isSuperAdmin ? req.branchId || req.body.branchId : req.coreUser?.branchId;
    if (!branchId) return res.status(400).json({ success: false, message: "branchId is required.", code: "BRANCH_REQUIRED" });
    if (!traineeId || !batchId) return res.status(400).json({ success: false, message: "traineeId and batchId are required." });

    // findById is branch-scoped, so a branch admin can only certify their own.
    const trainee = await Trainee.findById(traineeId).lean();
    if (!trainee) return res.status(404).json({ success: false, message: "Trainee not found." });
    const batch = await Batch.findById(batchId).lean();
    if (!batch) return res.status(404).json({ success: false, message: "Batch not found." });
    const course = batch.courseId ? await Course.findById(batch.courseId).lean() : null;

    const issueDate = req.body.issueDate ? new Date(req.body.issueDate) : new Date();
    const serialNo = req.body.serialNo || (await nextCertSerial());
    const qrToken = newQrToken();
    const verifyHash = certificateHash({ serialNo, traineeId, batchId, issueDate });

    const cert = await Certificate.create({
      branchId,
      traineeId,
      batchId,
      serialNo,
      issueDate,
      qrToken,
      verifyHash,
      status: "issued",
      snapshot: {
        traineeName: trainee.name,
        courseTitle: course?.title || "",
        batchCode: batch.code,
      },
      createdBy: req.coreUser?.userId || null,
    });

    await coreAudit(req, "certificate.created", { entityType: "Certificate", entityId: cert._id, summary: `Certificate ${serialNo} issued`, branchId });

    return res.status(201).json({
      success: true,
      message: "Certificate issued.",
      item: cert,
      verifyPath: `/verify/certificate/${qrToken}`,
    });
  } catch (err) {
    if (err?.code === 11000) return res.status(409).json({ success: false, message: "Certificate already exists." });
    if (err?.name === "CastError") return res.status(400).json({ success: false, message: "Invalid identifier or value." });
    console.error("[training:createCertificate]", err);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

// PUBLIC: verify a certificate by its QR token (no auth required on purpose —
// this is the endpoint a QR scanner opens). It runs OUTSIDE the branch context,
// so it can look the certificate up across all branches.
export const verifyCertificate = async (req, res) => {
  try {
    const token = String(req.params.token || "");
    const cert = await Certificate.findOne({ qrToken: token }).lean();
    if (!cert) return res.status(404).json({ success: false, valid: false, message: "Certificate not found." });

    const expected = certificateHash({
      serialNo: cert.serialNo,
      traineeId: cert.traineeId,
      batchId: cert.batchId,
      issueDate: cert.issueDate,
    });
    const valid = expected === cert.verifyHash && cert.status === "issued" && cert.isActive !== false;

    return res.status(200).json({
      success: true,
      valid,
      certificate: {
        serialNo: cert.serialNo,
        issueDate: cert.issueDate,
        status: cert.status,
        holderName: cert.snapshot?.traineeName || "",
        courseTitle: cert.snapshot?.courseTitle || "",
        batchCode: cert.snapshot?.batchCode || "",
      },
    });
  } catch (err) {
    console.error("[training:verifyCertificate]", err);
    return res.status(500).json({ success: false, valid: false, message: "Something went wrong. Please try again." });
  }
};
