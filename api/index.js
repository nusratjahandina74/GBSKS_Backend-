// ---------------------------------------------------------------------------
// Vercel serverless entry point for the Express API.
//
// `server.js` (local / Render / Docker) calls app.listen(); on Vercel there is
// no long-lived process, so we export a request handler instead. The Express
// app is 100% reused — nothing in src/ changes.
//
// The database connections are created once per cold start and cached for every
// subsequent (warm) invocation.
// ---------------------------------------------------------------------------
import "../src/config/env.js"; // loads .env + fail-fast secret validation
import mongoose from "mongoose";
import app from "../src/app.js";
import { awaitAllConnections } from "../src/config/connections.js";

let bootstrapped;

const bootstrap = () => {
  if (!bootstrapped) {
    bootstrapped = mongoose
      .connect(process.env.MONGO_URI)
      .then(() => awaitAllConnections().catch(() => {}))
      .catch((err) => console.error("[vercel] database connect failed:", err.message));
  }
  return bootstrapped;
};

export default async function handler(req, res) {
  await bootstrap();
  return app(req, res);
}
