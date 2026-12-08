import mongoose from "mongoose";
import branchScopePlugin from "./branchScopePlugin.js";

// ---------------------------------------------------------------------------
// Per-app database registry.
//
// The platform is deployed as FOUR independent backends, each on its OWN Atlas
// cluster:
//
//   GBSKS (core)     -> gbsks_core
//   GFMSC (school)   -> the legacy school database (DEFAULT connection)
//   PHCTP (training) -> PHCTP  (+ gbsks_core for auth/CMS, on the Core cluster)
//   PHCP  (medical)  -> PHCP   (+ gbsks_core for auth/CMS, on the Core cluster)
//
// A backend must ONLY open the databases it actually OWNS. Opening the others
// silently provisions an empty `gbsks_core` / `gbsks_training` / `gbsks_medical`
// database inside every cluster at boot. Ownership is declared per deployment
// with the APP_DOMAIN environment variable:
//
//   APP_DOMAIN=core      -> owns: core
//   APP_DOMAIN=training  -> owns: core + training
//   APP_DOMAIN=medical   -> owns: core + medical
//
// Cross-project data is NOT read from these databases directly; it is fetched
// over REST from the owning backend (SCHOOL_BACKEND_URL / TRAINING_BACKEND_URL /
// MEDICAL_BACKEND_URL) using the shared internal API secret.
//
// The "school" project keeps using the DEFAULT mongoose connection created by
// config/db.js so every existing school model/controller/route/test continues to
// work unchanged. Only the owned auxiliary databases get a named connection.
// ---------------------------------------------------------------------------

export const APP_DOMAIN = String(process.env.APP_DOMAIN || "core").toLowerCase();

const isTest = process.env.NODE_ENV === "test";

const POOL = {
  maxPoolSize: Number(process.env.MONGO_POOL_MAX || 20),
  serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 10000),
  socketTimeoutMS: 45000,
};

// Replaces (or sets) the database name inside a MongoDB connection string while
// preserving credentials, host(s), port(s) and any query options.
//   mongodb+srv://u:p@cluster.mongodb.net/GFMSC?w=majority -> .../gbsks_core?w=majority
export const withDatabase = (uri, dbName) => {
  if (!uri || !dbName) return uri;
  const qIndex = uri.indexOf("?");
  const query = qIndex >= 0 ? uri.slice(qIndex) : "";
  let head = qIndex >= 0 ? uri.slice(0, qIndex) : uri;

  const schemeEnd = head.indexOf("://");
  if (schemeEnd === -1) return uri;

  const hostStart = schemeEnd + 3;
  const pathStart = head.indexOf("/", hostStart);
  head = pathStart === -1 ? `${head}/${dbName}` : `${head.slice(0, pathStart)}/${dbName}`;
  return head + query;
};

// This app's own database connection string (its "home" cluster).
const baseUri = isTest
  ? process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:27017/gfmsc_test"
  : process.env.MONGO_URI;

if (!baseUri) {
  throw new Error("[connections] MONGO_URI is required.");
}

// Every logical project in the platform, and the subset that is backed by its
// own named connection (the school database is the default connection).
export const ALL_PROJECTS = Object.freeze(["core", "school", "training", "medical"]);
export const AUX_PROJECTS = Object.freeze(["core", "training", "medical"]);

// The databases THIS deployment owns and may therefore open/create. Tests bring
// all three up (throwaway, per-process databases) so the shared suite can
// exercise every domain; runtime deployments open only what they own.
export const OWNED_PROJECTS = Object.freeze(
  isTest ? ["core", "training", "medical"] : APP_DOMAIN === "core" ? ["core"] : ["core", APP_DOMAIN],
);

export const ownsProject = (project) => OWNED_PROJECTS.includes(project);

// Isolate databases per test process so parallel runs never collide.
const testSuffix = isTest ? `_test_${process.pid}` : "";

// Resolves the connection string for an OWNED project, preferring its explicit
// env var. This app's own domain falls back to its base MONGO_URI; core falls
// back to CORE_MONGO_URI then the base URI.
const uriFor = (project) => {
  const explicit =
    project === "core" ? process.env.CORE_MONGO_URI : process.env[`${project.toUpperCase()}_MONGO_URI`];
  if (explicit) return explicit;
  if (isTest) return withDatabase(baseUri, `gbsks_${project}${testSuffix}`);
  return baseUri;
};

const createAuxConnection = (project) => {
  const conn = mongoose.createConnection(uriFor(project), POOL);
  conn.plugin(branchScopePlugin);
  conn.on("error", (err) => console.error(`[db:${project}] connection error:`, err?.message));
  return conn;
};

// Only the databases this deployment OWNS are opened/created. A non-owned slot
// is `null` so callers can detect it (its models then degrade to inert stubs).
export const CONNECTIONS = Object.freeze({
  core: ownsProject("core") ? createAuxConnection("core") : null,
  training: ownsProject("training") ? createAuxConnection("training") : null,
  medical: ownsProject("medical") ? createAuxConnection("medical") : null,
});

// Resolves the connection for a project. "school" maps to the pre-existing
// default connection so untouched school code and new code share one database.
export const getConnection = (project) => {
  if (project === "school") return mongoose.connection;
  return CONNECTIONS[project] || null;
};

// Waits until a connection (default: core) is usable — used at boot and in tests.
export const awaitConnection = async (project = "core") => {
  const conn = getConnection(project);
  if (!conn) throw new Error(`Unknown project connection: ${project}`);
  if (conn.readyState !== 1) await conn.asPromise();
  return conn;
};

// Waits for every database this deployment OWNS (the default school connection
// is awaited by config/db.js). Non-owned databases are simply skipped.
export const awaitAllConnections = async () => {
  await Promise.all(OWNED_PROJECTS.map((project) => awaitConnection(project)));
  return true;
};

const stateName = (conn) =>
  conn ? (["disconnected", "connected", "connecting", "disconnecting"][conn.readyState] ?? "unknown") : "not-owned";

export const connectionHealth = () => ({
  school: stateName(mongoose.connection),
  core: stateName(CONNECTIONS.core),
  training: stateName(CONNECTIONS.training),
  medical: stateName(CONNECTIONS.medical),
});

export const closeConnections = async () => {
  await Promise.all(
    Object.values(CONNECTIONS).filter(Boolean).map((conn) => conn.close().catch(() => {})),
  );
};

export default CONNECTIONS;
