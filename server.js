import "./src/config/env.js"; // MUST be first: loads .env and validates secrets (fail-fast)
import app from "./src/app.js";
import connectDB from "./src/config/db.js";
import { awaitAllConnections } from "./src/config/connections.js";
import { scheduleMonthlyFeeCron } from "./src/jobs/monthlyFeeCron.js";
import { startNotificationPoller } from "./src/services/notificationService.js";

connectDB();

// GBSKS Enterprise: bring up the Core / Training / Medical databases.
// The school database keeps using the SAME default connection (connectDB above),
// so nothing about the existing school runtime changes. Non-fatal by design: a
// hiccup on an auxiliary DB must never take the school API down.
awaitAllConnections()
  .then(() => console.log("[GFMSC] Core / Training / Medical databases connected."))
  .catch((err) => console.error("[GFMSC] Auxiliary database connection failed (non-fatal):", err.message));

scheduleMonthlyFeeCron();
startNotificationPoller(); // delivers/retries queued SMS from the durable outbox

(async () => {
  try {
    const workers = await import("./src/workers/index.js");
    console.log("[GFMSC Engine] Background workers initialized:", {
      emailWorker: !!workers.emailWorker,
      smsWorker: !!workers.smsWorker,
      reportWorker: !!workers.reportWorker,
      feeInvoiceWorker: !!workers.feeInvoiceWorker,
    });
  } catch (err) {
    console.warn("[GFMSC Engine] Background workers skipped (non-fatal):", err.message);
  }
})();

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`[GFMSC Production Engine]: Server running successfully on port ${PORT}`);
  console.log(`[GFMSC Engine] Health endpoint: http://localhost:${PORT}/api/health/status`);
});
