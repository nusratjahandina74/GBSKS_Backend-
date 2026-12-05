import mongoose from "mongoose";
import branchScopePlugin from "./branchScopePlugin.js";

// ---------------------------------------------------------------------------
// Multi-database connection registry (Phase P1).
//
// The platform runs ONE application and ONE login gateway over FOUR logical
// databases (decision D2 — all on a single Atlas cluster by default):
//
//   gbsks_core      -> organization, branches, projects, identities, RBAC, CMS, donations
//   gbsks_school    -> the EXISTING school database (kept as the default connection)
//   gbsks_training  -> vocational training project
//   gbsks_medical   -> medical / healthcare project
//
// IMPORTANT — the school project keeps using the DEFAULT mongoose connection
// created by config/db.js so that every existing school model, controller,
// route and test continues to work byte-for-byte unchanged. Only the three NEW
// databases get their own named connections here.
//
// Each new connection registers the branchScopePlugin so that branch-owned
// collections are isolated automatically (owner constraint 3).
// ---------------------------------------------------------------------------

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

// The base URI used to DERIVE the new database names. In tests we point at the
// throwaway test server (same default the test harness uses) so the suite never
// needs extra configuration; production/local use MONGO_URI.
const baseUri = isTest
  ? process.env.TEST_MONGO_URI || "mongodb://127.0.0.1:27017/gfmsc_test"
  : process.env.MONGO_URI;

if (!baseUri) {
  throw new Error("[connections] MONGO_URI is required to derive the core/training/medical databases.");
}

// Isolate databases per test process so parallel runs never collide.
const testSuffix = isTest ? `_test_${process.pid}` : "";

const uriFor = (logicalName, explicitEnvVar) =>
  process.env[explicitEnvVar] || withDatabase(baseUri, `gbsks_${logicalName}${testSuffix}`);

const createAuxConnection = (logicalName, explicitEnvVar) => {
  const conn = mongoose.createConnection(uriFor(logicalName, explicitEnvVar), POOL);
  conn.plugin(branchScopePlugin);
  conn.on("error", (err) => console.error(`[db:${logicalName}] connection error:`, err?.message));
  return conn;
};

export const CONNECTIONS = Object.freeze({
  core: createAuxConnection("core", "CORE_MONGO_URI"),
  training: createAuxConnection("training", "TRAINING_MONGO_URI"),
  medical: createAuxConnection("medical", "MEDICAL_MONGO_URI"),
});

// Projects that exist as their own database (the school DB is the default one).
export const AUX_PROJECTS = Object.freeze(["core", "training", "medical"]);
export const ALL_PROJECTS = Object.freeze(["core", "school", "training", "medical"]);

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

export const awaitAllConnections = async () =>
  Promise.all([awaitConnection("core"), awaitConnection("training"), awaitConnection("medical")]).then(() => true);

const stateName = (conn) =>
  ["disconnected", "connected", "connecting", "disconnecting"][conn?.readyState] ?? "unknown";

export const connectionHealth = () => ({
  school: stateName(mongoose.connection),
  core: stateName(CONNECTIONS.core),
  training: stateName(CONNECTIONS.training),
  medical: stateName(CONNECTIONS.medical),
});

export const closeConnections = async () => {
  await Promise.all(
    Object.values(CONNECTIONS).map((conn) => conn.close().catch(() => {})),
  );
};

export default CONNECTIONS;
