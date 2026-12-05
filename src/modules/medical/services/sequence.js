import { CoreCounter } from "../../core/models/index.js";

// Atomic, human-readable sequence numbers for medical documents. Counters live
// on the core connection (like the training certificate serial) so numbers are
// unique platform-wide and never duplicated under concurrency.
export const nextSequence = async (key, { prefix = "", year = new Date().getFullYear(), pad = 5 } = {}) => {
  const doc = await CoreCounter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after" },
  );
  const seq = String(doc.seq).padStart(pad, "0");
  return [prefix, year, seq].filter(Boolean).join("/");
};
