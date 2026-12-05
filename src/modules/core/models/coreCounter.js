import mongoose from "mongoose";

// Atomic named counters on the CORE connection (e.g. branch codes, receipt
// numbers). Mirrors the school Counter but lives in its own database.
const coreCounterSchema = new mongoose.Schema({
  _id: { type: String },
  seq: { type: Number, default: 0 },
});

export const defineCoreCounter = (conn) => conn.models.CoreCounter || conn.model("CoreCounter", coreCounterSchema);

export default defineCoreCounter;
