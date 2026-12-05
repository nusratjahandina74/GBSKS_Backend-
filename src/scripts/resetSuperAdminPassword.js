// One-off maintenance: reset the CORE Super Admin password and clear the
// forced-change flag so the owner can sign in with an existing password.
//
// Usage:
//   SA_EMAIL="ictgbsks@gmail.com" SA_PASSWORD="123456" npm run reset-superadmin
//
// Password strength is intentionally NOT enforced here — this is an owner-run
// maintenance tool, not a user-facing flow.
import "../config/env.js";
import { awaitConnection, closeConnections } from "../config/connections.js";
import { Identity } from "../modules/core/models/index.js";

const email = String(process.env.SA_EMAIL || "ictgbsks@gmail.com").trim().toLowerCase();
const password = String(process.env.SA_PASSWORD || "123456");

const run = async () => {
  await awaitConnection("core");

  const identity = await Identity.findOne({ email });
  if (!identity) {
    console.error(`[reset-superadmin] no core identity found for ${email}`);
    return;
  }

  identity.password = password;
  identity.mustChangePassword = false;
  identity.isActive = true;
  identity.isSuspended = false;
  await identity.save();

  console.log(`[reset-superadmin] updated ${email} (role=${identity.role}, mustChangePassword=false)`);
};

run()
  .then(async () => {
    await closeConnections();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[reset-superadmin] FAILED:", err.message);
    await closeConnections().catch(() => {});
    process.exit(1);
  });
